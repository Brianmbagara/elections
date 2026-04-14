import uuid
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.db.session import get_db
from app.models.models import SystemUser, UserRole, Voter, VoterStatus, AuditLog, AuditAction
from app.schemas.schemas import (
    VoterRegisterRequest,
    VoterResponse,
    VoterStatusUpdate,
)
from app.core.security import get_current_user, require_roles
from app.services.voter_service import VoterService

router = APIRouter()

# Roles permitted to register voters
REGISTRATION_ROLES = (
    UserRole.REGISTRATION_OFFICER,
    UserRole.COUNTY_ELECTION_MANAGER,
    UserRole.REGIONAL_COORDINATOR,
    UserRole.CHAIRPERSON,
)

# Roles permitted to view/verify voter records
VERIFICATION_ROLES = (
    UserRole.REGISTRATION_OFFICER,
    UserRole.POLL_CLERK,
    UserRole.COUNTY_ELECTION_MANAGER,
    UserRole.REGIONAL_COORDINATOR,
    UserRole.COMMISSIONER,
    UserRole.CHAIRPERSON,
)


@router.post("/register", response_model=VoterResponse, status_code=status.HTTP_201_CREATED)
async def register_voter(
    request: Request,
    body: VoterRegisterRequest,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*REGISTRATION_ROLES)),
):
    """
    Register a new voter. Requires REGISTRATION_OFFICER role or above.
    - Hashes national ID for deduplication
    - Encrypts all PII with AES-256-GCM
    - Issues blockchain token on Hyperledger Fabric
    - Writes immutable audit log
    """
    service = VoterService(db)
    return await service.register_voter(
        request=body,
        registered_by_id=current_user.id,
        ip_address=request.client.host if request.client else "unknown",
    )


@router.get("/{voter_id}", response_model=VoterResponse)
async def get_voter(
    voter_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*VERIFICATION_ROLES)),
):
    """Retrieve voter record by ID. Returns safe metadata only — no PII."""
    voter = await db.get(Voter, voter_id)
    if not voter:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Voter not found")
    return VoterResponse.model_validate(voter)


@router.patch("/{voter_id}/status", response_model=VoterResponse)
async def update_voter_status(
    voter_id: uuid.UUID,
    body: VoterStatusUpdate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(
        UserRole.COUNTY_ELECTION_MANAGER,
        UserRole.REGIONAL_COORDINATOR,
        UserRole.COMMISSIONER,
        UserRole.CHAIRPERSON,
    )),
):
    """Update voter status (VERIFIED / REJECTED / SUSPENDED). Logged immutably."""
    voter = await db.get(Voter, voter_id)
    if not voter:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Voter not found")

    old_status = voter.status
    voter.status = body.status

    action_map = {
        VoterStatus.VERIFIED: AuditAction.VOTER_UPDATED,
        VoterStatus.REJECTED: AuditAction.VOTER_REJECTED,
        VoterStatus.SUSPENDED: AuditAction.VOTER_UPDATED,
    }
    db.add(AuditLog(
        action=action_map.get(body.status, AuditAction.VOTER_UPDATED),
        performed_by=current_user.id,
        target_voter_id=voter.id,
        ip_address=request.client.host if request.client else None,
        meta_data={
            "old_status": old_status.value,
            "new_status": body.status.value,
            "reason": body.reason,
        },
    ))
    await db.commit()
    await db.refresh(voter)
    return VoterResponse.model_validate(voter)


@router.get("/token/{token_id}/validate")
async def validate_token(
    token_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*VERIFICATION_ROLES)),
):
    """
    Validate a voter's blockchain token.
    Used on election day by verification officers.
    """
    voter = await db.scalar(
        select(Voter).where(Voter.blockchain_token_id == token_id)
    )
    if not voter:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Token not found")

    from app.services.blockchain import BlockchainService
    bc = BlockchainService()
    token_state = await bc.validate_token(token_id)

    return {
        "token_id": token_id,
        "voter_status": voter.status.value,
        "token_status": token_state.get("status"),
        "polling_station_id": str(voter.polling_station_id),
        "region_id": str(voter.region_id),
    }


@router.get("/stats/summary")
async def registration_stats(
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(
        UserRole.COUNTY_ELECTION_MANAGER,
        UserRole.REGIONAL_COORDINATOR,
        UserRole.COMMISSIONER,
        UserRole.CHAIRPERSON,
        UserRole.OBSERVER,
    )),
):
    """Aggregated registration statistics for dashboards."""
    service = VoterService(db)
    return await service.get_registration_stats()
