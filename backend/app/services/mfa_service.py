"""
TOTP-based Multi-Factor Authentication for IEBC officials.
Uses pyotp (compatible with Google Authenticator, Authy).
Required for: CHAIRPERSON, COMMISSIONER, REGIONAL_COORDINATOR, RETURNING_OFFICER.
"""
import pyotp
import base64
import qrcode
import io
from datetime import datetime

from app.models.models import SystemUser, UserRole
from app.core.logging import get_logger

logger = get_logger(__name__)

# Roles that REQUIRE MFA
MFA_REQUIRED_ROLES = {
    UserRole.CHAIRPERSON,
    UserRole.COMMISSIONER,
    UserRole.REGIONAL_COORDINATOR,
    UserRole.RETURNING_OFFICER,
    UserRole.COUNTY_ELECTION_MANAGER,
}

MFA_ISSUER = "Election System IEBC"


class MFAService:
    @staticmethod
    def generate_secret() -> str:
        """Generate a new TOTP secret for a user."""
        return pyotp.random_base32()

    @staticmethod
    def get_totp_uri(secret: str, username: str) -> str:
        """Get provisioning URI for QR code generation."""
        totp = pyotp.TOTP(secret)
        return totp.provisioning_uri(
            name=username,
            issuer_name=MFA_ISSUER,
        )

    @staticmethod
    def generate_qr_base64(secret: str, username: str) -> str:
        """Generate QR code as base64 PNG for display in setup UI."""
        uri = MFAService.get_totp_uri(secret, username)
        qr = qrcode.QRCode(version=1, box_size=6, border=2)
        qr.add_data(uri)
        qr.make(fit=True)
        img = qr.make_image(fill_color="black", back_color="white")
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        return base64.b64encode(buf.getvalue()).decode("utf-8")

    @staticmethod
    def verify_totp(secret: str, code: str, valid_window: int = 1) -> bool:
        """
        Verify a TOTP code.
        valid_window=1 allows 30 seconds clock drift either side.
        """
        if not secret or not code:
            return False
        try:
            totp = pyotp.TOTP(secret)
            return totp.verify(code, valid_window=valid_window)
        except Exception as e:
            logger.error("TOTP verification error", error=str(e))
            return False

    @staticmethod
    def role_requires_mfa(role: UserRole) -> bool:
        return role in MFA_REQUIRED_ROLES

    @staticmethod
    def generate_backup_codes(count: int = 8) -> list[str]:
        """Generate one-time backup codes for account recovery."""
        import secrets
        return [
            f"{secrets.token_hex(3).upper()}-{secrets.token_hex(3).upper()}"
            for _ in range(count)
        ]
