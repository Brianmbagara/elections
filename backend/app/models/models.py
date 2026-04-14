import uuid
from datetime import datetime
from sqlalchemy import (
    String, Boolean, DateTime, Enum, ForeignKey,
    Text, Integer, UniqueConstraint, Index
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.postgresql import UUID, JSONB
import enum

from app.db.session import Base


# ── Enums ─────────────────────────────────────────────────────────────────

class UserRole(str, enum.Enum):
    VOTER = "VOTER"
    REGISTRATION_OFFICER = "REGISTRATION_OFFICER"
    CANDIDATE_REGISTRATION_OFFICER = "CANDIDATE_REGISTRATION_OFFICER"
    PRESIDING_OFFICER = "PRESIDING_OFFICER"
    DEPUTY_PRESIDING_OFFICER = "DEPUTY_PRESIDING_OFFICER"
    POLL_CLERK = "POLL_CLERK"
    ICT_OFFICER = "ICT_OFFICER"
    RETURNING_OFFICER = "RETURNING_OFFICER"
    COUNTY_ELECTION_MANAGER = "COUNTY_ELECTION_MANAGER"
    REGIONAL_COORDINATOR = "REGIONAL_COORDINATOR"
    COMMISSIONER = "COMMISSIONER"
    CHAIRPERSON = "CHAIRPERSON"
    OBSERVER = "OBSERVER"


class VoterStatus(str, enum.Enum):
    PENDING = "PENDING"
    VERIFIED = "VERIFIED"
    REJECTED = "REJECTED"
    SUSPENDED = "SUSPENDED"


class SystemPhase(str, enum.Enum):
    SETUP = "SETUP"
    REGISTRATION = "REGISTRATION"
    AUTHENTICATION = "AUTHENTICATION"
    VOTING = "VOTING"
    COUNTING = "COUNTING"
    RESULTS = "RESULTS"
    AUDIT = "AUDIT"


class AuditAction(str, enum.Enum):
    VOTER_REGISTERED = "VOTER_REGISTERED"
    VOTER_UPDATED = "VOTER_UPDATED"
    VOTER_REJECTED = "VOTER_REJECTED"
    TOKEN_ISSUED = "TOKEN_ISSUED"
    LOGIN_SUCCESS = "LOGIN_SUCCESS"
    LOGIN_FAILED = "LOGIN_FAILED"
    UNAUTHORIZED_ACCESS = "UNAUTHORIZED_ACCESS"
    PHASE_CHANGED = "PHASE_CHANGED"
    CANDIDATE_REGISTERED = "CANDIDATE_REGISTERED"
    CANDIDATE_APPROVED = "CANDIDATE_APPROVED"
    CANDIDATE_REJECTED = "CANDIDATE_REJECTED"
    CANDIDATE_UPDATED = "CANDIDATE_UPDATED"


class ElectionPosition(str, enum.Enum):
    """Maps to region hierarchy level."""
    PRESIDENT = "PRESIDENT"          # NATIONAL
    GOVERNOR = "GOVERNOR"            # COUNTY
    SENATOR = "SENATOR"              # COUNTY
    WOMEN_REP = "WOMEN_REP"          # COUNTY
    MP = "MP"                        # CONSTITUENCY
    MCA = "MCA"                      # WARD


class CandidateStatus(str, enum.Enum):
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"
    WITHDRAWN = "WITHDRAWN"


# ── Region hierarchy ──────────────────────────────────────────────────────

class Region(Base):
    __tablename__ = "regions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    region_type: Mapped[str] = mapped_column(
        Enum("NATIONAL", "COUNTY", "CONSTITUENCY", "WARD", name="region_type"),
        nullable=False
    )
    parent_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("regions.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    parent: Mapped["Region | None"] = relationship("Region", remote_side="Region.id", backref="children")
    polling_stations: Mapped[list["PollingStation"]] = relationship("PollingStation", back_populates="region")
    voters: Mapped[list["Voter"]] = relationship("Voter", back_populates="region")

    __table_args__ = (Index("ix_regions_code", "code"),)


class PollingStation(Base):
    __tablename__ = "polling_stations"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    region_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("regions.id"), nullable=False)
    capacity: Mapped[int] = mapped_column(Integer, nullable=False, default=500)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    supports_offline: Mapped[bool] = mapped_column(Boolean, default=False)
    coordinates: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    region: Mapped[Region] = relationship("Region", back_populates="polling_stations")
    voters: Mapped[list["Voter"]] = relationship("Voter", back_populates="polling_station")

    __table_args__ = (Index("ix_polling_stations_region_id", "region_id"),)


