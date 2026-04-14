import pytest
import uuid
from datetime import datetime, timedelta
from httpx import AsyncClient

from app.models.models import (
    SystemUser, UserRole, Region, PollingStation,
    Voter, VoterStatus, Candidate, CandidateStatus, ElectionPosition,
    VotingSession, SessionStatus, VoteRecord,
    AnomalyEvent, AnomalyType, TallyRecord, TallyStatus, Party,
)
from app.core.security import hash_password


@pytest.fixture
async def results_seed(db):
    """Seed a full election environment for counting/results tests."""
    national = Region(id=uuid.uuid4(), name="Kenya", code="R-NATIONAL", region_type="NATIONAL")
    county   = Region(id=uuid.uuid4(), name="Test County", code="R-COUNTY", region_type="COUNTY")
    const    = Region(id=uuid.uuid4(), name="Test Const",  code="R-CONST",  region_type="CONSTITUENCY")
    ward     = Region(id=uuid.uuid4(), name="Test Ward",   code="R-WARD",   region_type="WARD")
    db.add_all([national, county, const, ward])
    await db.flush()
    county.parent_id = national.id
    const.parent_id  = county.id
    ward.parent_id   = const.id
    await db.flush()

    station = PollingStation(
        id=uuid.uuid4(), name="Results Station", code="R-STA-001",
        region_id=ward.id, capacity=500
    )
    db.add(station)
    await db.flush()

    # ICT officer, Returning Officer, Chairperson
    ict = SystemUser(id=uuid.uuid4(), username="ict_r1", email="ict_r1@test.com",
                     hashed_password=hash_password("pass123"), role=UserRole.ICT_OFFICER,
                     is_active=True, assigned_station_id=station.id)
    ro  = SystemUser(id=uuid.uuid4(), username="ro_r1",  email="ro_r1@test.com",
                     hashed_password=hash_password("pass123"), role=UserRole.RETURNING_OFFICER,
                     is_active=True)
    chair = SystemUser(id=uuid.uuid4(), username="chair_r1", email="chair_r1@test.com",
                       hashed_password=hash_password("pass123"), role=UserRole.CHAIRPERSON,
                       is_active=True)
    observer = SystemUser(id=uuid.uuid4(), username="obs_r1", email="obs_r1@test.com",
                          hashed_password=hash_password("pass123"), role=UserRole.OBSERVER,
                          is_active=True)
    db.add_all([ict, ro, chair, observer])

    # Two approved MCA candidates
    cand_a = Candidate(
        id=uuid.uuid4(),
        encrypted_full_name="enc", encrypted_date_of_birth="enc", encrypted_national_id="enc",
        national_id_hash="rs_hash_a_" + uuid.uuid4().hex[:6],
        display_name="Candidate Alpha",
        position=ElectionPosition.MCA, region_id=ward.id,
        is_independent=True, status=CandidateStatus.APPROVED,
    )
    cand_b = Candidate(
        id=uuid.uuid4(),
        encrypted_full_name="enc", encrypted_date_of_birth="enc", encrypted_national_id="enc",
        national_id_hash="rs_hash_b_" + uuid.uuid4().hex[:6],
        display_name="Candidate Beta",
        position=ElectionPosition.MCA, region_id=ward.id,
        is_independent=True, status=CandidateStatus.APPROVED,
    )
    db.add_all([cand_a, cand_b])

    # A completed voting session and vote record for the station
    session = VotingSession(
        id=uuid.uuid4(),
        voter_token_hash="results_session_hash_" + uuid.uuid4().hex[:8],
        polling_station_id=station.id,
        region_id=ward.id,
        status=SessionStatus.COMPLETED,
        created_at=datetime.utcnow() - timedelta(hours=1),
        expires_at=datetime.utcnow() + timedelta(minutes=10),
        completed_at=datetime.utcnow() - timedelta(minutes=30),
        booth_number=1,
    )
    db.add(session)
    await db.flush()

    vote = VoteRecord(
        id=uuid.uuid4(),
        session_id=session.id,
        polling_station_id=station.id,
        region_id=ward.id,
        blockchain_tx_ids={"MCA": "TX-TESTMCA001"},
        cast_at=datetime.utcnow() - timedelta(minutes=30),
    )
    db.add(vote)
    await db.commit()

    return {
        "national": national, "county": county, "const": const, "ward": ward,
        "station": station, "ict": ict, "ro": ro, "chair": chair, "observer": observer,
        "cand_a": cand_a, "cand_b": cand_b, "session": session, "vote": vote,
    }


