"""Phase enhancements - MFA and account security fields

Revision ID: 005_security_enhancements
Revises: 004_counting
Create Date: 2026-04-10
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

revision = "005_security_enhancements"
down_revision = "004_counting"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ── MFA fields on system_users ────────────────────────────────────────
    op.add_column("system_users", sa.Column(
        "mfa_enabled", sa.Boolean, nullable=False, server_default="false"
    ))
    op.add_column("system_users", sa.Column(
        "mfa_secret", sa.String(255), nullable=True
    ))
    op.add_column("system_users", sa.Column(
        "mfa_backup_codes", JSONB, nullable=True
    ))
    op.add_column("system_users", sa.Column(
        "failed_login_attempts", sa.Integer, nullable=False, server_default="0"
    ))
    op.add_column("system_users", sa.Column(
        "locked_until", sa.DateTime, nullable=True
    ))

    # ── HMAC signature column on audit_logs ───────────────────────────────
    op.add_column("audit_logs", sa.Column(
        "signature", sa.String(64), nullable=True,
        comment="HMAC-SHA256 signature for tamper detection"
    ))
    op.create_index("ix_audit_logs_signature", "audit_logs", ["signature"])

    # ── Index for account lockout queries ─────────────────────────────────
    op.create_index("ix_system_users_locked_until", "system_users", ["locked_until"])


def downgrade() -> None:
    op.drop_index("ix_system_users_locked_until", "system_users")
    op.drop_index("ix_audit_logs_signature", "audit_logs")
    op.drop_column("audit_logs", "signature")
    op.drop_column("system_users", "locked_until")
    op.drop_column("system_users", "failed_login_attempts")
    op.drop_column("system_users", "mfa_backup_codes")
    op.drop_column("system_users", "mfa_secret")
    op.drop_column("system_users", "mfa_enabled")