# ── Officials & system users ──────────────────────────────────────────────

class SystemUser(Base):
    __tablename__ = "system_users"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    username: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[UserRole] = mapped_column(Enum(UserRole), nullable=False)
    assigned_region_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("regions.id"), nullable=True)
    assigned_station_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("polling_stations.id"), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    last_login: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    # MFA fields (required for high-privilege roles)
    mfa_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    mfa_secret: Mapped[str | None] = mapped_column(String(255), nullable=True)
    mfa_backup_codes: Mapped[list | None] = mapped_column(JSONB, nullable=True)
    failed_login_attempts: Mapped[int] = mapped_column(Integer, default=0)
    locked_until: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    __table_args__ = (
        Index("ix_system_users_role", "role"),
        Index("ix_system_users_username", "username"),
    )


# ── Voters ────────────────────────────────────────────────────────────────

class Voter(Base):
    __tablename__ = "voters"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    # Hashed national ID — never store plaintext
    national_id_hash: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)

    # Encrypted PII — AES-256
    encrypted_full_name: Mapped[str] = mapped_column(Text, nullable=False)
    encrypted_date_of_birth: Mapped[str] = mapped_column(Text, nullable=False)
    encrypted_phone: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Fingerprint hash (not raw biometric)
    fingerprint_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)

    region_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("regions.id"), nullable=False)
    polling_station_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("polling_stations.id"), nullable=False)

    status: Mapped[VoterStatus] = mapped_column(Enum(VoterStatus), default=VoterStatus.PENDING)

    # Blockchain token reference (token stored on Fabric ledger, only ID here)
    blockchain_token_id: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True)
    token_issued_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    registered_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("system_users.id"), nullable=True)
    registered_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    region: Mapped[Region] = relationship("Region", back_populates="voters")
    polling_station: Mapped[PollingStation] = relationship("PollingStation", back_populates="voters")

    __table_args__ = (
        Index("ix_voters_national_id_hash", "national_id_hash"),
        Index("ix_voters_polling_station_id", "polling_station_id"),
        Index("ix_voters_status", "status"),
        Index("ix_voters_blockchain_token_id", "blockchain_token_id"),
    )


# ── Audit log ─────────────────────────────────────────────────────────────

class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    action: Mapped[AuditAction] = mapped_column(Enum(AuditAction), nullable=False)
    performed_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("system_users.id"), nullable=True)
    target_voter_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("voters.id"), nullable=True)
    ip_address: Mapped[str | None] = mapped_column(String(50), nullable=True)
    meta_data: Mapped[dict | None] = mapped_column("metadata", JSONB, nullable=True)
    timestamp: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, index=True)

    __table_args__ = (
        Index("ix_audit_logs_action", "action"),
        Index("ix_audit_logs_performed_by", "performed_by"),
    )


# ── Phase state (single row config table) ─────────────────────────────────

class PhaseState(Base):
    __tablename__ = "phase_state"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    current_phase: Mapped[SystemPhase] = mapped_column(Enum(SystemPhase), default=SystemPhase.REGISTRATION)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    updated_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("system_users.id"), nullable=True)


# ── Political parties ──────────────────────────────────────────────────────

