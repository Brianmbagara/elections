import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status, UploadFile, File, Form
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.db.session import get_db
from app.models.models import (
    SystemUser, UserRole, Candidate, CandidateStatus, Party, ElectionPosition,
)
from app.schemas.candidate_schemas import (
    CandidateRegisterRequest, CandidateResponse,
    CandidateStatusUpdate, BallotCandidateResponse,
    PartyCreate, PartyResponse,
)
from app.core.security import require_roles
from app.services.candidate_service import CandidateService

router = APIRouter()

REGISTRATION_ROLES = (
    UserRole.CANDIDATE_REGISTRATION_OFFICER,
    UserRole.COUNTY_ELECTION_MANAGER,
    UserRole.REGIONAL_COORDINATOR,
    UserRole.COMMISSIONER,
    UserRole.CHAIRPERSON,
)

APPROVAL_ROLES = (
    UserRole.REGIONAL_COORDINATOR,
    UserRole.COMMISSIONER,
    UserRole.CHAIRPERSON,
)

READ_ROLES = (
    UserRole.CANDIDATE_REGISTRATION_OFFICER,
    UserRole.COUNTY_ELECTION_MANAGER,
    UserRole.REGIONAL_COORDINATOR,
    UserRole.COMMISSIONER,
    UserRole.CHAIRPERSON,
    UserRole.OBSERVER,
    UserRole.PRESIDING_OFFICER,
    UserRole.RETURNING_OFFICER,
)


# ── Parties ───────────────────────────────────────────────────────────────

@router.get("/parties", response_model=list[PartyResponse])
async def list_parties(db: AsyncSession = Depends(get_db)):
    """Public — no auth required (ballot display needs party info)."""
    result = await db.scalars(
        select(Party).where(Party.is_active == True).order_by(Party.name)
    )
    return [PartyResponse.model_validate(p) for p in result.all()]


@router.post("/parties", response_model=PartyResponse, status_code=201)
async def create_party(
    body: PartyCreate,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(
        UserRole.COMMISSIONER, UserRole.CHAIRPERSON
    )),
):
    existing = await db.scalar(
        select(Party).where(Party.abbreviation == body.abbreviation.upper())
    )
    if existing:
        raise HTTPException(status_code=409, detail=f"Party '{body.abbreviation}' already exists")

    party = Party(name=body.name, abbreviation=body.abbreviation.upper())
    db.add(party)
    await db.commit()
    await db.refresh(party)
    return PartyResponse.model_validate(party)


# ── Candidate registration ────────────────────────────────────────────────

@router.post("", response_model=CandidateResponse, status_code=201)
async def register_candidate(
    request: Request,
    # Form fields (multipart for photo upload)
    full_name: str = Form(...),
    national_id: str = Form(...),
    date_of_birth: str = Form(...),
    display_name: str = Form(...),
    position: ElectionPosition = Form(...),
    region_id: uuid.UUID = Form(...),
    party_id: Optional[uuid.UUID] = Form(None),
    is_independent: bool = Form(False),
    photo: Optional[UploadFile] = File(None),
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*REGISTRATION_ROLES)),
):
    """
    Register a candidate with optional photo upload (multipart/form-data).
    Enforces position → region type eligibility rules.
    """
    service = CandidateService(db)
    return await service.register_candidate(
        full_name=full_name,
        national_id=national_id,
        date_of_birth=date_of_birth,
        display_name=display_name,
        position=position,
        region_id=region_id,
        party_id=party_id,
        is_independent=is_independent,
        photo=photo,
        registered_by_id=current_user.id,
        ip_address=request.client.host if request.client else "unknown",
    )


@router.get("", response_model=list[CandidateResponse])
async def list_candidates(
    position: Optional[ElectionPosition] = None,
    region_id: Optional[uuid.UUID] = None,
    status_filter: Optional[CandidateStatus] = None,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*READ_ROLES)),
):
    """List candidates with optional filters."""
    query = select(Candidate)
    if position:
        query = query.where(Candidate.position == position)
    if region_id:
        query = query.where(Candidate.region_id == region_id)
    if status_filter:
        query = query.where(Candidate.status == status_filter)
    query = query.order_by(Candidate.display_name)
    result = await db.scalars(query)
    return [CandidateResponse.model_validate(c) for c in result.all()]


@router.get("/ballot", response_model=list[BallotCandidateResponse])
async def candidates_for_ballot(
    region_id: uuid.UUID,
    position: ElectionPosition,
    db: AsyncSession = Depends(get_db),
):
    """
    Public ballot view — returns only APPROVED candidates for a region+position.
    Used by the voting booth in Phase 4. No auth required (ballot display is public).
    """
    service = CandidateService(db)
    candidates = await service.get_candidates_for_ballot(region_id, position)
    return [BallotCandidateResponse.model_validate(c) for c in candidates]


@router.get("/stats")
async def candidate_stats(
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*APPROVAL_ROLES)),
):
    service = CandidateService(db)
    return await service.get_registration_stats()


@router.get("/{candidate_id}", response_model=CandidateResponse)
async def get_candidate(
    candidate_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*READ_ROLES)),
):
    candidate = await db.get(Candidate, candidate_id)
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate not found")
    return CandidateResponse.model_validate(candidate)


@router.patch("/{candidate_id}/approve", response_model=CandidateResponse)
async def approve_candidate(
    candidate_id: uuid.UUID,
    request: Request,
    body: Optional[CandidateStatusUpdate] = None,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*APPROVAL_ROLES)),
):
    service = CandidateService(db)
    return await service.approve_candidate(
        candidate_id=candidate_id,
        approved_by_id=current_user.id,
        ip_address=request.client.host if request.client else "unknown",
        eligibility_overrides=body.eligibility_overrides if body else None,
    )


@router.patch("/{candidate_id}/reject", response_model=CandidateResponse)
async def reject_candidate(
    candidate_id: uuid.UUID,
    request: Request,
    body: CandidateStatusUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*APPROVAL_ROLES)),
):
    if not body.reason:
        raise HTTPException(status_code=400, detail="Rejection reason is required")
    service = CandidateService(db)
    return await service.reject_candidate(
        candidate_id=candidate_id,
        reason=body.reason,
        rejected_by_id=current_user.id,
        ip_address=request.client.host if request.client else "unknown",
    )


@router.patch("/{candidate_id}/photo", response_model=CandidateResponse)
async def update_photo(
    candidate_id: uuid.UUID,
    photo: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*REGISTRATION_ROLES)),
):
    """Replace a candidate's photo."""
    candidate = await db.get(Candidate, candidate_id)
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate not found")

    from app.services.storage import PhotoStorageService
    storage = PhotoStorageService()

    # Remove old photo if present
    if candidate.photo_key:
        await storage.delete_photo(candidate.photo_key)

    photo_key, photo_url = await storage.save_photo(photo, str(candidate_id))
    candidate.photo_key = photo_key
    candidate.photo_url = photo_url

    await db.commit()
    await db.refresh(candidate)
    return CandidateResponse.model_validate(candidate)
