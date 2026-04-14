"""Phase 1 initial schema

Revision ID: 001_initial
Revises:
Create Date: 2026-04-07
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID, JSONB

revision = "001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ── Enums ─────────────────────────────────────────────────────────────
    # (Enums are created natively by sa.Enum via create_table below)

    # ── regions ───────────────────────────────────────────────────────────
    op.create_table(
        "regions",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("code", sa.String(50), unique=True, nullable=False),
        sa.Column("region_type", sa.Enum("NATIONAL","COUNTY","CONSTITUENCY","WARD", name="region_type"), nullable=False),
        sa.Column("parent_id", UUID(as_uuid=True), sa.ForeignKey("regions.id"), nullable=True),
        sa.Column("created_at", sa.DateTime, nullable=False),
    )
    op.create_index("ix_regions_code", "regions", ["code"])

    # ── polling_stations ──────────────────────────────────────────────────
    op.create_table(
        "polling_stations",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("code", sa.String(50), unique=True, nullable=False),
        sa.Column("region_id", UUID(as_uuid=True), sa.ForeignKey("regions.id"), nullable=False),
        sa.Column("capacity", sa.Integer, nullable=False, default=500),
        sa.Column("is_active", sa.Boolean, default=True),
        sa.Column("supports_offline", sa.Boolean, default=False),
        sa.Column("coordinates", JSONB, nullable=True),
        sa.Column("created_at", sa.DateTime, nullable=False),
    )
    op.create_index("ix_polling_stations_region_id", "polling_stations", ["region_id"])

    # ── system_users ──────────────────────────────────────────────────────
    op.create_table(
        "system_users",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("username", sa.String(100), unique=True, nullable=False),
        sa.Column("email", sa.String(255), unique=True, nullable=False),
        sa.Column("hashed_password", sa.String(255), nullable=False),
        sa.Column("role", sa.Enum("VOTER","REGISTRATION_OFFICER","CANDIDATE_REGISTRATION_OFFICER","PRESIDING_OFFICER","DEPUTY_PRESIDING_OFFICER","POLL_CLERK","ICT_OFFICER","RETURNING_OFFICER","COUNTY_ELECTION_MANAGER","REGIONAL_COORDINATOR","COMMISSIONER","CHAIRPERSON","OBSERVER", name="user_role"), nullable=False),
        sa.Column("assigned_region_id", UUID(as_uuid=True), sa.ForeignKey("regions.id"), nullable=True),
        sa.Column("assigned_station_id", UUID(as_uuid=True), sa.ForeignKey("polling_stations.id"), nullable=True),
        sa.Column("is_active", sa.Boolean, default=True),
        sa.Column("created_at", sa.DateTime, nullable=False),
        sa.Column("last_login", sa.DateTime, nullable=True),
    )
    op.create_index("ix_system_users_role", "system_users", ["role"])
    op.create_index("ix_system_users_username", "system_users", ["username"])

    # ── voters ────────────────────────────────────────────────────────────
    op.create_table(
        "voters",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("national_id_hash", sa.String(255), unique=True, nullable=False),
        sa.Column("encrypted_full_name", sa.Text, nullable=False),
        sa.Column("encrypted_date_of_birth", sa.Text, nullable=False),
        sa.Column("encrypted_phone", sa.Text, nullable=True),
        sa.Column("fingerprint_hash", sa.String(255), nullable=True),
        sa.Column("region_id", UUID(as_uuid=True), sa.ForeignKey("regions.id"), nullable=False),
        sa.Column("polling_station_id", UUID(as_uuid=True), sa.ForeignKey("polling_stations.id"), nullable=False),
        sa.Column("status", sa.Enum("PENDING","VERIFIED","REJECTED","SUSPENDED", name="voter_status"), nullable=False, default="PENDING"),
        sa.Column("blockchain_token_id", sa.String(255), unique=True, nullable=True),
        sa.Column("token_issued_at", sa.DateTime, nullable=True),
        sa.Column("registered_by", UUID(as_uuid=True), sa.ForeignKey("system_users.id"), nullable=True),
        sa.Column("registered_at", sa.DateTime, nullable=False),
        sa.Column("updated_at", sa.DateTime, nullable=False),
    )
    op.create_index("ix_voters_national_id_hash", "voters", ["national_id_hash"])
    op.create_index("ix_voters_polling_station_id", "voters", ["polling_station_id"])
    op.create_index("ix_voters_status", "voters", ["status"])
    op.create_index("ix_voters_blockchain_token_id", "voters", ["blockchain_token_id"])

    # ── audit_logs ────────────────────────────────────────────────────────
    op.create_table(
        "audit_logs",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("action", sa.Enum("VOTER_REGISTERED","VOTER_UPDATED","VOTER_REJECTED","TOKEN_ISSUED","LOGIN_SUCCESS","LOGIN_FAILED","UNAUTHORIZED_ACCESS","PHASE_CHANGED", name="audit_action"), nullable=False),
        sa.Column("performed_by", UUID(as_uuid=True), sa.ForeignKey("system_users.id"), nullable=True),
        sa.Column("target_voter_id", UUID(as_uuid=True), sa.ForeignKey("voters.id"), nullable=True),
        sa.Column("ip_address", sa.String(50), nullable=True),
        sa.Column("metadata", JSONB, nullable=True),
        sa.Column("timestamp", sa.DateTime, nullable=False, index=True),
    )
    op.create_index("ix_audit_logs_action", "audit_logs", ["action"])
    op.create_index("ix_audit_logs_performed_by", "audit_logs", ["performed_by"])

    # ── phase_state ───────────────────────────────────────────────────────
    op.create_table(
        "phase_state",
        sa.Column("id", sa.Integer, primary_key=True, default=1),
        sa.Column("current_phase", sa.Enum("SETUP","REGISTRATION","AUTHENTICATION","VOTING","COUNTING","RESULTS","AUDIT", name="system_phase"), nullable=False, default="REGISTRATION"),
        sa.Column("updated_at", sa.DateTime, nullable=False),
        sa.Column("updated_by", UUID(as_uuid=True), sa.ForeignKey("system_users.id"), nullable=True),
    )

    # Seed initial phase state
    op.execute("INSERT INTO phase_state (id, current_phase, updated_at) VALUES (1, 'REGISTRATION', NOW())")


def downgrade() -> None:
    op.drop_table("phase_state")
    op.drop_table("audit_logs")
    op.drop_table("voters")
    op.drop_table("system_users")
    op.drop_table("polling_stations")
    op.drop_table("regions")
    op.execute("DROP TYPE IF EXISTS audit_action")
    op.execute("DROP TYPE IF EXISTS system_phase")
    op.execute("DROP TYPE IF EXISTS voter_status")
    op.execute("DROP TYPE IF EXISTS user_role")
    op.execute("DROP TYPE IF EXISTS region_type")
