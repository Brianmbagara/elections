"""
HMAC-SHA256 signing for audit log entries.
Each log entry gets a cryptographic signature over its content.
Auditors can verify no log entries have been altered.
"""
import hashlib
import hmac
import json
from datetime import datetime

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger(__name__)


def _sign_key() -> bytes:
    """Derive a signing key from the app secret."""
    return hashlib.sha256(
        f"AUDIT_SIGN:{settings.JWT_SECRET_KEY}".encode()
    ).digest()


def sign_audit_entry(
    action: str,
    performed_by: str | None,
    ip_address: str | None,
    metadata: dict | None,
    timestamp: datetime,
) -> str:
    """
    Generate HMAC-SHA256 signature for an audit log entry.
    Signs: action + performed_by + ip + timestamp + metadata
    Returns hex digest.
    """
    payload = json.dumps({
        "action": action,
        "performed_by": str(performed_by) if performed_by else None,
        "ip_address": ip_address,
        "timestamp": timestamp.isoformat(),
        "metadata": metadata or {},
    }, sort_keys=True)

    sig = hmac.new(
        _sign_key(),
        payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return sig


def verify_audit_entry(
    action: str,
    performed_by: str | None,
    ip_address: str | None,
    metadata: dict | None,
    timestamp: datetime,
    stored_signature: str,
) -> bool:
    """
    Verify an audit log entry's HMAC signature.
    Returns True if the entry is unmodified.
    """
    expected = sign_audit_entry(
        action, performed_by, ip_address, metadata, timestamp
    )
    return hmac.compare_digest(expected, stored_signature)


def verify_audit_chain(entries: list[dict]) -> dict:
    """
    Verify a sequence of audit log entries.
    Returns summary: {total, valid, tampered, first_tampered_id}
    """
    valid = 0
    tampered = []

    for entry in entries:
        sig = entry.get("signature")
        if not sig:
            tampered.append(entry.get("id"))
            continue

        ok = verify_audit_entry(
            action=entry["action"],
            performed_by=entry.get("performed_by"),
            ip_address=entry.get("ip_address"),
            meta_data=entry.get("metadata"),
            timestamp=datetime.fromisoformat(entry["timestamp"]),
            stored_signature=sig,
        )
        if ok:
            valid += 1
        else:
            tampered.append(entry.get("id"))

    return {
        "total": len(entries),
        "valid": valid,
        "tampered": len(tampered),
        "tampered_ids": tampered[:10],  # first 10 only
        "integrity": "PASS" if not tampered else "FAIL",
    }
