import hashlib
import json
import uuid
from datetime import datetime

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from fastapi import HTTPException, status

from app.models.models import (
    VotingSession, SessionStatus, VoteRecord,
    Voter, VoterStatus, AuditLog, AuditAction,
    ElectionPosition,
)
from app.services.blockchain import BlockchainService
from app.services.encryption import EncryptionService
from app.core.logging import get_logger

logger = get_logger(__name__)


class VoteCastingService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.blockchain = BlockchainService()
        self.encryption = EncryptionService()

    async def cast_vote(
        self,
        session_id: uuid.UUID,
        selections: dict[str, str],
        ip_address: str,
    ) -> VoteRecord:
        """
        Phase 4 — Vote casting flow:
        1. Validate session is ACTIVE and not expired
        2. Validate all selected candidates exist and are APPROVED
        3. Encrypt each selection independently
        4. Submit each vote to Fabric (one transaction per position)
        5. Mark blockchain token as USED (atomic double-vote prevention)
        6. Mark session as COMPLETED
        7. Create VoteRecord with blockchain TX references
        8. Write audit log

        selections: { "PRESIDENT": "<candidate_id>", "MCA": "<candidate_id>", ... }
        """
        # 1. Validate session
        session = await self.db.get(VotingSession, session_id)
        if not session:
            raise HTTPException(status_code=404, detail="Session not found")
        if session.status != SessionStatus.ACTIVE:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Session is not active: {session.status.value}",
            )
        if datetime.utcnow() > session.expires_at:
            session.status = SessionStatus.EXPIRED
            await self.db.commit()
            raise HTTPException(
                status_code=status.HTTP_410_GONE,
                detail="Voting session has expired.",
            )

        # 2. Check no vote already cast for this session
        existing_vote = await self.db.scalar(
            select(VoteRecord).where(VoteRecord.session_id == session_id)
        )
        if existing_vote:
            self.db.add(AuditLog(
                action=AuditAction.DOUBLE_VOTE_ATTEMPT,
                ip_address=ip_address,
                meta_data={"session_id": str(session_id)},
            ))
            await self.db.commit()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A vote has already been cast for this session.",
            )

        # 3. Validate each candidate selection
        from app.models.models import Candidate, CandidateStatus
        validated_selections: dict[str, str] = {}
        for position_str, candidate_id_str in selections.items():
            try:
                position = ElectionPosition(position_str)
            except ValueError:
                raise HTTPException(
                    status_code=400,
                    detail=f"Unknown position: {position_str}",
                )

            candidate = await self.db.get(Candidate, uuid.UUID(candidate_id_str))
            if not candidate:
                raise HTTPException(
                    status_code=400,
                    detail=f"Candidate {candidate_id_str} not found",
                )
            if candidate.status != CandidateStatus.APPROVED:
                raise HTTPException(
                    status_code=400,
                    detail=f"Candidate {candidate_id_str} is not approved",
                )
            if candidate.position != position:
                raise HTTPException(
                    status_code=400,
                    detail=f"Candidate is not running for {position_str}",
                )
            validated_selections[position_str] = candidate_id_str

        # 4. Find the voter's blockchain token (for marking USED)
        voter = await self.db.scalar(
            select(Voter).where(
                Voter.polling_station_id == session.polling_station_id,
                Voter.region_id == session.region_id,
                Voter.status == VoterStatus.VERIFIED,
            )
        )

        # 5. Submit each vote to Fabric — one transaction per position
        blockchain_tx_ids: dict[str, str] = {}
        for position_str, candidate_id_str in validated_selections.items():
            # Encrypt vote payload before sending to Fabric
            encrypted_payload = self.encryption.encrypt(
                json.dumps({
                    "session_id": str(session_id),
                    "position": position_str,
                    "candidate_id": candidate_id_str,
                    "station_id": str(session.polling_station_id),
                    "region_id": str(session.region_id),
                    "timestamp": datetime.utcnow().isoformat(),
                })
            )

            tx_id = await self.blockchain.cast_vote(
                session_id=str(session_id),
                position=position_str,
                encrypted_payload=encrypted_payload,
            )
            blockchain_tx_ids[position_str] = tx_id

        # 6. Mark voter's token as USED on ledger (atomic double-vote prevention)
        if voter and voter.blockchain_token_id:
            await self.blockchain.mark_token_used(voter.blockchain_token_id)

        # 7. Mark session completed
        session.status = SessionStatus.COMPLETED
        session.completed_at = datetime.utcnow()

        # 8. Create vote record (no vote content — only blockchain TX refs)
        vote_record = VoteRecord(
            session_id=session_id,
            polling_station_id=session.polling_station_id,
            region_id=session.region_id,
            blockchain_tx_ids=blockchain_tx_ids,
            cast_at=datetime.utcnow(),
        )
        self.db.add(vote_record)

        # 9. Audit log
        self.db.add(AuditLog(
            action=AuditAction.VOTE_CAST,
            ip_address=ip_address,
            meta_data={
                "session_id": str(session_id),
                "positions_voted": list(validated_selections.keys()),
                "polling_station_id": str(session.polling_station_id),
                "tx_count": len(blockchain_tx_ids),
            },
        ))

        await self.db.commit()
        await self.db.refresh(vote_record)
        logger.info("Vote cast successfully", session_id=str(session_id),
                    positions=list(validated_selections.keys()))
        return vote_record
