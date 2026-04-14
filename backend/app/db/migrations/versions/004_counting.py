"""Phase 5-6 monitoring anomalies and tally records

Revision ID: 004_counting
Revises: 003_voting
Create Date: 2026-04-08
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID, JSONB

revision = "004_counting"
down_revision = "003_voting"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ── New enums ─────────────────────────────────────────────────────────
    # (SQLAlchemy native enum creation used)

    # Extend audit_action with counting/results events
    for action in ['TALLY_SUBMITTED', 'TALLY_VERIFIED', 'TALLY_REJECTED',
                   'RESULTS_PUBLISHED', 'WINNER_DECLARED']:
        op.execute(f"ALTER TYPE audit_action ADD VALUE IF NOT EXISTS '{action}'")

    # ── anomaly_events ────────────────────────────────────────────────────
    op.create_table(
        "anomaly_events",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("anomaly_type",
                  sa.Enum("DOUBLE_VOTE_ATTEMPT","RAPID_VOTE_PATTERN","STATION_OFFLINE",
                           "BLOCKCHAIN_LAG","UNUSUAL_REJECTION_RATE","SESSION_FLOOD",
                           name="anomaly_type"), nullable=False),
        sa.Column("polling_station_id", UUID(as_uuid=True),
                  sa.ForeignKey("polling_stations.id"), nullable=True),
        sa.Column("region_id", UUID(as_uuid=True),
                  sa.ForeignKey("regions.id"), nullable=True),
        sa.Column("severity", sa.String(20), nullable=False, default="WARNING"),
        sa.Column("description", sa.Text, nullable=False),
        sa.Column("metadata", JSONB, nullable=True),
        sa.Column("resolved", sa.Boolean, nullable=False, default=False),
        sa.Column("detected_at", sa.DateTime, nullable=False),
        sa.Column("resolved_at", sa.DateTime, nullable=True),
    )
    op.create_index("ix_anomaly_events_type", "anomaly_events", ["anomaly_type"])
    op.create_index("ix_anomaly_events_station", "anomaly_events", ["polling_station_id"])
    op.create_index("ix_anomaly_events_resolved", "anomaly_events", ["resolved"])
    op.create_index("ix_anomaly_events_detected_at", "anomaly_events", ["detected_at"])

    # ── tally_records ─────────────────────────────────────────────────────
    op.create_table(
        "tally_records",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("region_id", UUID(as_uuid=True),
                  sa.ForeignKey("regions.id"), nullable=False),
        sa.Column("position",
                  sa.Enum("PRESIDENT","GOVERNOR","SENATOR","WOMEN_REP","MP","MCA",
                           name="election_position"), nullable=False),
        sa.Column("tally_level", sa.String(20), nullable=False),
        sa.Column("candidate_tallies", JSONB, nullable=False, default={}),
        sa.Column("total_votes_cast", sa.Integer, nullable=False, default=0),
        sa.Column("total_valid_votes", sa.Integer, nullable=False, default=0),
        sa.Column("total_rejected_votes", sa.Integer, nullable=False, default=0),
        sa.Column("total_registered_voters", sa.Integer, nullable=False, default=0),
        sa.Column("status",
                  sa.Enum("DRAFT","SUBMITTED","VERIFIED","REJECTED",
                           name="tally_status"), nullable=False, default="DRAFT"),
        sa.Column("submitted_by", UUID(as_uuid=True),
                  sa.ForeignKey("system_users.id"), nullable=True),
        sa.Column("verified_by", UUID(as_uuid=True),
                  sa.ForeignKey("system_users.id"), nullable=True),
        sa.Column("form_reference", sa.String(100), nullable=True),
        sa.Column("created_at", sa.DateTime, nullable=False),
        sa.Column("updated_at", sa.DateTime, nullable=False),
    )
    op.create_index("ix_tally_records_region_position", "tally_records", ["region_id", "position"])
    op.create_index("ix_tally_records_level", "tally_records", ["tally_level"])
    op.create_index("ix_tally_records_status", "tally_records", ["status"])


def downgrade() -> None:
    op.drop_table("tally_records")
    op.drop_table("anomaly_events")
    op.execute("DROP TYPE IF EXISTS tally_status")
    op.execute("DROP TYPE IF EXISTS anomaly_type")
