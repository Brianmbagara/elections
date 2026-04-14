import pytest
import uuid
from httpx import AsyncClient

from app.models.models import (
    SystemUser, UserRole, Region, PollingStation, Party,
    Voter, VoterStatus, Candidate, CandidateStatus, ElectionPosition,
)
from app.core.security import hash_password


@pytest.fixture
async def voting_seed(db):
    """Full environment: ward region hierarchy, verified voter, approved candidate, poll clerk."""
    national = Region(id=uuid.uuid4(), name="Kenya", code="V-NATIONAL", region_type="NATIONAL")
    county   = Region(id=uuid.uuid4(), name="Test County", code="V-COUNTY", region_type="COUNTY")
    const    = Region(id=uuid.uuid4(), name="Test Const", code="V-CONST", region_type="CONSTITUENCY")
    ward     = Region(id=uuid.uuid4(), name="Test Ward", code="V-WARD", region_type="WARD")
    db.add_all([national, county, const, ward])
    await db.flush()

    # Set parent hierarchy
    county.parent_id = national.id
    const.parent_id  = county.id
    ward.parent_id   = const.id
    await db.flush()

    station = PollingStation(
        id=uuid.uuid4(), name="Test Station", code="V-STA-001",
        region_id=ward.id, capacity=500
    )
    db.add(station)
    await db.flush()

    # Verified voter with a blockchain token
    voter = Voter(
        id=uuid.uuid4(),
        national_id_hash="v_hash_" + uuid.uuid4().hex[:8],
        encrypted_full_name="enc_name",
        encrypted_date_of_birth="enc_dob",
        region_id=ward.id,
        polling_station_id=station.id,
        status=VoterStatus.VERIFIED,
        blockchain_token_id="TOKEN-VTEST001",
    )
    db.add(voter)

    # Approved MCA candidate in the ward
    cand_mca = Candidate(
        id=uuid.uuid4(),
        encrypted_full_name="enc",
        encrypted_date_of_birth="enc",
        encrypted_national_id="enc",
        national_id_hash="c_hash_mca_" + uuid.uuid4().hex[:8],
        display_name="Ward Candidate A",
        position=ElectionPosition.MCA,
        region_id=ward.id,
        is_independent=True,
        status=CandidateStatus.APPROVED,
    )
    # Approved PRESIDENT candidate in national
    cand_pres = Candidate(
        id=uuid.uuid4(),
        encrypted_full_name="enc",
        encrypted_date_of_birth="enc",
        encrypted_national_id="enc",
        national_id_hash="c_hash_pres_" + uuid.uuid4().hex[:8],
        display_name="Presidential Candidate A",
        position=ElectionPosition.PRESIDENT,
        region_id=national.id,
        is_independent=True,
        status=CandidateStatus.APPROVED,
    )
    db.add_all([cand_mca, cand_pres])

    # Poll clerk user
    clerk = SystemUser(
        id=uuid.uuid4(),
        username="clerk_v1",
        email="clerkv1@test.com",
        hashed_password=hash_password("password123"),
        role=UserRole.POLL_CLERK,
        is_active=True,
        assigned_station_id=station.id,
    )
    db.add(clerk)
    await db.commit()

    return {
        "national": national, "county": county, "const": const, "ward": ward,
        "station": station, "voter": voter,
        "cand_mca": cand_mca, "cand_pres": cand_pres,
        "clerk": clerk,
    }


@pytest.fixture
async def clerk_token(client, voting_seed):
    res = await client.post("/api/v1/auth/login",
                            json={"username": "clerk_v1", "password": "password123"})
    return res.json()["access_token"]


# ── Session tests ─────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_create_session_valid_token(client: AsyncClient, voting_seed, clerk_token):
    """Valid UNUSED token creates an ACTIVE session."""
    res = await client.post(
        "/api/v1/voting/sessions",
        json={"blockchain_token_id": "TOKEN-VTEST001"},
        headers={"Authorization": f"Bearer {clerk_token}"},
    )
    assert res.status_code == 201
    data = res.json()
    assert data["status"] == "ACTIVE"
    assert data["booth_number"] is not None
    assert "session_id" not in data  # voter identity never in response


@pytest.mark.asyncio
async def test_create_session_unknown_token(client: AsyncClient, voting_seed, clerk_token):
    """Token not belonging to any voter returns 403."""
    res = await client.post(
        "/api/v1/voting/sessions",
        json={"blockchain_token_id": "TOKEN-NONEXISTENT"},
        headers={"Authorization": f"Bearer {clerk_token}"},
    )
    # Blockchain stub returns UNUSED but voter lookup fails
    assert res.status_code in (403, 404)


@pytest.mark.asyncio
async def test_create_session_requires_poll_clerk(client: AsyncClient, voting_seed):
    """Unauthenticated request cannot create a session."""
    res = await client.post(
        "/api/v1/voting/sessions",
        json={"blockchain_token_id": "TOKEN-VTEST001"},
    )
    assert res.status_code == 403


