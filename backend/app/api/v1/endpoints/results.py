import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from pydantic import BaseModel

from app.db.session import get_db
from app.models.models import (
    SystemUser, UserRole, TallyRecord, TallyStatus,
    AnomalyEvent, ElectionPosition, AuditLog, AuditAction,
)
from app.services.monitoring_service import MonitoringService
from app.services.counting_service import CountingService
from app.core.security import require_roles

router = APIRouter()

# Role groupings
COUNTING_ROLES = (
    UserRole.RETURNING_OFFICER,
    UserRole.COUNTY_ELECTION_MANAGER,
    UserRole.REGIONAL_COORDINATOR,
    UserRole.COMMISSIONER,
    UserRole.CHAIRPERSON,
)
RESULTS_READ_ROLES = (
    *COUNTING_ROLES,
    UserRole.OBSERVER,
    UserRole.ICT_OFFICER,
)
MONITORING_ROLES = (
    UserRole.PRESIDING_OFFICER,
    UserRole.ICT_OFFICER,
    UserRole.RETURNING_OFFICER,
    UserRole.COUNTY_ELECTION_MANAGER,
    UserRole.REGIONAL_COORDINATOR,
    UserRole.COMMISSIONER,
    UserRole.CHAIRPERSON,
    UserRole.OBSERVER,
)


# ── Pydantic models ───────────────────────────────────────────────────────

class TallyResponse(BaseModel):
    id: uuid.UUID
    region_id: uuid.UUID
    position: ElectionPosition
    tally_level: str
    candidate_tallies: dict
    total_votes_cast: int
    total_valid_votes: int
    total_rejected_votes: int
    total_registered_voters: int
    status: TallyStatus
    form_reference: Optional[str]
    created_at: str
    updated_at: str

    model_config = {"from_attributes": True}

    def model_post_init(self, __context):
        if hasattr(self, "created_at") and not isinstance(self.created_at, str):
            object.__setattr__(self, "created_at", self.created_at.isoformat())
        if hasattr(self, "updated_at") and not isinstance(self.updated_at, str):
            object.__setattr__(self, "updated_at", self.updated_at.isoformat())


class StationCountRequest(BaseModel):
    station_id: uuid.UUID
    position: ElectionPosition


class AggregateRequest(BaseModel):
    region_id: uuid.UUID
    position: ElectionPosition


class AnomalyResponse(BaseModel):
    id: uuid.UUID
    anomaly_type: str
    polling_station_id: Optional[uuid.UUID]
    severity: str
    description: str
    resolved: bool
    detected_at: str
    metadata: Optional[dict]

    model_config = {"from_attributes": True}

    def model_post_init(self, __context):
        if hasattr(self, "detected_at") and not isinstance(self.detected_at, str):
            object.__setattr__(self, "detected_at", self.detected_at.isoformat())


class WinnerDeclareRequest(BaseModel):
    position: ElectionPosition
    tally_level: str = "NATIONAL"
    official_statement: str


# ── Phase 5: Monitoring ───────────────────────────────────────────────────

@router.get("/monitor/station/{station_id}/health")
async def station_health(
    station_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*MONITORING_ROLES)),
):
    """Real-time health snapshot for a polling station."""
    service = MonitoringService(db)
    return await service.station_health_summary(station_id)


@router.post("/monitor/station/{station_id}/check")
async def run_anomaly_checks(
    station_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(
        UserRole.ICT_OFFICER,
        UserRole.PRESIDING_OFFICER,
        UserRole.CHAIRPERSON,
    )),
):
    """Trigger anomaly detection checks for a station."""
    service = MonitoringService(db)
    events = await service.run_all_checks(station_id)
    return {
        "station_id": str(station_id),
        "anomalies_detected": len(events),
        "events": [
            {
                "type": e.anomaly_type.value,
                "severity": e.severity,
                "description": e.description,
            }
            for e in events
        ],
    }


@router.get("/monitor/anomalies", response_model=list[AnomalyResponse])
async def list_anomalies(
    station_id: Optional[uuid.UUID] = None,
    severity: Optional[str] = None,
    include_resolved: bool = False,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*MONITORING_ROLES)),
):
    """List active (or all) anomaly events."""
    query = select(AnomalyEvent)
    if not include_resolved:
        query = query.where(AnomalyEvent.resolved == False)
    if station_id:
        query = query.where(AnomalyEvent.polling_station_id == station_id)
    if severity:
        query = query.where(AnomalyEvent.severity == severity.upper())
    query = query.order_by(AnomalyEvent.detected_at.desc()).limit(200)
    result = await db.scalars(query)
    return [AnomalyResponse.model_validate(e) for e in result.all()]


@router.patch("/monitor/anomalies/{anomaly_id}/resolve")
async def resolve_anomaly(
    anomaly_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(
        UserRole.ICT_OFFICER,
        UserRole.PRESIDING_OFFICER,
        UserRole.COMMISSIONER,
        UserRole.CHAIRPERSON,
    )),
):
    """Mark an anomaly as resolved."""
    service = MonitoringService(db)
    event = await service.resolve_anomaly(anomaly_id, current_user.username)
    return {"id": str(event.id), "resolved": event.resolved}


# ── Phase 6: Counting ─────────────────────────────────────────────────────

