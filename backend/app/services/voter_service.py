import hashlib
import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from fastapi import HTTPException, status

from app.models.models import Voter, VoterStatus, AuditLog, AuditAction
from app.schemas.schemas import VoterRegisterRequest, VoterResponse, RegistrationStats
from app.services.encryption import EncryptionService
from app.services.blockchain import BlockchainService
from app.core.config import settings


class VoterService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.encryption = EncryptionService()
        self.blockchain = BlockchainService()

    def _hash_national_id(self, national_id: str) -> str:
        """One-way hash of national ID using SHA-256 + app-level salt."""
        salt = settings.AES_ENCRYPTION_KEY[:16]
        return hashlib.sha256(f"{salt}{national_id.upper()}".encode()).hexdigest()

    def _hash_fingerprint(self, fingerprint_data: str) -> str:
        """Hash raw fingerprint template — never store biometric raw data."""
        return hashlib.sha256(fingerprint_data.encode()).hexdigest()

    async def register_voter(
        self,
        request: VoterRegisterRequest,
        registered_by_id: uuid.UUID,
        ip_address: str,
    ) -> VoterResponse:
        """
        Register a voter:
        1. Hash national ID for deduplication
        2. Encrypt PII fields with AES-256
        3. Store voter record
        4. Issue blockchain token
        5. Write audit log
        """
        # 1. Deduplication check
        national_id_hash = self._hash_national_id(request.national_id)
        existing = await self.db.scalar(
            select(Voter).where(Voter.national_id_hash == national_id_hash)
        )
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Voter with this national ID is already registered",
            )

        # 2. Encrypt PII
        encrypted_name = self.encryption.encrypt(request.full_name)
        encrypted_dob = self.encryption.encrypt(request.date_of_birth)
        encrypted_phone = self.encryption.encrypt(request.phone) if request.phone else None
        fingerprint_hash = (
            self._hash_fingerprint(request.fingerprint_data)
            if request.fingerprint_data
            else None
        )

        # 3. Persist voter record (status=PENDING until officer verifies)
        voter = Voter(
            national_id_hash=national_id_hash,
            encrypted_full_name=encrypted_name,
            encrypted_date_of_birth=encrypted_dob,
            encrypted_phone=encrypted_phone,
            fingerprint_hash=fingerprint_hash,
            region_id=request.region_id,
            polling_station_id=request.polling_station_id,
            status=VoterStatus.PENDING,
            registered_by=registered_by_id,
        )
        self.db.add(voter)
        await self.db.flush()  # Get voter.id before blockchain call

        # 4. Issue blockchain token
        token_id = await self.blockchain.issue_voter_token(
            voter_id=str(voter.id),
            polling_station_id=str(request.polling_station_id),
            region_id=str(request.region_id),
        )
        voter.blockchain_token_id = token_id
        voter.token_issued_at = datetime.utcnow()
        voter.status = VoterStatus.VERIFIED

        # 5. Audit log
        audit = AuditLog(
            action=AuditAction.VOTER_REGISTERED,
            performed_by=registered_by_id,
            target_voter_id=voter.id,
            ip_address=ip_address,
            meta_data={
                "polling_station_id": str(request.polling_station_id),
                "region_id": str(request.region_id),
                "has_fingerprint": fingerprint_hash is not None,
            },
        )
        self.db.add(audit)
        await self.db.commit()
        await self.db.refresh(voter)

        return VoterResponse.model_validate(voter)

    async def get_voter_by_id(self, voter_id: uuid.UUID) -> Optional[Voter]:
        return await self.db.get(Voter, voter_id)

    async def get_registration_stats(self) -> RegistrationStats:
        total = await self.db.scalar(select(func.count(Voter.id)))
        pending = await self.db.scalar(
            select(func.count(Voter.id)).where(Voter.status == VoterStatus.PENDING)
        )
        verified = await self.db.scalar(
            select(func.count(Voter.id)).where(Voter.status == VoterStatus.VERIFIED)
        )
        rejected = await self.db.scalar(
            select(func.count(Voter.id)).where(Voter.status == VoterStatus.REJECTED)
        )
        tokens = await self.db.scalar(
            select(func.count(Voter.id)).where(Voter.blockchain_token_id.isnot(None))
        )

        return RegistrationStats(
            total_registered=total or 0,
            pending=pending or 0,
            verified=verified or 0,
            rejected=rejected or 0,
            tokens_issued=tokens or 0,
            by_region=[],  # Populated separately for dashboard
        )
