from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

from app.core.config import settings

PHASE_GATE: dict[str, list[str]] = {
    "/api/v1/voters/register":           ["REGISTRATION"],
    "/api/v1/voters/verify":             ["REGISTRATION"],
    "/api/v1/candidates":                ["REGISTRATION"],
    "/api/v1/voting/sessions":           ["VOTING"],
    "/api/v1/voting/cast":               ["VOTING"],
    "/api/v1/voting/ballot":             ["VOTING"],
    "/api/v1/election/count":            ["COUNTING"],
    "/api/v1/election/results":          ["RESULTS", "AUDIT"],
    "/api/v1/election/results/declare":  ["RESULTS"],
    "/api/v1/audit":                     ["AUDIT", "RESULTS"],
}

PHASE_FREE = [
    "/health",
    "/api/v1/auth",
    "/api/v1/regions",
    "/api/v1/candidates/ballot",
    "/api/v1/candidates/parties",
    "/api/v1/voting/sessions/expire-stale",
    "/api/v1/voting/sessions/station",
    "/api/v1/voting/counts",
    "/api/v1/election/monitor",
    "/api/v1/election/count/tallies",
    "/metrics",
    "/api/v1/docs",
    "/api/v1/openapi.json",
]


class PhaseGateMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        path = request.url.path
        current_phase = settings.CURRENT_PHASE

        if any(path.startswith(p) for p in PHASE_FREE):
            return await call_next(request)

        for gated_path, allowed_phases in PHASE_GATE.items():
            if path.startswith(gated_path):
                if current_phase not in allowed_phases:
                    return JSONResponse(
                        status_code=403,
                        content={
                            "error": "phase_gate_blocked",
                            "message": f"Operation not allowed in phase: {current_phase}",
                            "current_phase": current_phase,
                            "allowed_phases": allowed_phases,
                        },
                    )
                break

        return await call_next(request)
