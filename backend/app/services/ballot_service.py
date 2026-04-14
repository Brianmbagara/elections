import uuid
from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.models.models import Candidate, CandidateStatus, Party, Region, ElectionPosition
from app.services.eligibility import POSITION_REGION_MAP
from app.core.logging import get_logger

logger = get_logger(__name__)

# Hierarchy: each region level inherits positions from its parents
# A voter in a WARD can vote for PRESIDENT (national), GOVERNOR (county),
# SENATOR (county), WOMEN_REP (county), MP (constituency), and MCA (ward)
WARD_POSITIONS = [
    ElectionPosition.PRESIDENT,
    ElectionPosition.GOVERNOR,
    ElectionPosition.SENATOR,
    ElectionPosition.WOMEN_REP,
    ElectionPosition.MP,
    ElectionPosition.MCA,
]


class BallotService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def _get_ancestor_region(
        self, region_id: uuid.UUID, target_type: str
    ) -> Optional[uuid.UUID]:
        """Walk the region hierarchy to find the ancestor of target_type."""
        region = await self.db.get(Region, region_id)
        if not region:
            return None
        if region.region_type == target_type:
            return region.id
        if region.parent_id is None:
            return None
        return await self._get_ancestor_region(region.parent_id, target_type)

    async def build_ballot(self, voter_region_id: uuid.UUID) -> dict:
        """
        Build the full ballot for a voter based on their ward region.
        Returns a dict of position -> list of BallotCandidate.

        Walks up the hierarchy to find the correct region for each position:
          - PRESIDENT  → NATIONAL ancestor
          - GOVERNOR   → COUNTY ancestor
          - SENATOR    → COUNTY ancestor
          - WOMEN_REP  → COUNTY ancestor
          - MP         → CONSTITUENCY ancestor
          - MCA        → WARD (the voter's own region)
        """
        ballot: dict[str, list[dict]] = {}

        for position in WARD_POSITIONS:
            required_type = POSITION_REGION_MAP[position]
            region_id = await self._get_ancestor_region(voter_region_id, required_type)

            if region_id is None:
                ballot[position.value] = []
                logger.warning(
                    "No ancestor region found for position",
                    position=position.value,
                    required_type=required_type,
                    voter_region_id=str(voter_region_id),
                )
                continue

            candidates = await self.db.scalars(
                select(Candidate).where(
                    Candidate.region_id == region_id,
                    Candidate.position == position,
                    Candidate.status == CandidateStatus.APPROVED,
                ).order_by(Candidate.display_name)
            )
            ballot[position.value] = [
                {
                    "id": str(c.id),
                    "display_name": c.display_name,
                    "photo_url": c.photo_url,
                    "position": c.position.value,
                    "party_id": str(c.party_id) if c.party_id else None,
                    "is_independent": c.is_independent,
                    "region_id": str(c.region_id),
                }
                for c in candidates.all()
            ]

        # Enrich with party names in one query
        all_party_ids = {
            c["party_id"]
            for cands in ballot.values()
            for c in cands
            if c["party_id"]
        }
        if all_party_ids:
            parties = await self.db.scalars(
                select(Party).where(
                    Party.id.in_([uuid.UUID(pid) for pid in all_party_ids])
                )
            )
            party_map = {str(p.id): p.abbreviation for p in parties.all()}
            for cands in ballot.values():
                for c in cands:
                    c["party_abbreviation"] = party_map.get(c["party_id"])

        return ballot
