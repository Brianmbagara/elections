import pytest
import uuid
from httpx import AsyncClient, ASGITransport

from app.main import app
from app.models.models import (
    SystemUser, UserRole, Region, PollingStation, Party,
    ElectionPosition, CandidateStatus,
)
from app.core.security import hash_password


# Re-use the test db from test_phase1.py via session-scoped fixtures
# This file adds candidate-specific tests on top of the same DB


@pytest.fixture
async def phase2_seed(db):
    """Seed national + ward regions, parties, and a candidate officer."""
    national = Region(
        id=uuid.uuid4(), name="Kenya", code="KE-NATIONAL", region_type="NATIONAL"
    )
    county = Region(
        id=uuid.uuid4(), name="Nairobi County", code="KE-NBI", region_type="COUNTY"
    )
    constituency = Region(
        id=uuid.uuid4(), name="Westlands", code="KE-NBI-WEST", region_type="CONSTITUENCY"
    )
    ward = Region(
        id=uuid.uuid4(), name="Parklands Ward", code="KE-NBI-WEST-PK", region_type="WARD"
    )
    db.add_all([national, county, constituency, ward])
    await db.flush()

    party = Party(
        id=uuid.uuid4(), name="Test Alliance Party", abbreviation="TAP"
    )
    db.add(party)

    cand_officer = SystemUser(
        id=uuid.uuid4(),
        username="cand_officer1",
        email="cand1@test.com",
        hashed_password=hash_password("password123"),
        role=UserRole.CANDIDATE_REGISTRATION_OFFICER,
        is_active=True,
    )
    commissioner = SystemUser(
        id=uuid.uuid4(),
        username="comm1",
        email="comm1@test.com",
        hashed_password=hash_password("password123"),
        role=UserRole.COMMISSIONER,
        is_active=True,
    )
    db.add_all([cand_officer, commissioner])
    await db.commit()

    return {
        "national": national,
        "county": county,
        "constituency": constituency,
        "ward": ward,
        "party": party,
        "cand_officer": cand_officer,
        "commissioner": commissioner,
    }


@pytest.fixture
async def cand_officer_token(client, phase2_seed):
    res = await client.post(
        "/api/v1/auth/login",
        json={"username": "cand_officer1", "password": "password123"},
    )
    return res.json()["access_token"]


@pytest.fixture
async def comm_token(client, phase2_seed):
    res = await client.post(
        "/api/v1/auth/login",
        json={"username": "comm1", "password": "password123"},
    )
    return res.json()["access_token"]


# ── Party tests ───────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_list_parties(client, phase2_seed):
    """Party listing is public — no auth required."""
    res = await client.get("/api/v1/candidates/parties")
    assert res.status_code == 200
    assert isinstance(res.json(), list)


@pytest.mark.asyncio
async def test_create_party(client, comm_token):
    res = await client.post(
        "/api/v1/candidates/parties",
        json={"name": "New Democratic Party", "abbreviation": "NDP"},
        headers={"Authorization": f"Bearer {comm_token}"},
    )
    assert res.status_code == 201
    assert res.json()["abbreviation"] == "NDP"


@pytest.mark.asyncio
async def test_create_party_duplicate(client, comm_token, phase2_seed):
    res = await client.post(
        "/api/v1/candidates/parties",
        json={"name": "Duplicate", "abbreviation": "TAP"},
        headers={"Authorization": f"Bearer {comm_token}"},
    )
    assert res.status_code == 409


# ── Candidate registration tests ──────────────────────────────────────────

@pytest.mark.asyncio
async def test_register_president_in_national_region(client, phase2_seed, cand_officer_token):
    """PRESIDENT must be in a NATIONAL region."""
    res = await client.post(
        "/api/v1/candidates",
        data={
            "full_name": "Jane Presidential",
            "national_id": "PRES001",
            "date_of_birth": "1975-03-15",
            "display_name": "Jane Presidential",
            "position": "PRESIDENT",
            "region_id": str(phase2_seed["national"].id),
            "is_independent": "false",
        },
        headers={"Authorization": f"Bearer {cand_officer_token}"},
    )
    assert res.status_code == 201
    data = res.json()
    assert data["position"] == "PRESIDENT"
    assert data["status"] == "PENDING"
    assert "full_name" not in data      # PII not exposed
    assert "national_id" not in data    # PII not exposed
    assert data["display_name"] == "Jane Presidential"


@pytest.mark.asyncio
async def test_register_president_wrong_region_type(client, phase2_seed, cand_officer_token):
    """PRESIDENT in a WARD region must be rejected with 422."""
    res = await client.post(
        "/api/v1/candidates",
        data={
            "full_name": "Wrong Region Candidate",
            "national_id": "WRONG001",
            "date_of_birth": "1975-03-15",
            "display_name": "Wrong Candidate",
            "position": "PRESIDENT",
            "region_id": str(phase2_seed["ward"].id),  # WARD, not NATIONAL
            "is_independent": "false",
        },
        headers={"Authorization": f"Bearer {cand_officer_token}"},
    )
    assert res.status_code == 422


