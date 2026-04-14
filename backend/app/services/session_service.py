import hashlib
import uuid
from datetime import datetime, timedelta
from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update
from fastapi import HTTPException, status

from app.models.models import (
    VotingSession, SessionStatus, Voter, VoterStatus, AuditLog, AuditAction,
)
from app.services.blockchain import BlockchainService
from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger(__name__)

SESSION_TTL_MINUTES = 15          # Session expires if voter takes too long
REFRESH_TTL_MINUTES = 10          # Fingerprint refresh grants this extra time
MAX_BOOTHS_PER_STATION = 20


class SessionService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.blockchain = BlockchainService()

    def _hash_token(self, blockchain_token_id: str) -> str:
        """
        One-way hash of blockchain token.
        Prevents linking session back to voter identity if DB is compromised.
        """
        salt = settings.AES_ENCRYPTION_KEY[:16]
        return hashlib.sha256(f"{salt}SESSION{blockchain_token_id}".encode()).hexdigest()

    async def create_session(
        self,
        blockchain_token_id: str,
        ip_address: str,
    ) -> VotingSession:
        """
        Phase 3 — Voter verification flow:
        1. Validate blockchain token is UNUSED on Fabric ledger
        2. Check no active session already exists for this token
        3. Create anonymous session (token hash only — no voter identity)
        4. Assign randomised booth number for load distribution
        """
        # 1. Validate token on blockchain
        token_state = await self.blockchain.validate_token(blockchain_token_id)
        if token_state.get("status") != "UNUSED":
            ts = token_state.get("status", "UNKNOWN")
            if ts == "USED":
                # Log double-vote attempt
                self.db.add(AuditLog(
                    action=AuditAction.DOUBLE_VOTE_ATTEMPT,
                    ip_address=ip_address,
                    meta_data={"token_id": blockchain_token_id, "token_status": ts},
                ))
                await self.db.commit()
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="This voter has already cast their vote.",
                )
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Token is not eligible for voting. Status: {ts}",
            )

        # 2. Look up the voter record to get station/region
        voter = await self.db.scalar(
            select(Voter).where(Voter.blockchain_token_id == blockchain_token_id)
        )
        if not voter or voter.status != VoterStatus.VERIFIED:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Voter not found or not verified.",
            )

        # 3. Check no active session already exists
        token_hash = self._hash_token(blockchain_token_id)
        existing = await self.db.scalar(
            select(VotingSession).where(
                VotingSession.voter_token_hash == token_hash,
                VotingSession.status == SessionStatus.ACTIVE,
            )
        )
        if existing:
            # Refresh TTL and return existing session
            return await self._refresh_session(existing, ip_address)

        # 4. Assign booth (simple round-robin)
        station_sessions_count = await self.db.scalar(
            select(
                __import__("sqlalchemy", fromlist=["func"]).func.count(VotingSession.id)
            ).where(
                VotingSession.polling_station_id == voter.polling_station_id,
                VotingSession.status == SessionStatus.ACTIVE,
            )
        ) or 0
        booth_number = (station_sessions_count % MAX_BOOTHS_PER_STATION) + 1

        now = datetime.utcnow()
        session = VotingSession(
            voter_token_hash=token_hash,
            polling_station_id=voter.polling_station_id,
            region_id=voter.region_id,
            status=SessionStatus.ACTIVE,
            created_at=now,
            expires_at=now + timedelta(minutes=SESSION_TTL_MINUTES),
            booth_number=booth_number,
        )
        self.db.add(session)

        self.db.add(AuditLog(
            action=AuditAction.SESSION_CREATED,
            ip_address=ip_address,
            meta_data={
                "polling_station_id": str(voter.polling_station_id),
                "region_id": str(voter.region_id),
                "booth_number": booth_number,
            },
        ))
        await self.db.commit()
        await self.db.refresh(session)
        logger.info("Voting session created", session_id=str(session.id), booth=booth_number)
        return session

    async def get_active_session(self, session_id: uuid.UUID) -> VotingSession:
        """Fetch and validate a session is still active and not expired."""
        session = await self.db.get(VotingSession, session_id)
        if not session:
            raise HTTPException(status_code=404, detail="Session not found")

        if session.status == SessionStatus.EXPIRED or datetime.utcnow() > session.expires_at:
            if session.status == SessionStatus.ACTIVE:
                session.status = SessionStatus.EXPIRED
                await self.db.commit()
            raise HTTPException(
                status_code=status.HTTP_410_GONE,
                detail="Voting session has expired. Please re-authenticate.",
            )

        if session.status != SessionStatus.ACTIVE:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Session is {session.status.value}.",
            )
        return session

    async def refresh_session(
        self,
        session_id: uuid.UUID,
        ip_address: str,
    ) -> VotingSession:
        """
        Fingerprint re-scan by booth officer extends TTL for slow voters.
        Called when a voter needs more time (elderly, visually impaired).
        """
        session = await self.get_active_session(session_id)
        return await self._refresh_session(session, ip_address)

    async def _refresh_session(self, session: VotingSession, ip_address: str) -> VotingSession:
        now = datetime.utcnow()
        session.expires_at = now + timedelta(minutes=REFRESH_TTL_MINUTES)
        session.refreshed_at = now
        self.db.add(AuditLog(
            action=AuditAction.SESSION_REFRESHED,
            ip_address=ip_address,
            meta_data={"session_id": str(session.id)},
        ))
        await self.db.commit()
        await self.db.refresh(session)
        return session

    async def expire_stale_sessions(self) -> int:
        """Background task — expire all sessions past their TTL."""
        result = await self.db.execute(
            update(VotingSession)
            .where(
                VotingSession.status == SessionStatus.ACTIVE,
                VotingSession.expires_at < datetime.utcnow(),
            )
            .values(status=SessionStatus.EXPIRED)
        )
        await self.db.commit()
        count = result.rowcount
        if count:
            logger.info("Expired stale sessions", count=count)
        return count

    async def get_station_stats(self, station_id: uuid.UUID) -> dict:
        from sqlalchemy import func
        active = await self.db.scalar(
            select(func.count(VotingSession.id)).where(
                VotingSession.polling_station_id == station_id,
                VotingSession.status == SessionStatus.ACTIVE,
            )
        )
        completed = await self.db.scalar(
            select(func.count(VotingSession.id)).where(
                VotingSession.polling_station_id == station_id,
                VotingSession.status == SessionStatus.COMPLETED,
            )
        )
        return {
            "active_sessions": active or 0,
            "completed_sessions": completed or 0,
            "total_votes_cast": completed or 0,
        }
