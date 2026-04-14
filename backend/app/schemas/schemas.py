from pydantic import BaseModel, Field, field_validator
from uuid import UUID
from datetime import datetime
from typing import Optional
import re

from app.models.models import VoterStatus, UserRole


# ── Region schemas ────────────────────────────────────────────────────────

class RegionBase(BaseModel):
    name: str = Field(..., min_length=2, max_length=255)
    code: str = Field(..., min_length=2, max_length=50)
    region_type: str
    parent_id: Optional[UUID] = None


class RegionCreate(RegionBase):
    pass


class RegionResponse(RegionBase):
    id: UUID
    created_at: datetime

    model_config = {"from_attributes": True}


# ── Polling station schemas ───────────────────────────────────────────────

class PollingStationCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=255)
    code: str = Field(..., min_length=2, max_length=50)
    region_id: UUID
    capacity: int = Field(default=500, ge=10, le=5000)
    supports_offline: bool = False
    coordinates: Optional[dict] = None


class PollingStationResponse(PollingStationCreate):
    id: UUID
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


# ── Voter schemas ─────────────────────────────────────────────────────────

class VoterRegisterRequest(BaseModel):
    """Raw registration input — PII is encrypted before storage."""
    national_id: str = Field(..., min_length=6, max_length=20)
    full_name: str = Field(..., min_length=2, max_length=255)
    date_of_birth: str = Field(..., description="YYYY-MM-DD format")
    phone: Optional[str] = Field(None, max_length=20)
    region_id: UUID
    polling_station_id: UUID
    fingerprint_data: Optional[str] = Field(None, description="Base64 fingerprint template")

    @field_validator("date_of_birth")
    @classmethod
    def validate_dob(cls, v: str) -> str:
        if not re.match(r"^\d{4}-\d{2}-\d{2}$", v):
            raise ValueError("date_of_birth must be YYYY-MM-DD")
        return v

    @field_validator("national_id")
    @classmethod
    def validate_national_id(cls, v: str) -> str:
        v = v.strip().upper()
        if not re.match(r"^[A-Z0-9]+$", v):
            raise ValueError("national_id must be alphanumeric")
        return v


class VoterResponse(BaseModel):
    """Response — never exposes PII, only safe metadata."""
    id: UUID
    status: VoterStatus
    polling_station_id: UUID
    region_id: UUID
    blockchain_token_id: Optional[str]
    token_issued_at: Optional[datetime]
    registered_at: datetime

    model_config = {"from_attributes": True}


class VoterStatusUpdate(BaseModel):
    status: VoterStatus
    reason: Optional[str] = None


# ── Auth schemas ──────────────────────────────────────────────────────────

class LoginRequest(BaseModel):
    username: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    role: UserRole
    expires_in: int


class RefreshRequest(BaseModel):
    refresh_token: str


# ── Audit schemas ─────────────────────────────────────────────────────────

class AuditLogResponse(BaseModel):
    id: UUID
    action: str
    performed_by: Optional[UUID]
    target_voter_id: Optional[UUID]
    ip_address: Optional[str]
    metadata: Optional[dict]
    timestamp: datetime

    model_config = {"from_attributes": True}


# ── Stats schema (for admin dashboards) ──────────────────────────────────

class RegistrationStats(BaseModel):
    total_registered: int
    pending: int
    verified: int
    rejected: int
    tokens_issued: int
    by_region: list[dict]
