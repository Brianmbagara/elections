import base64
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
import os

from app.core.config import settings


class EncryptionService:
    """
    AES-256-GCM symmetric encryption for PII fields.
    Each value gets a unique 12-byte nonce prepended to the ciphertext.
    """

    def __init__(self):
        key_bytes = settings.AES_ENCRYPTION_KEY.encode()[:32]
        # Pad to exactly 32 bytes if shorter
        key_bytes = key_bytes.ljust(32, b"\x00")
        self._aesgcm = AESGCM(key_bytes)

    def encrypt(self, plaintext: str) -> str:
        """Encrypt plaintext and return base64(nonce + ciphertext)."""
        nonce = os.urandom(12)
        ciphertext = self._aesgcm.encrypt(nonce, plaintext.encode("utf-8"), None)
        return base64.b64encode(nonce + ciphertext).decode("utf-8")

    def decrypt(self, encrypted: str) -> str:
        """Decrypt base64(nonce + ciphertext) back to plaintext."""
        raw = base64.b64decode(encrypted.encode("utf-8"))
        nonce = raw[:12]
        ciphertext = raw[12:]
        plaintext = self._aesgcm.decrypt(nonce, ciphertext, None)
        return plaintext.decode("utf-8")
