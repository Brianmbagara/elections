"""Phase 2 candidate registration schema

Revision ID: 002_candidates
Revises: 001_initial
Create Date: 2026-04-08
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

revision = "002_candidates"
down_revision = "001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ── New enums ─────────────────────────────────────────────────────────
    # (SQLAlchemy native enum creation used)

    # Extend audit_action enum with candidate actions
    op.execute("ALTER TYPE audit_action ADD VALUE IF NOT EXISTS 'CANDIDATE_REGISTERED'")
    op.execute("ALTER TYPE audit_action ADD VALUE IF NOT EXISTS 'CANDIDATE_APPROVED'")
    op.execute("ALTER TYPE audit_action ADD VALUE IF NOT EXISTS 'CANDIDATE_REJECTED'")
    op.execute("ALTER TYPE audit_action ADD VALUE IF NOT EXISTS 'CANDIDATE_UPDATED'")

    # ── parties ───────────────────────────────────────────────────────────
    op.create_table(
        "parties",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("name", sa.String(255), unique=True, nullable=False),
        sa.Column("abbreviation", sa.String(20), unique=True, nullable=False),
        sa.Column("is_active", sa.Boolean, default=True, nullable=False),
        sa.Column("created_at", sa.DateTime, nullable=False),
    )
    op.create_index("ix_parties_abbreviation", "parties", ["abbreviation"])

    # ── candidates ────────────────────────────────────────────────────────
    op.create_table(
        "candidates",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),

        # Encrypted PII
        sa.Column("encrypted_full_name", sa.Text, nullable=False),
        sa.Column("encrypted_date_of_birth", sa.Text, nullable=False),
        sa.Column("encrypted_national_id", sa.Text, nullable=False),
        sa.Column("national_id_hash", sa.String(255), unique=True, nullable=False),

        # Public display
        sa.Column("display_name", sa.String(255), nullable=False),
        sa.Column("photo_url", sa.String(500), nullable=True),
        sa.Column("photo_key", sa.String(500), nullable=True),

        # Election details
        sa.Column("position", sa.Enum("PRESIDENT","GOVERNOR","SENATOR","WOMEN_REP","MP","MCA",
                                       name="election_position"), nullable=False),
        sa.Column("region_id", UUID(as_uuid=True), sa.ForeignKey("regions.id"), nullable=False),
        sa.Column("party_id", UUID(as_uuid=True), sa.ForeignKey("parties.id"), nullable=True),
        sa.Column("is_independent", sa.Boolean, default=False, nullable=False),

        # Status
        sa.Column("status", sa.Enum("PENDING","APPROVED","REJECTED","WITHDRAWN",
                                     name="candidate_status"), nullable=False, default="PENDING"),
        sa.Column("rejection_reason", sa.Text, nullable=True),

        # Eligibility checks
        sa.Column("meets_age_requirement", sa.Boolean, nullable=True),
        sa.Column("meets_citizenship_requirement", sa.Boolean, nullable=True),
        sa.Column("meets_education_requirement", sa.Boolean, nullable=True),
        sa.Column("has_no_criminal_conviction", sa.Boolean, nullable=True),

        # Audit
        sa.Column("registered_by", UUID(as_uuid=True), sa.ForeignKey("system_users.id"), nullable=True),
        sa.Column("approved_by", UUID(as_uuid=True), sa.ForeignKey("system_users.id"), nullable=True),
        sa.Column("registered_at", sa.DateTime, nullable=False),
        sa.Column("updated_at", sa.DateTime, nullable=False),

        sa.UniqueConstraint("national_id_hash", "position", name="uq_candidate_position"),
    )
    op.create_index("ix_candidates_position", "candidates", ["position"])
    op.create_index("ix_candidates_region_id", "candidates", ["region_id"])
    op.create_index("ix_candidates_status", "candidates", ["status"])
    op.create_index("ix_candidates_national_id_hash", "candidates", ["national_id_hash"])

    # Seed core Kenyan parties
    op.execute("""
        INSERT INTO parties (id, name, abbreviation, is_active, created_at) VALUES
        (gen_random_uuid(), 'Jubilee Party', 'JP', true, NOW()),
        (gen_random_uuid(), 'Orange Democratic Movement', 'ODM', true, NOW()),
        (gen_random_uuid(), 'United Democratic Alliance', 'UDA', true, NOW()),
        (gen_random_uuid(), 'Wiper Democratic Movement', 'WDM', true, NOW()),
        (gen_random_uuid(), 'AMANI National Congress', 'ANC', true, NOW()),
        (gen_random_uuid(), 'Ford Kenya', 'FORD-K', true, NOW())
    """)


def downgrade() -> None:
    op.drop_table("candidates")
    op.drop_table("parties")
    op.execute("DROP TYPE IF EXISTS candidate_status")
    op.execute("DROP TYPE IF EXISTS election_position")
