.PHONY: up down migrate test fabric-up fabric-down lint clean

# ── Application stack ─────────────────────────────────────────────────────
up:
	docker-compose up -d

down:
	docker-compose down

restart:
	docker-compose restart backend

logs:
	docker-compose logs -f backend

# ── Database ──────────────────────────────────────────────────────────────
migrate:
	docker exec election_backend alembic upgrade head

migrate-down:
	docker exec election_backend alembic downgrade -1

migration-new:
	@read -p "Migration name: " name; \
	docker exec election_backend alembic revision --autogenerate -m "$$name"

# ── Tests ─────────────────────────────────────────────────────────────────
test:
	cd backend && pytest tests/ -v --tb=short

test-watch:
	cd backend && ptw tests/ -- -v

# ── Fabric network ────────────────────────────────────────────────────────
fabric-up:
	cd blockchain/network && ./scripts/bootstrap.sh

fabric-down:
	cd blockchain/network && ./scripts/teardown.sh

# ── Frontend dev servers ──────────────────────────────────────────────────
dev-reg:
	cd frontend/apps/registration-officer && npm run dev

dev-admin:
	cd frontend/apps/iebc-admin && npm run dev

dev-candidates:
	cd frontend/apps/candidate-registration && npm run dev

dev-booth:
	cd frontend/apps/voting-booth && npm run dev

dev-audit-dispute:
	cd frontend/apps/audit-dispute && npm run dev

dev-audit:
	cd frontend/apps/audit-observer && npm run dev

install-frontend:
	cd frontend/apps/registration-officer && npm install
	cd frontend/apps/iebc-admin && npm install
	cd frontend/apps/candidate-registration && npm install
	cd frontend/apps/voting-booth && npm install
	cd frontend/apps/audit-dispute && npm install
	cd frontend/apps/audit-observer && npm install

# ── Linting ───────────────────────────────────────────────────────────────
lint-backend:
	cd backend && ruff check app/ tests/

lint-frontend:
	cd frontend/apps/registration-officer && npm run lint
	cd frontend/apps/iebc-admin && npm run lint
	cd frontend/apps/audit-observer && npm run lint

# ── Clean ─────────────────────────────────────────────────────────────────
clean:
	docker-compose down -v --remove-orphans
	find . -type d -name __pycache__ | xargs rm -rf
	find . -type d -name node_modules | xargs rm -rf
	find . -type d -name dist | xargs rm -rf

# ── Environment setup ─────────────────────────────────────────────────────
env:
	cp .env.example .env
	@echo "Edit .env and set all passwords before running 'make up'"

dev-candidates:
	cd frontend/apps/candidate-registration && npm run dev

migrate-phase2:
	docker exec election_backend alembic upgrade 002_candidates