async def _login(client, username):
    r = await client.post("/api/v1/auth/login", json={"username": username, "password": "pass123"})
    return r.json()["access_token"]


# ── Phase 5: Monitoring tests ─────────────────────────────────────────────

@pytest.mark.asyncio
async def test_station_health_endpoint(client: AsyncClient, results_seed):
    token = await _login(client, "ict_r1")
    station_id = str(results_seed["station"].id)
    res = await client.get(
        f"/api/v1/election/monitor/station/{station_id}/health",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 200
    data = res.json()
    assert "health_status" in data
    assert data["health_status"] in ("HEALTHY", "WARNING", "CRITICAL")
    assert "votes_last_hour" in data
    assert "active_sessions" in data


@pytest.mark.asyncio
async def test_run_anomaly_check(client: AsyncClient, results_seed):
    token = await _login(client, "ict_r1")
    station_id = str(results_seed["station"].id)
    res = await client.post(
        f"/api/v1/election/monitor/station/{station_id}/check",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 200
    data = res.json()
    assert "anomalies_detected" in data
    assert isinstance(data["anomalies_detected"], int)


@pytest.mark.asyncio
async def test_list_anomalies(client: AsyncClient, results_seed, db):
    """Manually seed an anomaly and verify it appears in the list."""
    anomaly = AnomalyEvent(
        id=uuid.uuid4(),
        anomaly_type=AnomalyType.DOUBLE_VOTE_ATTEMPT,
        polling_station_id=results_seed["station"].id,
        severity="CRITICAL",
        description="Test double vote anomaly",
        detected_at=datetime.utcnow(),
    )
    db.add(anomaly)
    await db.commit()

    token = await _login(client, "ict_r1")
    res = await client.get(
        "/api/v1/election/monitor/anomalies",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 200
    events = res.json()
    assert any(e["anomaly_type"] == "DOUBLE_VOTE_ATTEMPT" for e in events)


@pytest.mark.asyncio
async def test_resolve_anomaly(client: AsyncClient, results_seed, db):
    """ICT officer can resolve an anomaly."""
    anomaly = AnomalyEvent(
        id=uuid.uuid4(),
        anomaly_type=AnomalyType.SESSION_FLOOD,
        polling_station_id=results_seed["station"].id,
        severity="HIGH",
        description="Test flood anomaly",
        detected_at=datetime.utcnow(),
    )
    db.add(anomaly)
    await db.commit()

    token = await _login(client, "ict_r1")
    res = await client.patch(
        f"/api/v1/election/monitor/anomalies/{anomaly.id}/resolve",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 200
    assert res.json()["resolved"] is True


@pytest.mark.asyncio
async def test_observer_cannot_resolve_anomaly(client: AsyncClient, results_seed, db):
    """Observer role cannot resolve anomalies — read only."""
    anomaly = AnomalyEvent(
        id=uuid.uuid4(),
        anomaly_type=AnomalyType.RAPID_VOTE_PATTERN,
        severity="WARNING",
        description="Observer cannot resolve",
        detected_at=datetime.utcnow(),
    )
    db.add(anomaly)
    await db.commit()

    token = await _login(client, "obs_r1")
    res = await client.patch(
        f"/api/v1/election/monitor/anomalies/{anomaly.id}/resolve",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 403


# ── Phase 6: Counting tests ───────────────────────────────────────────────

@pytest.mark.asyncio
async def test_count_station_votes(client: AsyncClient, results_seed):
    """Returning officer can trigger station count."""
    token = await _login(client, "ro_r1")
    res = await client.post(
        "/api/v1/election/count/station",
        json={
            "station_id": str(results_seed["station"].id),
            "position": "MCA",
        },
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 201
    data = res.json()
    assert "tally_id" in data
    assert "form_reference" in data
    assert data["form_reference"].startswith("FORM34A")
    assert data["status"] == "DRAFT"


@pytest.mark.asyncio
async def test_observer_cannot_count(client: AsyncClient, results_seed):
    """Observer cannot trigger vote counting."""
    token = await _login(client, "obs_r1")
    res = await client.post(
        "/api/v1/election/count/station",
        json={"station_id": str(results_seed["station"].id), "position": "MCA"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_verify_tally(client: AsyncClient, results_seed, db):
    """Returning officer submits tally, Chairperson verifies it."""
    # Seed a SUBMITTED tally
    tally = TallyRecord(
        id=uuid.uuid4(),
        region_id=results_seed["ward"].id,
        position=ElectionPosition.MCA,
        tally_level="STATION",
        candidate_tallies={str(results_seed["cand_a"].id): 120, str(results_seed["cand_b"].id): 80},
        total_votes_cast=200,
        total_valid_votes=200,
        total_rejected_votes=0,
        total_registered_voters=500,
        status=TallyStatus.SUBMITTED,
        form_reference="FORM34A-TEST-MCA",
        created_at=datetime.utcnow(),
        updated_at=datetime.utcnow(),
    )
    db.add(tally)
    await db.commit()

    token = await _login(client, "ro_r1")
    res = await client.patch(
        f"/api/v1/election/count/tally/{tally.id}/verify",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 200
    assert res.json()["status"] == "VERIFIED"


@pytest.mark.asyncio
async def test_list_tallies(client: AsyncClient, results_seed):
    """Chairperson can list all tallies."""
    token = await _login(client, "chair_r1")
    res = await client.get(
        "/api/v1/election/count/tallies",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 200
    assert isinstance(res.json(), list)


# ── Phase 7: Results tests ────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_get_results_no_tallies(client: AsyncClient, results_seed):
    """Results endpoint returns NO_VERIFIED_TALLIES when no data."""
    token = await _login(client, "obs_r1")
    res = await client.get(
        "/api/v1/election/results/PRESIDENT",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 200
    assert res.json()["status"] == "NO_VERIFIED_TALLIES"


@pytest.mark.asyncio
async def test_get_results_with_verified_tally(client: AsyncClient, results_seed, db):
    """Results endpoint returns standings when verified tally exists."""
    # Seed a verified national-level tally
    tally = TallyRecord(
        id=uuid.uuid4(),
        region_id=results_seed["national"].id,
        position=ElectionPosition.PRESIDENT,
        tally_level="NATIONAL",
        candidate_tallies={
            str(results_seed["cand_a"].id): 5000000,
            str(results_seed["cand_b"].id): 4000000,
        },
        total_votes_cast=9000000,
        total_valid_votes=9000000,
        total_rejected_votes=0,
        total_registered_voters=22000000,
        status=TallyStatus.VERIFIED,
        form_reference="FORM34C-NATIONAL-PRESIDENT",
        created_at=datetime.utcnow(),
        updated_at=datetime.utcnow(),
    )
    db.add(tally)
    await db.commit()

    token = await _login(client, "obs_r1")
    res = await client.get(
        "/api/v1/election/results/PRESIDENT?tally_level=NATIONAL",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "VERIFIED"
    assert data["total_valid_votes"] == 9000000
    assert len(data["candidates"]) == 2
    # Candidate Alpha has 5M votes — should be first
    assert data["candidates"][0]["votes"] == 5000000
    assert data["provisional_winner"] is not None
    assert data["provisional_winner"]["percentage"] > 50


@pytest.mark.asyncio
async def test_declare_winner_requires_chairperson(client: AsyncClient, results_seed, db):
    """Observer cannot declare a winner."""
    token = await _login(client, "obs_r1")
    res = await client.post(
        "/api/v1/election/results/declare-winner",
        json={
            "position": "MCA",
            "tally_level": "NATIONAL",
            "official_statement": "I declare X the winner",
        },
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_declare_winner_success(client: AsyncClient, results_seed, db):
    """Chairperson can declare a winner when verified tallies exist."""
    # Seed a verified national-level MCA tally
    tally = TallyRecord(
        id=uuid.uuid4(),
        region_id=results_seed["national"].id,
        position=ElectionPosition.MCA,
        tally_level="NATIONAL",
        candidate_tallies={str(results_seed["cand_a"].id): 800, str(results_seed["cand_b"].id): 600},
        total_votes_cast=1400, total_valid_votes=1400, total_rejected_votes=0,
        total_registered_voters=3000, status=TallyStatus.VERIFIED,
        form_reference="FORM34C-MCA-TEST",
        created_at=datetime.utcnow(), updated_at=datetime.utcnow(),
    )
    db.add(tally)
    await db.commit()

    token = await _login(client, "chair_r1")
    res = await client.post(
        "/api/v1/election/results/declare-winner",
        json={
            "position": "MCA",
            "tally_level": "NATIONAL",
            "official_statement": "Having verified the results, I declare Candidate Alpha the duly elected MCA.",
        },
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["declared"] is True
    assert "winner" in data
    assert data["winner"]["votes"] == 800
    assert "declared_by" in data
    assert "declared_at" in data
