"""
JWT token blacklist using Redis.
On logout, the token JTI is stored in Redis with TTL = token expiry.
Every authenticated request checks the blacklist.
"""
import uuid
from datetime import datetime, timedelta

import redis.asyncio as aioredis
from jose import jwt, JWTError

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger(__name__)

BLACKLIST_PREFIX = "jwt_blacklist:"


class TokenBlacklistService:
    def __init__(self, redis_client: aioredis.Redis):
        self.redis = redis_client

    async def revoke_token(self, token: str) -> bool:
        """Add token JTI to blacklist. Called on logout."""
        try:
            payload = jwt.decode(
                token,
                settings.JWT_SECRET_KEY,
                algorithms=[settings.JWT_ALGORITHM],
            )
            jti = payload.get("jti")
            exp = payload.get("exp")
            if not jti or not exp:
                return False

            ttl = exp - int(datetime.utcnow().timestamp())
            if ttl > 0:
                await self.redis.setex(f"{BLACKLIST_PREFIX}{jti}", ttl, "1")
                logger.info("Token revoked", jti=jti[:8])
            return True
        except JWTError:
            return False

    async def is_revoked(self, token: str) -> bool:
        """Check if token has been revoked. Called on every authenticated request."""
        try:
            payload = jwt.decode(
                token,
                settings.JWT_SECRET_KEY,
                algorithms=[settings.JWT_ALGORITHM],
            )
            jti = payload.get("jti")
            if not jti:
                return False
            exists = await self.redis.exists(f"{BLACKLIST_PREFIX}{jti}")
            return bool(exists)
        except JWTError:
            return True  # Invalid token = treat as revoked


def add_jti_to_token(data: dict) -> dict:
    """Add a unique JTI (JWT ID) to token payload for revocation tracking."""
    return {**data, "jti": uuid.uuid4().hex}
