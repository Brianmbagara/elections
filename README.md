# Election System — Phase 1: Voter Registration

Tamper-proof, blockchain-enabled election management platform.  
Stack: **FastAPI** · **PostgreSQL** · **Redis** · **Hyperledger Fabric** · **React + TypeScript**

---

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│  Frontend apps (React + TypeScript + Tailwind)          │
│  :3001 Registration Officer                             │
│  :3002 IEBC Admin                                       │
│  :3003 Audit Observer                                   │
└────────────────────┬────────────────────────────────────┘
                     │ HTTPS via Nginx
┌────────────────────▼────────────────────────────────────┐
│  FastAPI backend  :8000                                 │
│  JWT · RBAC · Phase-gate middleware · AES-256           │
└──────────┬─────────────────────────┬────────────────────┘
           │                         │
    ┌──────▼──────┐         ┌────────▼────────┐
    │ PostgreSQL  │         │ Hyperledger     │
    │ :5432       │         │ Fabric :7051    │
    │ Redis :6379 │         │ Voter token     │
    └─────────────┘         │ chaincode (Go)  │
                            └─────────────────┘
```

---

## Quick Start

### Prerequisites

- Docker Desktop 4.x+
- Docker Compose v2
- Node.js 20+ (for local frontend dev)
- Python 3.12+ (for local backend dev)
- Go 1.21+ (for chaincode dev)
- Hyperledger Fabric binaries v2.5 ([download](https://hyperledger-fabric.readthedocs.io))

---

### 1. Configure environment

```bash
cp .env.example .env
# Edit .env — change all passwords and secret keys
```

---

### 2. Start the application stack

```bash
docker-compose up -d
```

Services started:
| Service | URL |
|---------|-----|
| Backend API | http://localhost:8000/api/v1/docs |
| Registration Officer | http://localhost:3001 |
| IEBC Admin | http://localhost:3002 |
| Audit Observer | http://localhost:3003 |
| Candidate Registration | http://localhost:3004 |
| Voting Booth | http://localhost:3005 |
| Presiding Officer | http://localhost:3006 |
| Audit & Dispute | http://localhost:3007 |
| Candidate Registration | http://localhost:3004 |
| Voting Booth | http://localhost:3005 |
| Presiding Officer | http://localhost:3006 |
| Audit & Dispute | http://localhost:3007 |
| Grafana | http://localhost:3000 |
| Prometheus | http://localhost:9090 |

---

### 3. Run database migrations

```bash
docker exec election_backend alembic upgrade head
```

---

### 4. Bootstrap Hyperledger Fabric network

```bash
# Download Fabric binaries first (if not present)
curl -sSL https://bit.ly/2ysbOFE | bash -s -- 2.5.0 1.5.7

# Bootstrap the network
cd blockchain/network
./scripts/bootstrap.sh
```

This will:
- Generate crypto material via `cryptogen`
- Start CA, orderer, peer, CouchDB
- Create `election-channel`
- Package, install, approve and commit the `voter-token` chaincode

---

### 5. Run backend tests

```bash
cd backend
pip install -r requirements.txt
pytest tests/ -v
```

---

### 6. Run frontend apps locally

```bash
# Registration Officer
cd frontend/apps/registration-officer
npm install && npm run dev     # → http://localhost:3001

# IEBC Admin
cd frontend/apps/iebc-admin
npm install && npm run dev     # → http://localhost:3002

# Audit Observer
cd frontend/apps/audit-observer
npm install && npm run dev     # → http://localhost:3003
```

---

## Project Structure

```
election-system/
├── backend/
│   ├── app/
│   │   ├── api/v1/endpoints/    # auth, voters, regions, admin, audit
│   │   ├── core/                # config, security (JWT/RBAC), logging
│   │   ├── db/                  # session, migrations (Alembic)
│   │   ├── middleware/          # phase_gate, audit_logger
│   │   ├── models/              # SQLAlchemy ORM models
│   │   ├── schemas/             # Pydantic v2 request/response schemas
│   │   └── services/            # voter_service, encryption, blockchain
│   └── tests/
├── blockchain/
│   ├── chaincode/voter-token/   # Go chaincode (Fabric)
│   └── network/                 # docker-compose, configtx, scripts
├── frontend/
│   ├── apps/
│   │   ├── registration-officer/
│   │   ├── iebc-admin/
│   │   └── audit-observer/
│   └── shared/
│       ├── types/               # TypeScript interfaces
│       └── utils/               # API client with JWT auto-refresh
└── infra/
    ├── nginx/                   # Reverse proxy config
    └── monitoring/              # Prometheus scrape config
```

---

## Security Model

| Concern | Implementation |
|---------|----------------|
| PII storage | AES-256-GCM encrypted at column level |
| National ID | SHA-256 one-way hash — never stored plaintext |
| Vote anonymity | Session token decouples voter identity from vote |
| Double voting | Enforced atomically on Fabric ledger |
| API auth | JWT Bearer tokens, 60-min expiry, refresh flow |
| Role isolation | 13 distinct roles, RBAC enforced at route level |
| Phase gating | Endpoints blocked outside their permitted phase |
| Audit trail | Every mutation logged immutably to PostgreSQL + Fabric |
| Transport | TLS 1.3 enforced end-to-end via Nginx |

---

## Phase Roadmap

| Phase | Status | Description |
|-------|--------|-------------|
| 0 — Setup | ✅ Complete | Infra, DB, Fabric bootstrap |
| 1 — Registration | ✅ Complete | Voter reg, tokens, 3 apps, tests |
| 2 — Candidates | ✅ Complete | Candidate reg, photo upload, eligibility, approvals |
| 3 — Auth & Ballots | 🔜 Next | JWT sessions, ballot engine |
| 4 — Vote Casting | ✅ Complete | AES-256 encrypted → Fabric, double-vote prevention |
| 5 — Monitoring | ✅ Complete | Anomaly detection, double-vote alerts, health API |
| 6 — Counting | ✅ Complete | Station tally, region aggregation, Form 34A/B |
| 7 — Results | ✅ Complete | Results transmission, standings, percentages |
| 8 — Declaration | ✅ Complete | Provisional results, winner declaration audit log |
| 9 — Audit | ✅ Complete | Blockchain query, tally cross-reference, dispute CSV export |

---

## Teardown

```bash
# Stop application stack
docker-compose down -v

# Tear down Fabric network
cd blockchain/network && ./scripts/teardown.sh
```