class Party(Base):
    __tablename__ = "parties"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    abbreviation: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    candidates: Mapped[list["Candidate"]] = relationship("Candidate", back_populates="party")

    __table_args__ = (Index("ix_parties_abbreviation", "abbreviation"),)


# ── Candidates ─────────────────────────────────────────────────────────────

class ElectionPosition(str, enum.Enum):
    PRESIDENT = "PRESIDENT"
    GOVERNOR = "GOVERNOR"
    SENATOR = "SENATOR"
    WOMEN_REP = "WOMEN_REP"
    MP = "MP"
    MCA = "MCA"


class CandidateStatus(str, enum.Enum):
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"
    WITHDRAWN = "WITHDRAWN"


class Candidate(Base):
    __tablename__ = "candidates"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    encrypted_full_name: Mapped[str] = mapped_column(Text, nullable=False)
    encrypted_date_of_birth: Mapped[str] = mapped_column(Text, nullable=False)
    encrypted_national_id: Mapped[str] = mapped_column(Text, nullable=False)
    national_id_hash: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)

    display_name: Mapped[str] = mapped_column(String(255), nullable=False)
    photo_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    photo_key: Mapped[str | None] = mapped_column(String(500), nullable=True)

    position: Mapped[ElectionPosition] = mapped_column(Enum(ElectionPosition, name="election_position"), nullable=False)
    region_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("regions.id"), nullable=False)
    party_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("parties.id"), nullable=True)
    is_independent: Mapped[bool] = mapped_column(Boolean, default=False)

    status: Mapped[CandidateStatus] = mapped_column(Enum(CandidateStatus, name="candidate_status"), default=CandidateStatus.PENDING, nullable=False)
    rejection_reason: Mapped[str | None] = mapped_column(Text, nullable=True)

    meets_age_requirement: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    meets_citizenship_requirement: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    meets_education_requirement: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    has_no_criminal_conviction: Mapped[bool | None] = mapped_column(Boolean, nullable=True)

    registered_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("system_users.id"), nullable=True)
    approved_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("system_users.id"), nullable=True)
    registered_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    region: Mapped["Region"] = relationship("Region")
    party: Mapped["Party | None"] = relationship("Party", back_populates="candidates")

    __table_args__ = (
        Index("ix_candidates_position", "position"),
        Index("ix_candidates_region_id", "region_id"),
        Index("ix_candidates_status", "status"),
        Index("ix_candidates_national_id_hash", "national_id_hash"),
        UniqueConstraint("national_id_hash", "position", name="uq_candidate_position"),
    )


# ── Phase 3: Voting sessions ───────────────────────────────────────────────

class SessionStatus(str, enum.Enum):
    ACTIVE    = "ACTIVE"
    COMPLETED = "COMPLETED"
    EXPIRED   = "EXPIRED"
    REVOKED   = "REVOKED"


class VotingSession(Base):
    """
    Anonymous voting session. Decouples voter identity from vote.
    Created after fingerprint verification; expires after TTL or vote cast.
    """
    __tablename__ = "voting_sessions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    # Hashed reference — never store voter_id directly
    voter_token_hash: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)

    polling_station_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("polling_stations.id"), nullable=False
    )
    region_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("regions.id"), nullable=False
    )

    status: Mapped[SessionStatus] = mapped_column(
        Enum(SessionStatus, name="session_status"), default=SessionStatus.ACTIVE, nullable=False
    )

    # Session TTL management
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    refreshed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    # Booth assignment (randomised for load distribution)
    booth_number: Mapped[int | None] = mapped_column(Integer, nullable=True)

    __table_args__ = (
        Index("ix_voting_sessions_voter_token_hash", "voter_token_hash"),
        Index("ix_voting_sessions_status", "status"),
        Index("ix_voting_sessions_station", "polling_station_id"),
    )


# ── Phase 4: Votes ─────────────────────────────────────────────────────────

