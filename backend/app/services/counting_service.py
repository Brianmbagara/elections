import uuid
import json
from datetime import datetime
from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from app.models.models import (
    TallyRecord, TallyStatus, VoteRecord, Region, Voter, Candidate,
    ElectionPosition, AuditLog, AuditAction,
)
from app.services.encryption import EncryptionService
from app.services.blockchain import BlockchainService
from app.core.logging import get_logger

logger = get_logger(__name__)

TALLY_LEVEL_MAP = {
    "WARD":          "STATION",
    "CONSTITUENCY":  "CONSTITUENCY",
    "COUNTY":        "COUNTY",
    "NATIONAL":      "NATIONAL",
}


class CountingService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.encryption = EncryptionService()
        self.blockchain = BlockchainService()

    async def count_station_votes(
        self,
        station_id: uuid.UUID,
        position: ElectionPosition,
        counted_by_id: uuid.UUID,
    ) -> TallyRecord:
        """
        Phase 6 — Station-level tally for one position.
        1. Retrieve all VoteRecords for this station
        2. For each record, query Fabric for the encrypted payload
        3. Decrypt and extract the candidate selection
        4. Aggregate into TallyRecord
        """
        # Get all vote records for this station
        vote_records = await self.db.scalars(
            select(VoteRecord).where(VoteRecord.polling_station_id == station_id)
        )
        vote_records_list = list(vote_records.all())

        candidate_tallies: dict[str, int] = {}
        total_cast = 0
        rejected = 0

        for record in vote_records_list:
            tx_id = record.blockchain_tx_ids.get(position.value)
            if not tx_id:
                continue  # This voter did not vote for this position

            total_cast += 1
            try:
                # Query vote from Fabric ledger
                vote_data = await self.blockchain.query_vote(tx_id)
                encrypted_payload = vote_data.get("encryptedPayload")
                if not encrypted_payload:
                    rejected += 1
                    continue

                # Decrypt vote payload
                decrypted = json.loads(self.encryption.decrypt(encrypted_payload))
                candidate_id = decrypted.get("candidate_id")

                if not candidate_id:
                    rejected += 1
                    continue

                candidate_tallies[candidate_id] = candidate_tallies.get(candidate_id, 0) + 1

            except Exception as e:
                logger.error("Failed to decrypt vote", tx_id=tx_id, error=str(e))
                rejected += 1

        # Get registered voter count for this station's ward
        station = await self.db.scalar(
            select(__import__("app.models.models", fromlist=["PollingStation"]).PollingStation)
            .where(__import__("app.models.models", fromlist=["PollingStation"]).PollingStation.id == station_id)
        )

        registered_count = await self.db.scalar(
            select(func.count(Voter.id)).where(
                Voter.polling_station_id == station_id
            )
        ) or 0

        tally = TallyRecord(
            region_id=station.region_id if station else uuid.uuid4(),
            position=position,
            tally_level="STATION",
            candidate_tallies=candidate_tallies,
            total_votes_cast=total_cast,
            total_valid_votes=total_cast - rejected,
            total_rejected_votes=rejected,
            total_registered_voters=registered_count,
            status=TallyStatus.DRAFT,
            submitted_by=counted_by_id,
            form_reference=f"FORM34A-{str(station_id)[:8].upper()}-{position.value}",
        )
        self.db.add(tally)

        self.db.add(AuditLog(
            action=AuditAction.TALLY_SUBMITTED,
            performed_by=counted_by_id,
            meta_data={
                "station_id": str(station_id),
                "position": position.value,
                "total_votes": total_cast,
                "valid_votes": total_cast - rejected,
                "candidate_count": len(candidate_tallies),
            },
        ))
        await self.db.commit()
        await self.db.refresh(tally)
        logger.info("Station tally completed",
                    station_id=str(station_id), position=position.value,
                    total=total_cast, valid=total_cast - rejected)
        return tally

    async def aggregate_region(
        self,
        region_id: uuid.UUID,
        position: ElectionPosition,
        aggregated_by_id: uuid.UUID,
    ) -> TallyRecord:
        """
        Aggregate child-level tallies into a parent region tally.
        Ward tallies → Constituency → County → National.
        """
        region = await self.db.get(Region, region_id)
        if not region:
            from fastapi import HTTPException
            raise HTTPException(status_code=404, detail="Region not found")

        # Find all child tally records for this region's children
        child_regions = await self.db.scalars(
            select(Region).where(Region.parent_id == region_id)
        )
        child_region_ids = [r.id for r in child_regions.all()]

        if not child_region_ids:
            from fastapi import HTTPException
            raise HTTPException(status_code=400,
                                detail="No child regions found to aggregate")

        child_tallies = await self.db.scalars(
            select(TallyRecord).where(
                TallyRecord.region_id.in_(child_region_ids),
                TallyRecord.position == position,
                TallyRecord.status.in_([TallyStatus.SUBMITTED, TallyStatus.VERIFIED]),
            )
        )
        child_tally_list = list(child_tallies.all())

        # Sum all child tallies
        merged: dict[str, int] = {}
        total_cast = 0
        total_valid = 0
        total_rejected = 0
        total_registered = 0

        for child in child_tally_list:
            for cid, count in child.candidate_tallies.items():
                merged[cid] = merged.get(cid, 0) + count
            total_cast      += child.total_votes_cast
            total_valid     += child.total_valid_votes
            total_rejected  += child.total_rejected_votes
            total_registered += child.total_registered_voters

        tally_level = TALLY_LEVEL_MAP.get(region.region_type, "CONSTITUENCY")
        tally = TallyRecord(
            region_id=region_id,
            position=position,
            tally_level=tally_level,
            candidate_tallies=merged,
            total_votes_cast=total_cast,
            total_valid_votes=total_valid,
            total_rejected_votes=total_rejected,
            total_registered_voters=total_registered,
            status=TallyStatus.DRAFT,
            submitted_by=aggregated_by_id,
            form_reference=f"FORM34B-{str(region_id)[:8].upper()}-{position.value}",
        )
        self.db.add(tally)

        self.db.add(AuditLog(
            action=AuditAction.TALLY_SUBMITTED,
            performed_by=aggregated_by_id,
            meta_data={
                "region_id": str(region_id),
                "region_type": region.region_type,
                "position": position.value,
                "aggregated_from": len(child_tally_list),
                "total_votes": total_cast,
            },
        ))
        await self.db.commit()
        await self.db.refresh(tally)
        return tally

    async def verify_tally(
        self,
        tally_id: uuid.UUID,
        verified_by_id: uuid.UUID,
        ip_address: str,
    ) -> TallyRecord:
        """Returning Officer / CEM / Regional Coordinator verifies a tally."""
        tally = await self.db.get(TallyRecord, tally_id)
        if not tally:
            from fastapi import HTTPException
            raise HTTPException(status_code=404, detail="Tally not found")

        tally.status = TallyStatus.VERIFIED
        tally.verified_by = verified_by_id

        self.db.add(AuditLog(
            action=AuditAction.TALLY_VERIFIED,
            performed_by=verified_by_id,
            ip_address=ip_address,
            meta_data={
                "tally_id": str(tally_id),
                "position": tally.position.value,
                "region_id": str(tally.region_id),
            },
        ))
        await self.db.commit()
        await self.db.refresh(tally)
        return tally

    async def get_results_summary(
        self,
        position: ElectionPosition,
        tally_level: str = "NATIONAL",
    ) -> dict:
        """
        Phase 7 — Build results transmission summary for a position.
        Enriches candidate IDs with display names for the results dashboard.
        """
        tallies = await self.db.scalars(
            select(TallyRecord).where(
                TallyRecord.position == position,
                TallyRecord.tally_level == tally_level,
                TallyRecord.status == TallyStatus.VERIFIED,
            )
        )
        tally_list = list(tallies.all())
        if not tally_list:
            return {"position": position.value, "candidates": [], "status": "NO_VERIFIED_TALLIES"}

        # Merge all verified tallies at this level
        merged: dict[str, int] = {}
        total_votes = 0
        for t in tally_list:
            for cid, count in t.candidate_tallies.items():
                merged[cid] = merged.get(cid, 0) + count
            total_votes += t.total_valid_votes

        # Enrich with candidate display names
        if merged:
            candidates = await self.db.scalars(
                select(Candidate).where(
                    Candidate.id.in_([uuid.UUID(cid) for cid in merged.keys()])
                )
            )
            cand_map = {str(c.id): c for c in candidates.all()}
        else:
            cand_map = {}

        results = []
        for cid, votes in sorted(merged.items(), key=lambda x: x[1], reverse=True):
            cand = cand_map.get(cid)
            pct = round((votes / total_votes * 100), 2) if total_votes > 0 else 0
            results.append({
                "candidate_id": cid,
                "display_name": cand.display_name if cand else "Unknown",
                "photo_url": cand.photo_url if cand else None,
                "votes": votes,
                "percentage": pct,
            })

        winner = results[0] if results else None
        return {
            "position": position.value,
            "tally_level": tally_level,
            "total_valid_votes": total_votes,
            "candidates": results,
            "provisional_winner": winner,
            "status": "VERIFIED",
            "generated_at": datetime.utcnow().isoformat(),
        }
