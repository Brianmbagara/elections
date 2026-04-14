from pydantic import BaseModel, Field, field_validator
from uuid import UUID
from datetime import datetime
from typing import Optional
import re

from app.models.models import CandidateStatus, ElectionPosition


# ── Party schemas ─────────────────────────────────────────────────────────

class PartyCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=255)
    abbreviation: str = Field(..., min_length=1, max_length=20)


class PartyResponse(BaseModel):
    id: UUID
    name: str
    abbreviation: str
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


# ── Candidate schemas ─────────────────────────────────────────────────────

class CandidateRegisterRequest(BaseModel):
    """
    All PII fields are encrypted before storage.
    display_name is the publicly visible name shown on ballots.
    """
    full_name: str = Field(..., min_length=2, max_length=255)
    national_id: str = Field(..., min_length=6, max_length=20)
    date_of_birth: str = Field(..., description="YYYY-MM-DD")
    display_name: str = Field(..., min_length=2, max_length=255)
    position: ElectionPosition
    region_id: UUID
    party_id: Optional[UUID] = None
    is_independent: bool = False

    @field_validator("date_of_birth")
    @classmethod
    def validate_dob(cls, v: str) -> str:
        if not re.match(r"^\d{4}-\d{2}-\d{2}$", v):
            raise ValueError("date_of_birth must be YYYY-MM-DD")
        return v

    @field_validator("national_id")
    @classmethod
    def validate_national_id(cls, v: str) -> str:
        return v.strip().upper()


class CandidateResponse(BaseModel):
    """
    Safe public response — no PII.
    photo_url and display_name are the only identity fields exposed.
    """
    id: UUID
    display_name: str
    photo_url: Optional[str]
    position: ElectionPosition
    region_id: UUID
    party_id: Optional[UUID]
    is_independent: bool
    status: CandidateStatus
    rejection_reason: Optional[str]
    meets_age_requirement: Optional[bool]
    meets_citizenship_requirement: Optional[bool]
    meets_education_requirement: Optional[bool]
    has_no_criminal_conviction: Optional[bool]
    registered_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class CandidateStatusUpdate(BaseModel):
    status: CandidateStatus
    reason: Optional[str] = None
    eligibility_overrides: Optional[dict] = None


class BallotCandidateResponse(BaseModel):
    """
    Minimal projection used in ballot display — ballot engine only needs these fields.
    """
    id: UUID
    display_name: str
    photo_url: Optional[str]
    position: ElectionPosition
    party_id: Optional[UUID]
    is_independent: bool

    model_config = {"from_attributes": True}
