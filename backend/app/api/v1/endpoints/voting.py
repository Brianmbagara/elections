import uuid
from typing import Optional
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel

from app.db.session import get_db
from app.models.models import SystemUser, UserRole, VotingSession, VoteRecord
from app.services.session_service import SessionService
from app.services.ballot_service import BallotService
from app.services.vote_casting_service import VoteCastingService
from app.core.security import require_roles

router = APIRouter()

VERIFICATION_ROLES = (
    UserRole.POLL_CLERK,
    UserRole.PRESIDING_OFFICER,
    UserRole.DEPUTY_PRESIDING_OFFICER,
    UserRole.ICT_OFFICER,
)


# ── Pydantic models ───────────────────────────────────────────────────────

class SessionCreateRequest(BaseModel):
    blockchain_token_id: str


class SessionResponse(BaseModel):
    id: uuid.UUID
    status: str
    polling_station_id: uuid.UUID
    region_id: uuid.UUID
    expires_at: datetime
    booth_number: Optional[int]

    model_config = {"from_attributes": True}


class VoteSubmitRequest(BaseModel):
    session_id: uuid.UUID
    selections: dict[str, str]  # { position: candidate_id }


class VoteReceiptResponse(BaseModel):
    vote_record_id: uuid.UUID
    session_id: uuid.UUID
    positions_voted: list[str]
    cast_at: datetime
    blockchain_tx_ids: dict


# ── Session management ────────────────────────────────────────────────────

@router.post("/sessions", response_model=SessionResponse, status_code=201)
async def create_voting_session(
    body: SessionCreateRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*VERIFICATION_ROLES)),
):
    """
    Phase 3 — Voter verification officer creates an anonymous voting session.
    Validates blockchain token on Fabric ledger before creating session.
    """
    service = SessionService(db)
    session = await service.create_session(
        blockchain_token_id=body.blockchain_token_id,
        ip_address=request.client.host if request.client else "unknown",
    )
    return SessionResponse.model_validate(session)


@router.get("/sessions/{session_id}", response_model=SessionResponse)
async def get_session(
    session_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*VERIFICATION_ROLES)),
):
    """Check session status — used by booth to confirm session is still active."""
    service = SessionService(db)
    session = await service.get_active_session(session_id)
    return SessionResponse.model_validate(session)


@router.post("/sessions/{session_id}/refresh", response_model=SessionResponse)
async def refresh_session(
    session_id: uuid.UUID,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*VERIFICATION_ROLES)),
):
    """
    Presiding officer performs fingerprint re-scan to extend session TTL
    for slow or elderly voters.
    """
    service = SessionService(db)
    session = await service.refresh_session(
        session_id=session_id,
        ip_address=request.client.host if request.client else "unknown",
    )
    return SessionResponse.model_validate(session)


@router.post("/sessions/expire-stale")
async def expire_stale_sessions(
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(
        UserRole.ICT_OFFICER,
        UserRole.PRESIDING_OFFICER,
        UserRole.CHAIRPERSON,
    )),
):
    """Background maintenance — expire all sessions past their TTL."""
    service = SessionService(db)
    count = await service.expire_stale_sessions()
    return {"expired_count": count}


@router.get("/sessions/station/{station_id}/stats")
async def station_stats(
    station_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(
        *VERIFICATION_ROLES,
        UserRole.COUNTY_ELECTION_MANAGER,
        UserRole.REGIONAL_COORDINATOR,
        UserRole.COMMISSIONER,
        UserRole.CHAIRPERSON,
        UserRole.OBSERVER,
    )),
):
    """Live booth stats for presiding officers and observers."""
    service = SessionService(db)
    return await service.get_station_stats(station_id)


# ── Ballot ────────────────────────────────────────────────────────────────

@router.get("/ballot/{session_id}")
async def get_ballot(
    session_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
):
    """
    Fetch the ballot for an active session.
    Returns approved candidates grouped by position, filtered to the
    voter's region hierarchy. No auth required — session_id is the proof.
    """
    # Validate session exists and is active
    session = await db.get(VotingSession, session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    if session.status.value != "ACTIVE":
        raise HTTPException(status_code=400, detail=f"Session is {session.status.value}")

    # Check not expired
    from datetime import datetime
    if datetime.utcnow() > session.expires_at:
        raise HTTPException(status_code=410, detail="Session expired")

    ballot_service = BallotService(db)
    ballot = await ballot_service.build_ballot(session.region_id)
    return {
        "session_id": str(session_id),
        "region_id": str(session.region_id),
        "booth_number": session.booth_number,
        "expires_at": session.expires_at.isoformat(),
        "ballot": ballot,
    }


# ── Vote casting ──────────────────────────────────────────────────────────

@router.post("/cast", response_model=VoteReceiptResponse, status_code=201)
async def cast_vote(
    body: VoteSubmitRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """
    Phase 4 — Submit vote selections.
    No auth required — session_id acts as the bearer credential.
    Each selection is encrypted and written to Fabric as a separate transaction.
    Voter token is atomically marked USED on the ledger.
    """
    service = VoteCastingService(db)
    vote_record = await service.cast_vote(
        session_id=body.session_id,
        selections=body.selections,
        ip_address=request.client.host if request.client else "unknown",
    )
    return VoteReceiptResponse(
        vote_record_id=vote_record.id,
        session_id=vote_record.session_id,
        positions_voted=list(vote_record.blockchain_tx_ids.keys()),
        cast_at=vote_record.cast_at,
        blockchain_tx_ids=vote_record.blockchain_tx_ids,
    )


# ── Counting / aggregation (Phase 6 read-only preview) ───────────────────

@router.get("/counts/station/{station_id}")
async def station_vote_count(
    station_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(
        UserRole.RETURNING_OFFICER,
        UserRole.COUNTY_ELECTION_MANAGER,
        UserRole.REGIONAL_COORDINATOR,
        UserRole.COMMISSIONER,
        UserRole.CHAIRPERSON,
        UserRole.OBSERVER,
    )),
):
    """
    Aggregated vote count for a polling station.
    Returns total ballots cast — not broken down by candidate (counting phase).
    """
    from sqlalchemy import func, select
    total = await db.scalar(
        select(func.count(VoteRecord.id)).where(
            VoteRecord.polling_station_id == station_id
        )
    )
    return {
        "polling_station_id": str(station_id),
        "total_votes_cast": total or 0,
    }
