import pytest
import uuid
from httpx import AsyncClient, ASGITransport
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine, async_sessionmaker

from app.main import app
from app.db.session import Base, get_db
from app.models.models import SystemUser, UserRole, Region, PollingStation
from app.core.security import hash_password

# ── Test database (SQLite in-memory) ─────────────────────────────────────
TEST_DATABASE_URL = "sqlite+aiosqlite:///:memory:"

test_engine = create_async_engine(TEST_DATABASE_URL, echo=False)
TestSession = async_sessionmaker(bind=test_engine, class_=AsyncSession, expire_on_commit=False)


async def override_get_db():
    async with TestSession() as session:
        yield session


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture(scope="session", autouse=True)
async def setup_db():
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


@pytest.fixture
async def db():
    async with TestSession() as session:
        yield session


@pytest.fixture
async def client():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c


@pytest.fixture
async def seed_data(db: AsyncSession):
    """Seed a region, station, and registration officer user."""
    region = Region(
        id=uuid.uuid4(),
        name="Test Ward",
        code="TEST-WARD-001",
        region_type="WARD",
    )
    db.add(region)
    await db.flush()

    station = PollingStation(
        id=uuid.uuid4(),
        name="Test Station A",
        code="STATION-001",
        region_id=region.id,
        capacity=500,
    )
    db.add(station)

    officer = SystemUser(
        id=uuid.uuid4(),
        username="officer1",
        email="officer1@test.com",
        hashed_password=hash_password("password123"),
        role=UserRole.REGISTRATION_OFFICER,
        is_active=True,
    )
    db.add(officer)

    chairperson = SystemUser(
        id=uuid.uuid4(),
        username="chair1",
        email="chair1@test.com",
        hashed_password=hash_password("password123"),
        role=UserRole.CHAIRPERSON,
        is_active=True,
    )
    db.add(chairperson)
    await db.commit()

    return {"region": region, "station": station, "officer": officer, "chairperson": chairperson}


# ── Auth tests ────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_login_success(client: AsyncClient, seed_data):
    res = await client.post("/api/v1/auth/login", json={
        "username": "officer1",
        "password": "password123",
    })
    assert res.status_code == 200
    data = res.json()
    assert "access_token" in data
    assert data["role"] == "REGISTRATION_OFFICER"


@pytest.mark.asyncio
async def test_login_wrong_password(client: AsyncClient, seed_data):
    res = await client.post("/api/v1/auth/login", json={
        "username": "officer1",
        "password": "wrongpassword",
    })
    assert res.status_code == 401


@pytest.mark.asyncio
async def test_get_me(client: AsyncClient, seed_data):
    login = await client.post("/api/v1/auth/login", json={"username": "officer1", "password": "password123"})
    token = login.json()["access_token"]

    res = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200
    assert res.json()["role"] == "REGISTRATION_OFFICER"


# ── Voter registration tests ──────────────────────────────────────────────

@pytest.fixture
async def officer_token(client: AsyncClient, seed_data):
    res = await client.post("/api/v1/auth/login", json={"username": "officer1", "password": "password123"})
    return res.json()["access_token"]


@pytest.fixture
async def chair_token(client: AsyncClient, seed_data):
    res = await client.post("/api/v1/auth/login", json={"username": "chair1", "password": "password123"})
    return res.json()["access_token"]


@pytest.mark.asyncio
async def test_register_voter_success(client: AsyncClient, seed_data, officer_token):
    res = await client.post(
        "/api/v1/voters/register",
        json={
            "national_id": "ID12345678",
            "full_name": "Jane Doe",
            "date_of_birth": "1990-05-15",
            "region_id": str(seed_data["region"].id),
            "polling_station_id": str(seed_data["station"].id),
        },
        headers={"Authorization": f"Bearer {officer_token}"},
    )
    assert res.status_code == 201
    data = res.json()
    assert data["status"] == "VERIFIED"
    assert data["blockchain_token_id"] is not None
    assert "national_id" not in data  # PII never returned


@pytest.mark.asyncio
async def test_register_voter_duplicate(client: AsyncClient, seed_data, officer_token):
    payload = {
        "national_id": "ID99999999",
        "full_name": "John Duplicate",
        "date_of_birth": "1985-01-01",
        "region_id": str(seed_data["region"].id),
        "polling_station_id": str(seed_data["station"].id),
    }
    headers = {"Authorization": f"Bearer {officer_token}"}

    res1 = await client.post("/api/v1/voters/register", json=payload, headers=headers)
    assert res1.status_code == 201

    res2 = await client.post("/api/v1/voters/register", json=payload, headers=headers)
    assert res2.status_code == 409  # Conflict — duplicate national ID


@pytest.mark.asyncio
async def test_register_voter_invalid_dob(client: AsyncClient, seed_data, officer_token):
    res = await client.post(
        "/api/v1/voters/register",
        json={
            "national_id": "ID77777777",
            "full_name": "Bad Date",
            "date_of_birth": "15/05/1990",  # Wrong format
            "region_id": str(seed_data["region"].id),
            "polling_station_id": str(seed_data["station"].id),
        },
        headers={"Authorization": f"Bearer {officer_token}"},
    )
    assert res.status_code == 422


@pytest.mark.asyncio
async def test_register_voter_unauthorized(client: AsyncClient, seed_data):
    res = await client.post(
        "/api/v1/voters/register",
        json={
            "national_id": "ID55555555",
            "full_name": "No Auth",
            "date_of_birth": "1992-03-10",
            "region_id": str(seed_data["region"].id),
            "polling_station_id": str(seed_data["station"].id),
        },
    )
    assert res.status_code == 403  # No token


@pytest.mark.asyncio
async def test_registration_stats(client: AsyncClient, seed_data, chair_token):
    res = await client.get(
        "/api/v1/voters/stats/summary",
        headers={"Authorization": f"Bearer {chair_token}"},
    )
    assert res.status_code == 200
    data = res.json()
    assert "total_registered" in data
    assert "tokens_issued" in data


# ── Region tests ──────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_list_regions(client: AsyncClient, seed_data):
    res = await client.get("/api/v1/regions?region_type=WARD")
    assert res.status_code == 200
    assert isinstance(res.json(), list)


@pytest.mark.asyncio
async def test_create_region_requires_admin(client: AsyncClient, seed_data, officer_token):
    res = await client.post(
        "/api/v1/regions",
        json={"name": "New Ward", "code": "NEW-001", "region_type": "WARD"},
        headers={"Authorization": f"Bearer {officer_token}"},
    )
    assert res.status_code == 403  # Officer cannot create regions


@pytest.mark.asyncio
async def test_create_region_as_chairperson(client: AsyncClient, seed_data, chair_token):
    res = await client.post(
        "/api/v1/regions",
        json={"name": "New County", "code": "COUNTY-NEW-001", "region_type": "COUNTY"},
        headers={"Authorization": f"Bearer {chair_token}"},
    )
    assert res.status_code == 201
    assert res.json()["code"] == "COUNTY-NEW-001"


# ── Health check ──────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_health(client: AsyncClient):
    res = await client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "healthy"
