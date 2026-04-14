from datetime import datetime, timedelta
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
import uuid

from app.db.session import get_db
from app.models.models import SystemUser, AuditLog, AuditAction, UserRole
from app.schemas.schemas import LoginRequest, TokenResponse, RefreshRequest
from app.core.security import (
    verify_password, create_access_token, create_refresh_token,
    decode_token, get_current_user,
)
from app.core.config import settings
from app.services.token_blacklist import TokenBlacklistService, add_jti_to_token
from app.services.mfa_service import MFAService
from pydantic import BaseModel
import redis.asyncio as aioredis

router = APIRouter()

MAX_FAILED = 5
LOCKOUT_MINS = 15
MFA_ROLES = {
    UserRole.CHAIRPERSON, UserRole.COMMISSIONER,
    UserRole.REGIONAL_COORDINATOR, UserRole.RETURNING_OFFICER,
    UserRole.COUNTY_ELECTION_MANAGER,
}


class MFALoginRequest(BaseModel):
    username: str
    password: str
    mfa_code: str | None = None


class MFASetupResponse(BaseModel):
    qr_code_base64: str
    secret: str
    backup_codes: list[str]


class MFAConfirmRequest(BaseModel):
    code: str


async def _redis():
    return aioredis.from_url(settings.REDIS_URL, encoding="utf-8", decode_responses=True)


@router.post("/login", response_model=TokenResponse)
async def login(request: Request, body: MFALoginRequest, db: AsyncSession = Depends(get_db)):
    user = await db.scalar(select(SystemUser).where(SystemUser.username == body.username))

    # Lockout check
    if user and user.locked_until and user.locked_until > datetime.utcnow():
        mins = int((user.locked_until - datetime.utcnow()).total_seconds() // 60)
        raise HTTPException(429, f"Account locked. Try again in {mins} minute(s).")

    # Credential check
    if not user or not verify_password(body.password, user.hashed_password):
        if user:
            user.failed_login_attempts = (user.failed_login_attempts or 0) + 1
            if user.failed_login_attempts >= MAX_FAILED:
                user.locked_until = datetime.utcnow() + timedelta(minutes=LOCKOUT_MINS)
            db.add(AuditLog(action=AuditAction.LOGIN_FAILED,
                ip_address=request.client.host if request.client else None,
                meta_data={"username": body.username, "attempts": user.failed_login_attempts}))
            await db.commit()
        raise HTTPException(401, "Invalid credentials")

    if not user.is_active:
        raise HTTPException(403, "Account is inactive")

    # MFA check
    if user.role in MFA_ROLES and user.mfa_enabled:
        if not body.mfa_code:
            raise HTTPException(403, "MFA code required for your role")
        if not MFAService.verify_totp(user.mfa_secret or "", body.mfa_code):
            db.add(AuditLog(action=AuditAction.LOGIN_FAILED, performed_by=user.id,
                ip_address=request.client.host if request.client else None,
                meta_data={"reason": "invalid_mfa"}))
            await db.commit()
            raise HTTPException(401, "Invalid MFA code")

    # Success
    user.failed_login_attempts = 0
    user.locked_until = None
    user.last_login = datetime.utcnow()
    token_data = add_jti_to_token({"sub": str(user.id), "role": user.role.value})
    db.add(AuditLog(action=AuditAction.LOGIN_SUCCESS, performed_by=user.id,
        ip_address=request.client.host if request.client else None,
        meta_data={"role": user.role.value, "mfa_used": bool(user.mfa_enabled)}))
    await db.commit()

    return TokenResponse(
        access_token=create_access_token(token_data),
        refresh_token=create_refresh_token(token_data),
        role=user.role,
        expires_in=settings.JWT_ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


@router.post("/logout")
async def logout(request: Request, current_user: SystemUser = Depends(get_current_user)):
    auth = request.headers.get("Authorization", "")
    token = auth[7:] if auth.startswith("Bearer ") else ""
    if token:
        r = await _redis()
        await TokenBlacklistService(r).revoke_token(token)
        await r.aclose()
    return {"message": "Logged out successfully"}


@router.post("/refresh", response_model=TokenResponse)
async def refresh_token(body: RefreshRequest, db: AsyncSession = Depends(get_db)):
    payload = decode_token(body.refresh_token)
    if payload.get("type") != "refresh":
        raise HTTPException(400, "Invalid refresh token")
    user = await db.get(SystemUser, uuid.UUID(payload["sub"]))
    if not user or not user.is_active:
        raise HTTPException(401, "User not found or inactive")
    token_data = add_jti_to_token({"sub": str(user.id), "role": user.role.value})
    return TokenResponse(
        access_token=create_access_token(token_data),
        refresh_token=create_refresh_token(token_data),
        role=user.role,
        expires_in=settings.JWT_ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


@router.get("/me")
async def get_me(current_user: SystemUser = Depends(get_current_user)):
    return {
        "id": str(current_user.id),
        "username": current_user.username,
        "email": current_user.email,
        "role": current_user.role.value,
        "mfa_enabled": current_user.mfa_enabled,
        "mfa_required": current_user.role in MFA_ROLES,
        "assigned_region_id":  str(current_user.assigned_region_id)  if current_user.assigned_region_id  else None,
        "assigned_station_id": str(current_user.assigned_station_id) if current_user.assigned_station_id else None,
    }


@router.post("/mfa/setup", response_model=MFASetupResponse)
async def setup_mfa(db: AsyncSession = Depends(get_db),
                    current_user: SystemUser = Depends(get_current_user)):
    secret = MFAService.generate_secret()
    qr_b64 = MFAService.generate_qr_base64(secret, current_user.username)
    backup_codes = MFAService.generate_backup_codes()
    current_user.mfa_secret = secret
    current_user.mfa_backup_codes = backup_codes
    await db.commit()
    return MFASetupResponse(qr_code_base64=qr_b64, secret=secret, backup_codes=backup_codes)


@router.post("/mfa/confirm")
async def confirm_mfa(body: MFAConfirmRequest, db: AsyncSession = Depends(get_db),
                      current_user: SystemUser = Depends(get_current_user)):
    if not current_user.mfa_secret:
        raise HTTPException(400, "Call /mfa/setup first")
    if not MFAService.verify_totp(current_user.mfa_secret, body.code):
        raise HTTPException(400, "Invalid code. Check your authenticator app.")
    current_user.mfa_enabled = True
    await db.commit()
    return {"message": "MFA enabled", "backup_codes_count": len(current_user.mfa_backup_codes or [])}


@router.delete("/mfa/disable")
async def disable_mfa(db: AsyncSession = Depends(get_db),
                      current_user: SystemUser = Depends(get_current_user)):
    if current_user.role in MFA_ROLES:
        raise HTTPException(403, "MFA cannot be self-disabled for your role")
    current_user.mfa_enabled = False
    current_user.mfa_secret = None
    current_user.mfa_backup_codes = None
    await db.commit()
    return {"message": "MFA disabled"}