# ── Ballot tests ──────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_get_ballot_for_active_session(client: AsyncClient, voting_seed, clerk_token, db):
    """Ballot returns all positions with candidates from the region hierarchy."""
    # Create session first
    session_res = await client.post(
        "/api/v1/voting/sessions",
        json={"blockchain_token_id": "TOKEN-VTEST001"},
        headers={"Authorization": f"Bearer {clerk_token}"},
    )
    assert session_res.status_code == 201
    session_id = session_res.json()["id"]

    ballot_res = await client.get(f"/api/v1/voting/ballot/{session_id}")
    assert ballot_res.status_code == 200
    data = ballot_res.json()
    assert "ballot" in data
    ballot = data["ballot"]

    # MCA candidates should include our ward candidate
    assert "MCA" in ballot
    mca_ids = [c["id"] for c in ballot["MCA"]]
    assert str(voting_seed["cand_mca"].id) in mca_ids

    # PRESIDENT candidates should include our national candidate
    assert "PRESIDENT" in ballot
    pres_ids = [c["id"] for c in ballot["PRESIDENT"]]
    assert str(voting_seed["cand_pres"].id) in pres_ids


@pytest.mark.asyncio
async def test_ballot_invalid_session(client: AsyncClient, voting_seed):
    """Non-existent session ID returns 404."""
    res = await client.get(f"/api/v1/voting/ballot/{uuid.uuid4()}")
    assert res.status_code == 404


# ── Vote casting tests ────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_cast_vote_success(client: AsyncClient, voting_seed, clerk_token):
    """Full voting flow: create session → fetch ballot → cast vote → receipt."""
    # Step 1: Create session
    session_res = await client.post(
        "/api/v1/voting/sessions",
        json={"blockchain_token_id": "TOKEN-VTEST001"},
        headers={"Authorization": f"Bearer {clerk_token}"},
    )
    assert session_res.status_code == 201
    session_id = session_res.json()["id"]

    # Step 2: Cast vote (MCA + PRESIDENT)
    vote_res = await client.post(
        "/api/v1/voting/cast",
        json={
            "session_id": session_id,
            "selections": {
                "MCA": str(voting_seed["cand_mca"].id),
                "PRESIDENT": str(voting_seed["cand_pres"].id),
            },
        },
    )
    assert vote_res.status_code == 201
    receipt = vote_res.json()
    assert "vote_record_id" in receipt
    assert "MCA" in receipt["positions_voted"]
    assert "PRESIDENT" in receipt["positions_voted"]
    assert len(receipt["blockchain_tx_ids"]) == 2

    # Verify each TX ID is present
    for position, tx_id in receipt["blockchain_tx_ids"].items():
        assert tx_id.startswith("TX-")


@pytest.mark.asyncio
async def test_double_vote_prevention(client: AsyncClient, voting_seed, clerk_token):
    """Second call to /cast with same session returns 409."""
    session_res = await client.post(
        "/api/v1/voting/sessions",
        json={"blockchain_token_id": "TOKEN-VTEST001"},
        headers={"Authorization": f"Bearer {clerk_token}"},
    )
    session_id = session_res.json()["id"]

    selections = {
        "session_id": session_id,
        "selections": {"MCA": str(voting_seed["cand_mca"].id)},
    }

    r1 = await client.post("/api/v1/voting/cast", json=selections)
    assert r1.status_code == 201

    r2 = await client.post("/api/v1/voting/cast", json=selections)
    assert r2.status_code == 409  # Double vote blocked


@pytest.mark.asyncio
async def test_cast_vote_invalid_candidate(client: AsyncClient, voting_seed, clerk_token):
    """Selecting a non-existent candidate returns 400."""
    session_res = await client.post(
        "/api/v1/voting/sessions",
        json={"blockchain_token_id": "TOKEN-VTEST001"},
        headers={"Authorization": f"Bearer {clerk_token}"},
    )
    session_id = session_res.json()["id"]

    res = await client.post(
        "/api/v1/voting/cast",
        json={
            "session_id": session_id,
            "selections": {"MCA": str(uuid.uuid4())},  # non-existent
        },
    )
    assert res.status_code == 400


@pytest.mark.asyncio
async def test_station_vote_count(client: AsyncClient, voting_seed, clerk_token, db):
    """Station vote count reflects completed votes."""
    # Cast a vote first
    session_res = await client.post(
        "/api/v1/voting/sessions",
        json={"blockchain_token_id": "TOKEN-VTEST001"},
        headers={"Authorization": f"Bearer {clerk_token}"},
    )
    session_id = session_res.json()["id"]
    await client.post(
        "/api/v1/voting/cast",
        json={
            "session_id": session_id,
            "selections": {"MCA": str(voting_seed["cand_mca"].id)},
        },
    )

    station_id = str(voting_seed["station"].id)
    count_res = await client.get(
        f"/api/v1/voting/counts/station/{station_id}",
        headers={"Authorization": f"Bearer {clerk_token}"},
    )
    assert count_res.status_code == 200
    assert count_res.json()["total_votes_cast"] >= 1
