import uuid
from datetime import datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from app.models.models import (
    AnomalyEvent, AnomalyType, VoteRecord, VotingSession, SessionStatus,
    AuditLog, AuditAction,
)
from app.core.logging import get_logger

logger = get_logger(__name__)

# Thresholds
RAPID_VOTE_WINDOW_MINUTES  = 5    # Window to check for abnormal vote rate
RAPID_VOTE_THRESHOLD       = 50   # Votes per window that trigger alert
SESSION_FLOOD_WINDOW_MINS  = 10   # Window for session creation rate check
SESSION_FLOOD_THRESHOLD    = 30   # Sessions per window per station


class MonitoringService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def run_all_checks(self, station_id: uuid.UUID) -> list[AnomalyEvent]:
        """Run all anomaly checks for a station. Called periodically by ICT officers."""
        found: list[AnomalyEvent] = []
        found += await self.check_rapid_vote_pattern(station_id)
        found += await self.check_session_flood(station_id)
        return found

    async def check_rapid_vote_pattern(self, station_id: uuid.UUID) -> list[AnomalyEvent]:
        """Alert if votes are being cast at an implausibly fast rate."""
        window_start = datetime.utcnow() - timedelta(minutes=RAPID_VOTE_WINDOW_MINUTES)
        count = await self.db.scalar(
            select(func.count(VoteRecord.id)).where(
                VoteRecord.polling_station_id == station_id,
                VoteRecord.cast_at >= window_start,
            )
        ) or 0

        if count > RAPID_VOTE_THRESHOLD:
            return [await self._create_anomaly(
                anomaly_type=AnomalyType.RAPID_VOTE_PATTERN,
                station_id=station_id,
                severity="HIGH",
                description=(
                    f"{count} votes cast in {RAPID_VOTE_WINDOW_MINUTES} minutes at this station. "
                    f"Threshold: {RAPID_VOTE_THRESHOLD}. Possible ballot stuffing."
                ),
                meta_data={
                    "votes_in_window": count,
                    "window_minutes": RAPID_VOTE_WINDOW_MINUTES,
                    "threshold": RAPID_VOTE_THRESHOLD,
                },
            )]
        return []

    async def check_session_flood(self, station_id: uuid.UUID) -> list[AnomalyEvent]:
        """Alert if too many voting sessions created in a short window."""
        window_start = datetime.utcnow() - timedelta(minutes=SESSION_FLOOD_WINDOW_MINS)
        count = await self.db.scalar(
            select(func.count(VotingSession.id)).where(
                VotingSession.polling_station_id == station_id,
                VotingSession.created_at >= window_start,
            )
        ) or 0

        if count > SESSION_FLOOD_THRESHOLD:
            return [await self._create_anomaly(
                anomaly_type=AnomalyType.SESSION_FLOOD,
                station_id=station_id,
                severity="HIGH",
                description=(
                    f"{count} voting sessions created in {SESSION_FLOOD_WINDOW_MINS} minutes. "
                    f"Threshold: {SESSION_FLOOD_THRESHOLD}. Possible automated attack."
                ),
                meta_data={"sessions_in_window": count, "threshold": SESSION_FLOOD_THRESHOLD},
            )]
        return []

    async def record_double_vote_anomaly(
        self, station_id: uuid.UUID, token_id: str, ip: str
    ) -> AnomalyEvent:
        """Called directly when a double-vote attempt is detected during casting."""
        return await self._create_anomaly(
            anomaly_type=AnomalyType.DOUBLE_VOTE_ATTEMPT,
            station_id=station_id,
            severity="CRITICAL",
            description=f"Double-vote attempt detected for token {token_id[:16]}... from {ip}",
            meta_data={"partial_token": token_id[:16], "ip_address": ip},
        )

    async def _create_anomaly(
        self,
        anomaly_type: AnomalyType,
        station_id: uuid.UUID | None,
        severity: str,
        description: str,
        metadata: dict | None = None,
        region_id: uuid.UUID | None = None,
    ) -> AnomalyEvent:
        event = AnomalyEvent(
            anomaly_type=anomaly_type,
            polling_station_id=station_id,
            region_id=region_id,
            severity=severity,
            description=description,
            meta_data=metadata,
            detected_at=datetime.utcnow(),
        )
        self.db.add(event)
        await self.db.commit()
        await self.db.refresh(event)
        logger.warning(
            "Anomaly detected",
            type=anomaly_type.value,
            severity=severity,
            station_id=str(station_id) if station_id else None,
        )
        return event

    async def get_active_anomalies(
        self,
        station_id: uuid.UUID | None = None,
        severity: str | None = None,
    ) -> list[AnomalyEvent]:
        query = select(AnomalyEvent).where(AnomalyEvent.resolved == False)
        if station_id:
            query = query.where(AnomalyEvent.polling_station_id == station_id)
        if severity:
            query = query.where(AnomalyEvent.severity == severity)
        query = query.order_by(AnomalyEvent.detected_at.desc())
        result = await self.db.scalars(query)
        return list(result.all())

    async def resolve_anomaly(
        self, anomaly_id: uuid.UUID, resolved_by: str
    ) -> AnomalyEvent:
        anomaly = await self.db.get(AnomalyEvent, anomaly_id)
        if not anomaly:
            from fastapi import HTTPException
            raise HTTPException(status_code=404, detail="Anomaly not found")
        anomaly.resolved = True
        anomaly.resolved_at = datetime.utcnow()
        if anomaly.meta_data is None:
            anomaly.meta_data = {}
        anomaly.meta_data["resolved_by"] = resolved_by
        await self.db.commit()
        await self.db.refresh(anomaly)
        return anomaly

    async def station_health_summary(self, station_id: uuid.UUID) -> dict:
        """Real-time health snapshot for a polling station."""
        from sqlalchemy import and_
        now = datetime.utcnow()
        one_hour_ago = now - timedelta(hours=1)

        votes_last_hour = await self.db.scalar(
            select(func.count(VoteRecord.id)).where(
                VoteRecord.polling_station_id == station_id,
                VoteRecord.cast_at >= one_hour_ago,
            )
        ) or 0

        active_sessions = await self.db.scalar(
            select(func.count(VotingSession.id)).where(
                VotingSession.polling_station_id == station_id,
                VotingSession.status == SessionStatus.ACTIVE,
            )
        ) or 0

        open_anomalies = await self.db.scalar(
            select(func.count(AnomalyEvent.id)).where(
                AnomalyEvent.polling_station_id == station_id,
                AnomalyEvent.resolved == False,
            )
        ) or 0

        critical_anomalies = await self.db.scalar(
            select(func.count(AnomalyEvent.id)).where(
                AnomalyEvent.polling_station_id == station_id,
                AnomalyEvent.resolved == False,
                AnomalyEvent.severity == "CRITICAL",
            )
        ) or 0

        return {
            "polling_station_id": str(station_id),
            "votes_last_hour": votes_last_hour,
            "active_sessions": active_sessions,
            "open_anomalies": open_anomalies,
            "critical_anomalies": critical_anomalies,
            "health_status": "CRITICAL" if critical_anomalies > 0
                             else "WARNING" if open_anomalies > 0
                             else "HEALTHY",
            "checked_at": now.isoformat(),
        }