@pytest.mark.asyncio
async def test_register_mca_in_ward_region(client, phase2_seed, cand_officer_token):
    """MCA in WARD region — valid."""
    res = await client.post(
        "/api/v1/candidates",
        data={
            "full_name": "Wanjiku MCA Candidate",
            "national_id": "MCA001",
            "date_of_birth": "1990-07-22",
            "display_name": "Wanjiku MCA",
            "position": "MCA",
            "region_id": str(phase2_seed["ward"].id),
            "party_id": str(phase2_seed["party"].id),
            "is_independent": "false",
        },
        headers={"Authorization": f"Bearer {cand_officer_token}"},
    )
    assert res.status_code == 201
    assert res.json()["position"] == "MCA"


@pytest.mark.asyncio
async def test_register_mp_in_constituency(client, phase2_seed, cand_officer_token):
    """MP in CONSTITUENCY region — valid."""
    res = await client.post(
        "/api/v1/candidates",
        data={
            "full_name": "John MP Candidate",
            "national_id": "MP001",
            "date_of_birth": "1985-11-10",
            "display_name": "John MP",
            "position": "MP",
            "region_id": str(phase2_seed["constituency"].id),
            "is_independent": "true",
        },
        headers={"Authorization": f"Bearer {cand_officer_token}"},
    )
    assert res.status_code == 201
    assert res.json()["is_independent"] is True


@pytest.mark.asyncio
async def test_duplicate_candidate_same_position(client, phase2_seed, cand_officer_token):
    """Same national ID cannot register twice for same position."""
    payload = {
        "full_name": "Duplicate Candidate",
        "national_id": "DUPE001",
        "date_of_birth": "1980-01-01",
        "display_name": "Dupe Cand",
        "position": "MCA",
        "region_id": str(phase2_seed["ward"].id),
        "is_independent": "true",
    }
    headers = {"Authorization": f"Bearer {cand_officer_token}"}
    r1 = await client.post("/api/v1/candidates", data=payload, headers=headers)
    assert r1.status_code == 201
    r2 = await client.post("/api/v1/candidates", data=payload, headers=headers)
    assert r2.status_code == 409


# ── Approval workflow tests ───────────────────────────────────────────────

@pytest.mark.asyncio
async def test_approve_candidate(client, phase2_seed, cand_officer_token, comm_token):
    """Commissioner can approve a pending candidate."""
    # Register
    reg = await client.post(
        "/api/v1/candidates",
        data={
            "full_name": "Approvable Candidate",
            "national_id": "APP001",
            "date_of_birth": "1982-05-05",
            "display_name": "Approvable",
            "position": "SENATOR",
            "region_id": str(phase2_seed["county"].id),
            "is_independent": "false",
        },
        headers={"Authorization": f"Bearer {cand_officer_token}"},
    )
    assert reg.status_code == 201
    cid = reg.json()["id"]

    # Approve
    approval = await client.patch(
        f"/api/v1/candidates/{cid}/approve",
        headers={"Authorization": f"Bearer {comm_token}"},
    )
    assert approval.status_code == 200
    assert approval.json()["status"] == "APPROVED"


@pytest.mark.asyncio
async def test_reject_candidate_requires_reason(client, phase2_seed, cand_officer_token, comm_token):
    """Rejection without reason must return 400."""
    reg = await client.post(
        "/api/v1/candidates",
        data={
            "full_name": "Rejectable Candidate",
            "national_id": "REJ001",
            "date_of_birth": "1980-01-01",
            "display_name": "Rejectable",
            "position": "GOVERNOR",
            "region_id": str(phase2_seed["county"].id),
            "is_independent": "true",
        },
        headers={"Authorization": f"Bearer {cand_officer_token}"},
    )
    cid = reg.json()["id"]
    res = await client.patch(
        f"/api/v1/candidates/{cid}/reject",
        json={"status": "REJECTED"},  # missing reason
        headers={"Authorization": f"Bearer {comm_token}"},
    )
    assert res.status_code == 400


# ── Ballot endpoint tests ─────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_ballot_returns_only_approved(client, phase2_seed, cand_officer_token, comm_token):
    """Ballot endpoint must only return APPROVED candidates."""
    region_id = phase2_seed["ward"].id

    # Register two MCA candidates
    for i, nid in enumerate(["BTEST001", "BTEST002"]):
        await client.post(
            "/api/v1/candidates",
            data={
                "full_name": f"Ballot Test {i}",
                "national_id": nid,
                "date_of_birth": "1988-06-15",
                "display_name": f"Ballot Candidate {i}",
                "position": "MCA",
                "region_id": str(region_id),
                "is_independent": "true",
            },
            headers={"Authorization": f"Bearer {cand_officer_token}"},
        )

    # Before approval — ballot should be empty
    res = await client.get(f"/api/v1/candidates/ballot?region_id={region_id}&position=MCA")
    assert res.status_code == 200
    assert len(res.json()) == 0

    # Approve first candidate only
    all_cands = await client.get(
        f"/api/v1/candidates?position=MCA&region_id={region_id}",
        headers={"Authorization": f"Bearer {comm_token}"},
    )
    first_id = all_cands.json()[0]["id"]
    await client.patch(
        f"/api/v1/candidates/{first_id}/approve",
        headers={"Authorization": f"Bearer {comm_token}"},
    )

    # Now ballot should return exactly 1
    res2 = await client.get(f"/api/v1/candidates/ballot?region_id={region_id}&position=MCA")
    assert len(res2.json()) == 1
    assert res2.json()[0]["id"] == first_id
