from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from contextlib import asynccontextmanager
from pathlib import Path

from app.core.config import settings
from app.core.logging import configure_logging
from app.db.session import engine
from app.api.v1.router import api_router
from app.middleware.phase_gate import PhaseGateMiddleware
from app.middleware.audit_logger import AuditLoggerMiddleware
from app.middleware.security_headers import SecurityHeadersMiddleware
from app.middleware.rate_limiter import RateLimitMiddleware
from prometheus_fastapi_instrumentator import Instrumentator


@asynccontextmanager
async def lifespan(app: FastAPI):
    configure_logging()
    yield
    await engine.dispose()


app = FastAPI(
    title="Election System API",
    description="Tamper-proof blockchain-enabled election management — IEBC",
    version="1.0.0",
    openapi_url=f"{settings.API_PREFIX}/openapi.json",
    docs_url=f"{settings.API_PREFIX}/docs" if settings.ENVIRONMENT == "development" else None,
    redoc_url=None,
    lifespan=lifespan,
)

# ── CORS ──────────────────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
    expose_headers=["X-RateLimit-Limit", "X-RateLimit-Remaining", "X-RateLimit-Reset"],
)

# ── Middleware stack (outermost = runs first on request, last on response) ─
app.add_middleware(SecurityHeadersMiddleware)   # Security headers on all responses
app.add_middleware(RateLimitMiddleware)         # Rate limiting
app.add_middleware(AuditLoggerMiddleware)       # Mutation logging
app.add_middleware(PhaseGateMiddleware)         # Phase-based access control

# ── Prometheus metrics ────────────────────────────────────────────────────
Instrumentator().instrument(app).expose(app)

# ── Static files (candidate photos) ──────────────────────────────────────
upload_dir = Path("uploads/candidates")
upload_dir.mkdir(parents=True, exist_ok=True)
app.mount("/uploads/candidates", StaticFiles(directory=str(upload_dir)), name="candidate-photos")

# ── API routes ────────────────────────────────────────────────────────────
app.include_router(api_router, prefix=settings.API_PREFIX)


@app.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "phase": settings.CURRENT_PHASE,
        "environment": settings.ENVIRONMENT,
    }
