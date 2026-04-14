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
