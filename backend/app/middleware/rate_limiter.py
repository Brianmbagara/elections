"""
Redis-backed sliding window rate limiter.
Different limits per endpoint sensitivity:
  - Login:         5 req/min per IP  (brute-force protection)
  - Registration:  30 req/min per user
  - Vote cast:     1 req per session (enforced in service too)
  - General API:   120 req/min per IP
"""
import time
import json
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

import redis.asyncio as aioredis
from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger(__name__)

# (path_prefix, requests_allowed, window_seconds, key_by)
RATE_RULES = [
    ("/api/v1/auth/login",        5,   60,  "ip"),
    ("/api/v1/auth/refresh",      10,  60,  "ip"),
    ("/api/v1/voting/cast",       3,   60,  "ip"),   # extra guard — service enforces single vote
    ("/api/v1/voting/sessions",   20,  60,  "ip"),
    ("/api/v1/voters/register",   30,  60,  "user"),
    ("/api/v1/candidates",        20,  60,  "user"),
    ("/api/v1/election/",         60,  60,  "user"),
    ("/api/v1/",                  120, 60,  "ip"),
]

BYPASS_PATHS = {"/health", "/metrics"}


class RateLimitMiddleware(BaseHTTPMiddleware):
    def __init__(self, app):
        super().__init__(app)
        self._redis: aioredis.Redis | None = None

    async def _get_redis(self) -> aioredis.Redis:
        if self._redis is None:
            self._redis = aioredis.from_url(
                settings.REDIS_URL,
                encoding="utf-8",
                decode_responses=True,
            )
        return self._redis

    async def dispatch(self, request: Request, call_next):
        path = request.url.path

        if path in BYPASS_PATHS:
            return await call_next(request)

        # Find matching rule
        rule = None
        for prefix, limit, window, key_by in RATE_RULES:
            if path.startswith(prefix):
                rule = (limit, window, key_by)
                break

        if rule is None:
            return await call_next(request)

        limit, window, key_by = rule
        ip = request.client.host if request.client else "unknown"

        # Build rate limit key
        if key_by == "ip":
            identifier = ip
        else:
            # Try to extract user from Authorization header
            auth = request.headers.get("Authorization", "")
            identifier = auth[7:27] if auth.startswith("Bearer ") else ip

        redis_key = f"rl:{path.replace('/', ':')}:{identifier}"

        try:
            redis = await self._get_redis()
            now = int(time.time())
            window_start = now - window

            pipe = redis.pipeline()
            pipe.zremrangebyscore(redis_key, 0, window_start)
            pipe.zadd(redis_key, {str(now): now})
            pipe.zcard(redis_key)
            pipe.expire(redis_key, window + 1)
            results = await pipe.execute()
            count = results[2]

            remaining = max(0, limit - count)
            reset_at = now + window

            if count > limit:
                logger.warning(
                    "Rate limit exceeded",
                    path=path,
                    identifier=identifier[:16],
                    count=count,
                    limit=limit,
                )
                return JSONResponse(
                    status_code=429,
                    content={
                        "error": "rate_limit_exceeded",
                        "message": "Too many requests. Please slow down.",
                        "retry_after": window,
                    },
                    headers={
                        "X-RateLimit-Limit": str(limit),
                        "X-RateLimit-Remaining": "0",
                        "X-RateLimit-Reset": str(reset_at),
                        "Retry-After": str(window),
                    },
                )

            response = await call_next(request)
            response.headers["X-RateLimit-Limit"] = str(limit)
            response.headers["X-RateLimit-Remaining"] = str(remaining)
            response.headers["X-RateLimit-Reset"] = str(reset_at)
            return response

        except Exception as e:
            # Redis failure — fail open (don't block legitimate traffic)
            logger.error("Rate limiter Redis error", error=str(e))
            return await call_next(request)