@router.post("/count/station", response_model=dict, status_code=201)
async def count_station(
    body: StationCountRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*COUNTING_ROLES)),
):
    """
    Phase 6 — Count votes at a polling station for one position.
    Retrieves encrypted votes from Fabric, decrypts and tallies them.
    """
    service = CountingService(db)
    tally = await service.count_station_votes(
        station_id=body.station_id,
        position=body.position,
        counted_by_id=current_user.id,
    )
    return {
        "tally_id": str(tally.id),
        "form_reference": tally.form_reference,
        "total_votes_cast": tally.total_votes_cast,
        "total_valid_votes": tally.total_valid_votes,
        "candidate_tallies": tally.candidate_tallies,
        "status": tally.status.value,
    }


@router.post("/count/aggregate", status_code=201)
async def aggregate_region(
    body: AggregateRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*COUNTING_ROLES)),
):
    """Aggregate child-level tallies into a parent region tally (Ward→Const→County→National)."""
    service = CountingService(db)
    tally = await service.aggregate_region(
        region_id=body.region_id,
        position=body.position,
        aggregated_by_id=current_user.id,
    )
    return {
        "tally_id": str(tally.id),
        "form_reference": tally.form_reference,
        "tally_level": tally.tally_level,
        "total_valid_votes": tally.total_valid_votes,
        "candidate_tallies": tally.candidate_tallies,
    }


@router.patch("/count/tally/{tally_id}/verify")
async def verify_tally(
    tally_id: uuid.UUID,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(
        UserRole.RETURNING_OFFICER,
        UserRole.COUNTY_ELECTION_MANAGER,
        UserRole.REGIONAL_COORDINATOR,
        UserRole.COMMISSIONER,
        UserRole.CHAIRPERSON,
    )),
):
    """Verify and sign off on a tally record."""
    service = CountingService(db)
    tally = await service.verify_tally(
        tally_id=tally_id,
        verified_by_id=current_user.id,
        ip_address=request.client.host if request.client else "unknown",
    )
    return {"tally_id": str(tally.id), "status": tally.status.value}


@router.get("/count/tallies")
async def list_tallies(
    position: Optional[ElectionPosition] = None,
    tally_level: Optional[str] = None,
    tally_status: Optional[TallyStatus] = None,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*RESULTS_READ_ROLES)),
):
    """List tally records with optional filters."""
    query = select(TallyRecord)
    if position:
        query = query.where(TallyRecord.position == position)
    if tally_level:
        query = query.where(TallyRecord.tally_level == tally_level.upper())
    if tally_status:
        query = query.where(TallyRecord.status == tally_status)
    query = query.order_by(TallyRecord.created_at.desc()).limit(500)
    result = await db.scalars(query)
    tallies = result.all()
    return [
        {
            "id": str(t.id),
            "region_id": str(t.region_id),
            "position": t.position.value,
            "tally_level": t.tally_level,
            "total_valid_votes": t.total_valid_votes,
            "candidate_count": len(t.candidate_tallies),
            "status": t.status.value,
            "form_reference": t.form_reference,
        }
        for t in tallies
    ]


# ── Phase 7: Results & winner declaration ─────────────────────────────────

@router.get("/results/{position}")
async def get_results(
    position: ElectionPosition,
    tally_level: str = "NATIONAL",
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*RESULTS_READ_ROLES)),
):
    """
    Phase 7 — Results summary for a position at a tally level.
    Returns provisional winner, full candidate standings, vote percentages.
    """
    service = CountingService(db)
    return await service.get_results_summary(position, tally_level.upper())


@router.get("/results/all/summary")
async def all_results_summary(
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*RESULTS_READ_ROLES)),
):
    """Summary of all positions at national level — for the results dashboard."""
    service = CountingService(db)
    positions = list(ElectionPosition)
    results = {}
    for pos in positions:
        try:
            results[pos.value] = await service.get_results_summary(pos, "NATIONAL")
        except Exception:
            results[pos.value] = {"position": pos.value, "status": "UNAVAILABLE"}
    return results


@router.post("/results/declare-winner")
async def declare_winner(
    body: WinnerDeclareRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(
        UserRole.CHAIRPERSON,
        UserRole.COMMISSIONER,
    )),
):
    """
    Phase 8 — IEBC Chairperson officially declares a winner.
    Writes permanent declaration to audit log.
    """
    service = CountingService(db)
    results = await service.get_results_summary(body.position, body.tally_level)

    if not results.get("provisional_winner"):
        raise HTTPException(
            status_code=400,
            detail="No verified results available to declare a winner from.",
        )

    winner = results["provisional_winner"]

    db.add(AuditLog(
        action=AuditAction.WINNER_DECLARED,
        performed_by=current_user.id,
        ip_address=request.client.host if request.client else "unknown",
        meta_data={
            "position": body.position.value,
            "winner_candidate_id": winner["candidate_id"],
            "winner_display_name": winner["display_name"],
            "votes": winner["votes"],
            "percentage": winner["percentage"],
            "total_valid_votes": results["total_valid_votes"],
            "official_statement": body.official_statement,
            "declared_by": current_user.username,
        },
    ))
    await db.commit()

    return {
        "declared": True,
        "position": body.position.value,
        "winner": winner,
        "total_valid_votes": results["total_valid_votes"],
        "official_statement": body.official_statement,
        "declared_by": current_user.username,
        "declared_at": datetime.utcnow().isoformat(),
    }


from datetime import datetime
