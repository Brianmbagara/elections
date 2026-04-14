import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from pydantic import BaseModel

from app.db.session import get_db
from app.models.models import SystemUser, UserRole, PhaseState, SystemPhase, AuditLog, AuditAction
from app.schemas.schemas import RegistrationStats
from app.core.security import require_roles, hash_password
from app.core.config import settings
from app.services.voter_service import VoterService

router = APIRouter()

SUPER_ADMIN = (UserRole.CHAIRPERSON, UserRole.COMMISSIONER)


class CreateUserRequest(BaseModel):
    username: str
    email: str
    password: str
    role: UserRole
    assigned_region_id: uuid.UUID | None = None
    assigned_station_id: uuid.UUID | None = None


class UserResponse(BaseModel):
    id: uuid.UUID
    username: str
    email: str
    role: UserRole
    is_active: bool
    assigned_region_id: uuid.UUID | None
    assigned_station_id: uuid.UUID | None

    model_config = {"from_attributes": True}


class PhaseChangeRequest(BaseModel):
    new_phase: SystemPhase
    reason: str


# ── User management ───────────────────────────────────────────────────────

@router.post("/users", response_model=UserResponse, status_code=201)
async def create_system_user(
    body: CreateUserRequest,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*SUPER_ADMIN)),
):
    """Create a new system user (official, officer, observer). CHAIRPERSON/COMMISSIONER only."""
    existing = await db.scalar(
        select(SystemUser).where(
            (SystemUser.username == body.username) | (SystemUser.email == body.email)
        )
    )
    if existing:
        raise HTTPException(status_code=409, detail="Username or email already exists")

    user = SystemUser(
        username=body.username,
        email=body.email,
        hashed_password=hash_password(body.password),
        role=body.role,
        assigned_region_id=body.assigned_region_id,
        assigned_station_id=body.assigned_station_id,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return UserResponse.model_validate(user)


@router.get("/users", response_model=list[UserResponse])
async def list_users(
    role: UserRole | None = None,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*SUPER_ADMIN)),
):
    query = select(SystemUser)
    if role:
        query = query.where(SystemUser.role == role)
    result = await db.scalars(query.order_by(SystemUser.username))
    return [UserResponse.model_validate(u) for u in result.all()]


@router.patch("/users/{user_id}/deactivate", status_code=204)
async def deactivate_user(
    user_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(UserRole.CHAIRPERSON)),
):
    user = await db.get(SystemUser, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.role in (UserRole.CHAIRPERSON, UserRole.COMMISSIONER):
        raise HTTPException(status_code=403, detail="Cannot deactivate commissioners via this endpoint")
    user.is_active = False
    await db.commit()


# ── Phase controller ──────────────────────────────────────────────────────

@router.get("/phase")
async def get_current_phase(
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*SUPER_ADMIN)),
):
    phase = await db.get(PhaseState, 1)
    return {
        "current_phase": phase.current_phase.value if phase else settings.CURRENT_PHASE,
        "updated_at": phase.updated_at if phase else None,
    }


@router.post("/phase/transition")
async def transition_phase(
    body: PhaseChangeRequest,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(UserRole.CHAIRPERSON)),
):
    """
    Advance the system to a new phase.
    CHAIRPERSON only. Phase transitions are one-way and audited.
    """
    phase = await db.get(PhaseState, 1)
    if not phase:
        phase = PhaseState(id=1, current_phase=body.new_phase, updated_by=current_user.id)
        db.add(phase)
    else:
        old = phase.current_phase
        phase.current_phase = body.new_phase
        phase.updated_by = current_user.id
        db.add(AuditLog(
            action=AuditAction.PHASE_CHANGED,
            performed_by=current_user.id,
            meta_data={"old_phase": old.value, "new_phase": body.new_phase.value, "reason": body.reason},
        ))

    await db.commit()
    return {"message": f"Phase transitioned to {body.new_phase.value}", "new_phase": body.new_phase.value}


# ── Dashboard stats ───────────────────────────────────────────────────────

@router.get("/stats", response_model=RegistrationStats)
async def dashboard_stats(
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(
        *SUPER_ADMIN,
        UserRole.REGIONAL_COORDINATOR,
        UserRole.COUNTY_ELECTION_MANAGER,
    )),
):
    service = VoterService(db)
    return await service.get_registration_stats()
