from fastapi import APIRouter

from app.api.v1.endpoints import auth, voters, regions, admin, audit, candidates, voting, results

api_router = APIRouter()

api_router.include_router(auth.router,        prefix="/auth",        tags=["Authentication"])
api_router.include_router(voters.router,      prefix="/voters",      tags=["Voter Registration"])
api_router.include_router(regions.router,     prefix="/regions",     tags=["Regions & Stations"])
api_router.include_router(admin.router,       prefix="/admin",       tags=["IEBC Admin"])
api_router.include_router(audit.router,       prefix="/audit",       tags=["Audit Logs"])
api_router.include_router(candidates.router,  prefix="/candidates",  tags=["Candidate Registration"])
api_router.include_router(voting.router,      prefix="/voting",      tags=["Voting"])
api_router.include_router(results.router,     prefix="/election",    tags=["Results & Counting"])
