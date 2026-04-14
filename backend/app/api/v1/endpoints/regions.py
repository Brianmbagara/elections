import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.db.session import get_db
from app.models.models import SystemUser, UserRole, Region, PollingStation
from app.schemas.schemas import (
    RegionCreate, RegionResponse,
    PollingStationCreate, PollingStationResponse,
)
from app.core.security import require_roles

router = APIRouter()

ADMIN_ROLES = (
    UserRole.COUNTY_ELECTION_MANAGER,
    UserRole.REGIONAL_COORDINATOR,
    UserRole.COMMISSIONER,
    UserRole.CHAIRPERSON,
)


# ── Regions ───────────────────────────────────────────────────────────────

@router.get("", response_model=list[RegionResponse])
async def list_regions(
    region_type: str | None = None,
    parent_id: uuid.UUID | None = None,
    db: AsyncSession = Depends(get_db),
):
    """List regions. Filterable by type (NATIONAL/COUNTY/CONSTITUENCY/WARD) and parent."""
    query = select(Region)
    if region_type:
        query = query.where(Region.region_type == region_type.upper())
    if parent_id:
        query = query.where(Region.parent_id == parent_id)
    result = await db.scalars(query.order_by(Region.name))
    return [RegionResponse.model_validate(r) for r in result.all()]


@router.post("", response_model=RegionResponse, status_code=status.HTTP_201_CREATED)
async def create_region(
    body: RegionCreate,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*ADMIN_ROLES)),
):
    existing = await db.scalar(select(Region).where(Region.code == body.code))
    if existing:
        raise HTTPException(status_code=409, detail=f"Region code '{body.code}' already exists")

    region = Region(**body.model_dump())
    db.add(region)
    await db.commit()
    await db.refresh(region)
    return RegionResponse.model_validate(region)


@router.get("/{region_id}", response_model=RegionResponse)
async def get_region(region_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    region = await db.get(Region, region_id)
    if not region:
        raise HTTPException(status_code=404, detail="Region not found")
    return RegionResponse.model_validate(region)


# ── Polling stations ──────────────────────────────────────────────────────

@router.get("/{region_id}/stations", response_model=list[PollingStationResponse])
async def list_stations(
    region_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
):
    result = await db.scalars(
        select(PollingStation)
        .where(PollingStation.region_id == region_id, PollingStation.is_active == True)
        .order_by(PollingStation.name)
    )
    return [PollingStationResponse.model_validate(s) for s in result.all()]


@router.post("/{region_id}/stations", response_model=PollingStationResponse, status_code=201)
async def create_station(
    region_id: uuid.UUID,
    body: PollingStationCreate,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*ADMIN_ROLES)),
):
    region = await db.get(Region, region_id)
    if not region:
        raise HTTPException(status_code=404, detail="Region not found")

    existing = await db.scalar(select(PollingStation).where(PollingStation.code == body.code))
    if existing:
        raise HTTPException(status_code=409, detail=f"Station code '{body.code}' already exists")

    station = PollingStation(**body.model_dump(), region_id=region_id)
    db.add(station)
    await db.commit()
    await db.refresh(station)
    return PollingStationResponse.model_validate(station)


@router.delete("/{region_id}/stations/{station_id}", status_code=204)
async def deactivate_station(
    region_id: uuid.UUID,
    station_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(UserRole.CHAIRPERSON, UserRole.COMMISSIONER)),
):
    station = await db.get(PollingStation, station_id)
    if not station or station.region_id != region_id:
        raise HTTPException(status_code=404, detail="Station not found")
    station.is_active = False
    await db.commit()
