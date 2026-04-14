import hashlib
import uuid
from datetime import date, datetime
from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from fastapi import HTTPException, status, UploadFile

from app.models.models import (
    Candidate, CandidateStatus, Party, Region,
    AuditLog, AuditAction, ElectionPosition,
)
from app.services.encryption import EncryptionService
from app.services.storage import PhotoStorageService
from app.services.eligibility import (
    required_region_type, check_age_eligibility, position_label,
)
from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger(__name__)


class CandidateService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.encryption = EncryptionService()
        self.storage = PhotoStorageService()

    def _hash_national_id(self, national_id: str) -> str:
        salt = settings.AES_ENCRYPTION_KEY[:16]
        return hashlib.sha256(f"{salt}CANDIDATE{national_id.upper()}".encode()).hexdigest()

    def _calculate_age(self, dob_str: str) -> int:
        dob = date.fromisoformat(dob_str)
        today = date.today()
        return today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))

    async def register_candidate(
        self,
        full_name: str,
        national_id: str,
        date_of_birth: str,
        display_name: str,
        position: ElectionPosition,
        region_id: uuid.UUID,
        party_id: Optional[uuid.UUID],
        is_independent: bool,
        photo: Optional[UploadFile],
        registered_by_id: uuid.UUID,
        ip_address: str,
    ) -> Candidate:
        """
        Full candidate registration flow:
        1. Validate region eligibility for position
        2. Check age requirement
        3. Deduplicate national ID per position
        4. Encrypt PII, store photo
        5. Persist candidate record
        6. Write audit log
        """
        # 1. Validate region type matches position
        region = await self.db.get(Region, region_id)
        if not region:
            raise HTTPException(status_code=404, detail="Region not found")

        required = required_region_type(position)
        if region.region_type != required:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=(
                    f"{position_label(position)} candidates must be registered in a "
                    f"{required} region. Selected region is {region.region_type}."
                ),
            )

        # 2. Check age requirement
        age = self._calculate_age(date_of_birth)
        meets_age = check_age_eligibility(position, age)

        # 3. Deduplicate: same national ID cannot run for same position twice
        national_id_hash = self._hash_national_id(national_id)
        existing = await self.db.scalar(
            select(Candidate).where(
                Candidate.national_id_hash == national_id_hash,
                Candidate.position == position,
                Candidate.status != CandidateStatus.WITHDRAWN,
            )
        )
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"A candidate with this national ID is already registered for {position_label(position)}",
            )

        # 4. Encrypt PII
        enc_name = self.encryption.encrypt(full_name)
        enc_dob = self.encryption.encrypt(date_of_birth)
        enc_nid = self.encryption.encrypt(national_id)

        # 5. Build candidate record
        candidate = Candidate(
            encrypted_full_name=enc_name,
            encrypted_date_of_birth=enc_dob,
            encrypted_national_id=enc_nid,
            national_id_hash=national_id_hash,
            display_name=display_name.strip(),
            position=position,
            region_id=region_id,
            party_id=party_id if not is_independent else None,
            is_independent=is_independent,
            status=CandidateStatus.PENDING,
            meets_age_requirement=meets_age,
            registered_by=registered_by_id,
        )
        self.db.add(candidate)
        await self.db.flush()  # get candidate.id before photo upload

        # 6. Save photo if provided
        if photo and photo.filename:
            photo_key, photo_url = await self.storage.save_photo(photo, str(candidate.id))
            candidate.photo_key = photo_key
            candidate.photo_url = photo_url

        # 7. Audit log
        self.db.add(AuditLog(
            action=AuditAction.CANDIDATE_REGISTERED,
            performed_by=registered_by_id,
            ip_address=ip_address,
            meta_data={
                "candidate_id": str(candidate.id),
                "position": position.value,
                "region_id": str(region_id),
                "display_name": display_name,
                "is_independent": is_independent,
                "meets_age": meets_age,
            },
        ))

        await self.db.commit()
        await self.db.refresh(candidate)

        if not meets_age:
            logger.warning(
                "Candidate registered but does not meet age requirement",
                candidate_id=str(candidate.id),
                position=position.value,
                age=age,
            )

        return candidate

    async def approve_candidate(
        self,
        candidate_id: uuid.UUID,
        approved_by_id: uuid.UUID,
        ip_address: str,
        eligibility_overrides: Optional[dict] = None,
    ) -> Candidate:
        candidate = await self.db.get(Candidate, candidate_id)
        if not candidate:
            raise HTTPException(status_code=404, detail="Candidate not found")
        if candidate.status != CandidateStatus.PENDING:
            raise HTTPException(
                status_code=400,
                detail=f"Cannot approve candidate with status {candidate.status.value}",
            )

        if eligibility_overrides:
            for field, value in eligibility_overrides.items():
                if hasattr(candidate, field):
                    setattr(candidate, field, value)

        candidate.status = CandidateStatus.APPROVED
        candidate.approved_by = approved_by_id

        self.db.add(AuditLog(
            action=AuditAction.CANDIDATE_APPROVED,
            performed_by=approved_by_id,
            ip_address=ip_address,
            meta_data={"candidate_id": str(candidate_id), "position": candidate.position.value},
        ))
        await self.db.commit()
        await self.db.refresh(candidate)
        return candidate

    async def reject_candidate(
        self,
        candidate_id: uuid.UUID,
        reason: str,
        rejected_by_id: uuid.UUID,
        ip_address: str,
    ) -> Candidate:
        candidate = await self.db.get(Candidate, candidate_id)
        if not candidate:
            raise HTTPException(status_code=404, detail="Candidate not found")

        candidate.status = CandidateStatus.REJECTED
        candidate.rejection_reason = reason

        self.db.add(AuditLog(
            action=AuditAction.CANDIDATE_REJECTED,
            performed_by=rejected_by_id,
            ip_address=ip_address,
            meta_data={
                "candidate_id": str(candidate_id),
                "position": candidate.position.value,
                "reason": reason,
            },
        ))
        await self.db.commit()
        await self.db.refresh(candidate)
        return candidate

    async def get_candidates_for_ballot(
        self, region_id: uuid.UUID, position: ElectionPosition
    ) -> list[Candidate]:
        """
        Returns APPROVED candidates for a specific region+position.
        Used by the ballot engine in Phase 4.
        """
        result = await self.db.scalars(
            select(Candidate).where(
                Candidate.region_id == region_id,
                Candidate.position == position,
                Candidate.status == CandidateStatus.APPROVED,
            ).order_by(Candidate.display_name)
        )
        return list(result.all())

    async def get_registration_stats(self) -> dict:
        total = await self.db.scalar(select(func.count(Candidate.id)))
        pending = await self.db.scalar(
            select(func.count(Candidate.id)).where(Candidate.status == CandidateStatus.PENDING)
        )
        approved = await self.db.scalar(
            select(func.count(Candidate.id)).where(Candidate.status == CandidateStatus.APPROVED)
        )
        rejected = await self.db.scalar(
            select(func.count(Candidate.id)).where(Candidate.status == CandidateStatus.REJECTED)
        )
        return {
            "total": total or 0,
            "pending": pending or 0,
            "approved": approved or 0,
            "rejected": rejected or 0,
        }
