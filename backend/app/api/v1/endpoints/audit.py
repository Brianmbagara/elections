import uuid
from datetime import datetime
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc

from app.db.session import get_db
from app.models.models import SystemUser, UserRole, AuditLog, AuditAction
from app.schemas.schemas import AuditLogResponse
from app.core.security import require_roles

router = APIRouter()

AUDIT_ROLES = (
    UserRole.OBSERVER,
    UserRole.COMMISSIONER,
    UserRole.CHAIRPERSON,
    UserRole.REGIONAL_COORDINATOR,
    UserRole.COUNTY_ELECTION_MANAGER,
)


@router.get("", response_model=list[AuditLogResponse])
async def list_audit_logs(
    action: AuditAction | None = None,
    performed_by: uuid.UUID | None = None,
    from_dt: datetime | None = Query(None, alias="from"),
    to_dt: datetime | None = Query(None, alias="to"),
    limit: int = Query(default=100, le=1000),
    offset: int = 0,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*AUDIT_ROLES)),
):
    """
    Query immutable audit logs with optional filters.
    Read-only. Available to observers and above.
    """
    query = select(AuditLog).order_by(desc(AuditLog.timestamp))

    if action:
        query = query.where(AuditLog.action == action)
    if performed_by:
        query = query.where(AuditLog.performed_by == performed_by)
    if from_dt:
        query = query.where(AuditLog.timestamp >= from_dt)
    if to_dt:
        query = query.where(AuditLog.timestamp <= to_dt)

    query = query.limit(limit).offset(offset)
    result = await db.scalars(query)
    return [AuditLogResponse.model_validate(log) for log in result.all()]


@router.get("/{log_id}", response_model=AuditLogResponse)
async def get_audit_log(
    log_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: SystemUser = Depends(require_roles(*AUDIT_ROLES)),
):
    log = await db.get(AuditLog, log_id)
    if not log:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Audit log entry not found")
    return AuditLogResponse.model_validate(log)
