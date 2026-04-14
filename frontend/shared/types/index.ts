// ── Enums ─────────────────────────────────────────────────────────────────

export type UserRole =
  | "VOTER"
  | "REGISTRATION_OFFICER"
  | "CANDIDATE_REGISTRATION_OFFICER"
  | "PRESIDING_OFFICER"
  | "DEPUTY_PRESIDING_OFFICER"
  | "POLL_CLERK"
  | "ICT_OFFICER"
  | "RETURNING_OFFICER"
  | "COUNTY_ELECTION_MANAGER"
  | "REGIONAL_COORDINATOR"
  | "COMMISSIONER"
  | "CHAIRPERSON"
  | "OBSERVER";

export type VoterStatus = "PENDING" | "VERIFIED" | "REJECTED" | "SUSPENDED";

export type SystemPhase =
  | "SETUP"
  | "REGISTRATION"
  | "AUTHENTICATION"
  | "VOTING"
  | "COUNTING"
  | "RESULTS"
  | "AUDIT";

export type AuditAction =
  | "VOTER_REGISTERED"
  | "VOTER_UPDATED"
  | "VOTER_REJECTED"
  | "TOKEN_ISSUED"
  | "LOGIN_SUCCESS"
  | "LOGIN_FAILED"
  | "UNAUTHORIZED_ACCESS"
  | "PHASE_CHANGED";

export type RegionType = "NATIONAL" | "COUNTY" | "CONSTITUENCY" | "WARD";

// ── Auth ──────────────────────────────────────────────────────────────────

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  role: UserRole;
  assigned_region_id: string | null;
  assigned_station_id: string | null;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  role: UserRole;
  expires_in: number;
}

// ── Region & station ──────────────────────────────────────────────────────

export interface Region {
  id: string;
  name: string;
  code: string;
  region_type: RegionType;
  parent_id: string | null;
  created_at: string;
}

export interface PollingStation {
  id: string;
  name: string;
  code: string;
  region_id: string;
  capacity: number;
  is_active: boolean;
  supports_offline: boolean;
  coordinates: { lat: number; lng: number } | null;
  created_at: string;
}

// ── Voter ─────────────────────────────────────────────────────────────────

export interface VoterResponse {
  id: string;
  status: VoterStatus;
  polling_station_id: string;
  region_id: string;
  blockchain_token_id: string | null;
  token_issued_at: string | null;
  registered_at: string;
}

export interface VoterRegisterRequest {
  national_id: string;
  full_name: string;
  date_of_birth: string;
  phone?: string;
  region_id: string;
  polling_station_id: string;
  fingerprint_data?: string;
}

// ── Audit ─────────────────────────────────────────────────────────────────

export interface AuditLogEntry {
  id: string;
  action: AuditAction;
  performed_by: string | null;
  target_voter_id: string | null;
  ip_address: string | null;
  metadata: Record<string, unknown> | null;
  timestamp: string;
}

// ── Stats ─────────────────────────────────────────────────────────────────

export interface RegistrationStats {
  total_registered: number;
  pending: number;
  verified: number;
  rejected: number;
  tokens_issued: number;
  by_region: Array<{ region_name: string; count: number }>;
}

// ── API error ─────────────────────────────────────────────────────────────

export interface ApiError {
  detail: string;
  status: number;
}

// ── Phase 2 — Candidate types ─────────────────────────────────────────────

export type ElectionPosition =
  | "PRESIDENT"
  | "GOVERNOR"
  | "SENATOR"
  | "WOMEN_REP"
  | "MP"
  | "MCA";

export type CandidateStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "WITHDRAWN";

export interface Party {
  id: string;
  name: string;
  abbreviation: string;
  is_active: boolean;
  created_at: string;
}

export interface CandidateResponse {
  id: string;
  display_name: string;
  photo_url: string | null;
  position: ElectionPosition;
  region_id: string;
  party_id: string | null;
  is_independent: boolean;
  status: CandidateStatus;
  rejection_reason: string | null;
  meets_age_requirement: boolean | null;
  meets_citizenship_requirement: boolean | null;
  meets_education_requirement: boolean | null;
  has_no_criminal_conviction: boolean | null;
  registered_at: string;
  updated_at: string;
}

export interface BallotCandidateResponse {
  id: string;
  display_name: string;
  photo_url: string | null;
  position: ElectionPosition;
  party_id: string | null;
  is_independent: boolean;
}

// ── Phase 2 — Candidates ──────────────────────────────────────────────────

export type ElectionPosition =
  | "PRESIDENT"
  | "GOVERNOR"
  | "SENATOR"
  | "WOMEN_REP"
  | "MP"
  | "MCA";

export type CandidateStatus = "PENDING" | "APPROVED" | "REJECTED" | "WITHDRAWN";

export interface Party {
  id: string;
  name: string;
  abbreviation: string;
  is_active: boolean;
  created_at: string;
}

export interface CandidateResponse {
  id: string;
  display_name: string;
  photo_url: string | null;
  position: ElectionPosition;
  region_id: string;
  party_id: string | null;
  is_independent: boolean;
  status: CandidateStatus;
  rejection_reason: string | null;
  meets_age_requirement: boolean | null;
  meets_citizenship_requirement: boolean | null;
  meets_education_requirement: boolean | null;
  has_no_criminal_conviction: boolean | null;
  registered_at: string;
  updated_at: string;
}

export interface BallotCandidate {
  id: string;
  display_name: string;
  photo_url: string | null;
  position: ElectionPosition;
  party_id: string | null;
  is_independent: boolean;
}

export const POSITION_LABELS: Record<ElectionPosition, string> = {
  PRESIDENT: "President",
  GOVERNOR:  "Governor",
  SENATOR:   "Senator",
  WOMEN_REP: "Women Representative",
  MP:        "Member of Parliament",
  MCA:       "Member of County Assembly",
};

export const POSITION_REGION_TYPE: Record<ElectionPosition, string> = {
  PRESIDENT: "NATIONAL",
  GOVERNOR:  "COUNTY",
  SENATOR:   "COUNTY",
  WOMEN_REP: "COUNTY",
  MP:        "CONSTITUENCY",
  MCA:       "WARD",
};

export const STATUS_COLORS: Record<CandidateStatus, string> = {
  PENDING:   "bg-amber-100 text-amber-800",
  APPROVED:  "bg-green-100 text-green-800",
  REJECTED:  "bg-red-100 text-red-800",
  WITHDRAWN: "bg-gray-100 text-gray-600",
};
