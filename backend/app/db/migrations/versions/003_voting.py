"""Phase 3+4 voting sessions and vote records

Revision ID: 003_voting
Revises: 002_candidates
Create Date: 2026-04-08
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID, JSONB

revision = "003_voting"
down_revision = "002_candidates"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ── New enums ─────────────────────────────────────────────────────────
    # (SQLAlchemy native enum creation used)

    # Extend audit_action with voting events
    op.execute("ALTER TYPE audit_action ADD VALUE IF NOT EXISTS 'SESSION_CREATED'")
    op.execute("ALTER TYPE audit_action ADD VALUE IF NOT EXISTS 'SESSION_EXPIRED'")
    op.execute("ALTER TYPE audit_action ADD VALUE IF NOT EXISTS 'SESSION_REFRESHED'")
    op.execute("ALTER TYPE audit_action ADD VALUE IF NOT EXISTS 'VOTE_CAST'")
    op.execute("ALTER TYPE audit_action ADD VALUE IF NOT EXISTS 'DOUBLE_VOTE_ATTEMPT'")

    # ── voting_sessions ───────────────────────────────────────────────────
    op.create_table(
        "voting_sessions",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("voter_token_hash", sa.String(255), unique=True, nullable=False),
        sa.Column("polling_station_id", UUID(as_uuid=True),
                  sa.ForeignKey("polling_stations.id"), nullable=False),
        sa.Column("region_id", UUID(as_uuid=True),
                  sa.ForeignKey("regions.id"), nullable=False),
        sa.Column("status", sa.Enum("ACTIVE","COMPLETED","EXPIRED","REVOKED",
                                     name="session_status"), nullable=False, default="ACTIVE"),
        sa.Column("created_at",   sa.DateTime, nullable=False),
        sa.Column("expires_at",   sa.DateTime, nullable=False),
        sa.Column("refreshed_at", sa.DateTime, nullable=True),
        sa.Column("completed_at", sa.DateTime, nullable=True),
        sa.Column("booth_number", sa.Integer, nullable=True),
    )
    op.create_index("ix_voting_sessions_voter_token_hash", "voting_sessions", ["voter_token_hash"])
    op.create_index("ix_voting_sessions_status", "voting_sessions", ["status"])
    op.create_index("ix_voting_sessions_station", "voting_sessions", ["polling_station_id"])

    # ── vote_records ──────────────────────────────────────────────────────
    op.create_table(
        "vote_records",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("session_id", UUID(as_uuid=True),
                  sa.ForeignKey("voting_sessions.id"), nullable=False, unique=True),
        sa.Column("polling_station_id", UUID(as_uuid=True),
                  sa.ForeignKey("polling_stations.id"), nullable=False),
        sa.Column("region_id", UUID(as_uuid=True),
                  sa.ForeignKey("regions.id"), nullable=False),
        sa.Column("blockchain_tx_ids", JSONB, nullable=False),
        sa.Column("cast_at", sa.DateTime, nullable=False),
    )
    op.create_index("ix_vote_records_session_id", "vote_records", ["session_id"])
    op.create_index("ix_vote_records_station", "vote_records", ["polling_station_id"])
    op.create_index("ix_vote_records_cast_at", "vote_records", ["cast_at"])


def downgrade() -> None:
    op.drop_table("vote_records")
    op.drop_table("voting_sessions")
    op.execute("DROP TYPE IF EXISTS session_status")