class VoteRecord(Base):
    """
    Immutable vote record. Stores only the blockchain transaction reference.
    The actual vote content lives on Hyperledger Fabric — never here.
    """
    __tablename__ = "vote_records"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    # Session reference (anonymous — no voter identity)
    session_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("voting_sessions.id"), nullable=False, unique=True
    )

    polling_station_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("polling_stations.id"), nullable=False
    )
    region_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("regions.id"), nullable=False
    )

    # Blockchain references (one per elected position)
    blockchain_tx_ids: Mapped[dict] = mapped_column(
        JSONB, nullable=False,
        comment="Map of position -> fabric transaction ID"
    )

    cast_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)

    __table_args__ = (
        Index("ix_vote_records_session_id", "session_id"),
        Index("ix_vote_records_station", "polling_station_id"),
        Index("ix_vote_records_cast_at", "cast_at"),
    )


# ── Phase 5: Monitoring & anomaly events ──────────────────────────────────

class AnomalyType(str, enum.Enum):
    DOUBLE_VOTE_ATTEMPT    = "DOUBLE_VOTE_ATTEMPT"
    RAPID_VOTE_PATTERN     = "RAPID_VOTE_PATTERN"
    STATION_OFFLINE        = "STATION_OFFLINE"
    BLOCKCHAIN_LAG         = "BLOCKCHAIN_LAG"
    UNUSUAL_REJECTION_RATE = "UNUSUAL_REJECTION_RATE"
    SESSION_FLOOD          = "SESSION_FLOOD"


class AnomalyEvent(Base):
    __tablename__ = "anomaly_events"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    anomaly_type: Mapped[AnomalyType] = mapped_column(Enum(AnomalyType, name="anomaly_type"), nullable=False)
    polling_station_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("polling_stations.id"), nullable=True
    )
    region_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("regions.id"), nullable=True
    )
    severity: Mapped[str] = mapped_column(String(20), default="WARNING", nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    meta_data: Mapped[dict | None] = mapped_column("metadata", JSONB, nullable=True)
    resolved: Mapped[bool] = mapped_column(Boolean, default=False)
    detected_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    __table_args__ = (
        Index("ix_anomaly_events_type", "anomaly_type"),
        Index("ix_anomaly_events_station", "polling_station_id"),
        Index("ix_anomaly_events_resolved", "resolved"),
        Index("ix_anomaly_events_detected_at", "detected_at"),
    )


# ── Phase 6: Aggregated tallies ────────────────────────────────────────────

class TallyStatus(str, enum.Enum):
    DRAFT     = "DRAFT"
    SUBMITTED = "SUBMITTED"
    VERIFIED  = "VERIFIED"
    REJECTED  = "REJECTED"


class TallyRecord(Base):
    """
    Aggregated vote tally at a specific geographic level.
    One record per (region, position, tally_level).
    Content is populated during the COUNTING phase from blockchain decryption.
    """
    __tablename__ = "tally_records"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    region_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("regions.id"), nullable=False
    )
    position: Mapped[ElectionPosition] = mapped_column(Enum(ElectionPosition), nullable=False)
    tally_level: Mapped[str] = mapped_column(
        String(20), nullable=False,
        comment="STATION | WARD | CONSTITUENCY | COUNTY | NATIONAL"
    )

    # Counts per candidate — stored as {candidate_id: vote_count}
    candidate_tallies: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)

    # Totals
    total_votes_cast: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    total_valid_votes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    total_rejected_votes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    total_registered_voters: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    status: Mapped[TallyStatus] = mapped_column(
        Enum(TallyStatus, name="tally_status"), default=TallyStatus.DRAFT, nullable=False
    )
    submitted_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("system_users.id"), nullable=True
    )
    verified_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("system_users.id"), nullable=True
    )
    form_reference: Mapped[str | None] = mapped_column(
        String(100), nullable=True,
        comment="Equivalent to Form 34A/34B reference number"
    )
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    __table_args__ = (
        Index("ix_tally_records_region_position", "region_id", "position"),
        Index("ix_tally_records_level", "tally_level"),
        Index("ix_tally_records_status", "status"),
    )
