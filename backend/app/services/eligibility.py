"""
Enforces the constitutional mapping between election positions and region hierarchy.

  PRESIDENT  → NATIONAL region
  GOVERNOR   → COUNTY region
  SENATOR    → COUNTY region
  WOMEN_REP  → COUNTY region
  MP         → CONSTITUENCY region
  MCA        → WARD region
"""

from app.models.models import ElectionPosition

# Position → required region_type
POSITION_REGION_MAP: dict[ElectionPosition, str] = {
    ElectionPosition.PRESIDENT:  "NATIONAL",
    ElectionPosition.GOVERNOR:   "COUNTY",
    ElectionPosition.SENATOR:    "COUNTY",
    ElectionPosition.WOMEN_REP:  "COUNTY",
    ElectionPosition.MP:         "CONSTITUENCY",
    ElectionPosition.MCA:        "WARD",
}

# Minimum age requirement per position (years)
POSITION_MIN_AGE: dict[ElectionPosition, int] = {
    ElectionPosition.PRESIDENT:  35,
    ElectionPosition.GOVERNOR:   35,
    ElectionPosition.SENATOR:    35,
    ElectionPosition.WOMEN_REP:  35,
    ElectionPosition.MP:         18,
    ElectionPosition.MCA:        18,
}


def required_region_type(position: ElectionPosition) -> str:
    """Return the region_type a candidate's region must be for this position."""
    return POSITION_REGION_MAP[position]


def check_age_eligibility(position: ElectionPosition, age_years: int) -> bool:
    return age_years >= POSITION_MIN_AGE[position]


def position_label(position: ElectionPosition) -> str:
    labels = {
        ElectionPosition.PRESIDENT:  "President",
        ElectionPosition.GOVERNOR:   "Governor",
        ElectionPosition.SENATOR:    "Senator",
        ElectionPosition.WOMEN_REP:  "Women Representative",
        ElectionPosition.MP:         "Member of Parliament",
        ElectionPosition.MCA:        "Member of County Assembly",
    }
    return labels[position]
