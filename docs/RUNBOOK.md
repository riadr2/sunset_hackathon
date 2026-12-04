# Runbook — M1

## Prerequisites
- Docker (db) — or a local PostgreSQL 14+
- Python 3.11+, Node 18+ (frontend)

## 1. Database
```bash
docker compose -f deploy/docker-compose.yml up -d db
```

## 2. API
```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"        # or: pip install fastapi uvicorn sqlalchemy alembic psycopg pydantic-settings
cp .env.example .env
python -m app.seed.cli         # 40 rooms · 150 reservations · 10 tickets
uvicorn app.main:app --reload   # http://localhost:8000/docs
```

Optional (schema via Alembic, includes the RE-02 exclusion constraint):
```bash
alembic upgrade head
python -m app.seed.cli          # seed (drop+create) after migration
```

## 3. Tests
```bash
cd backend && python3 -m pytest   # SQLite in-memory, no services needed
```

## 4. Frontend
```bash
cd frontend
npm install
npm run dev                     # http://localhost:5173
```

## Full stack (Docker)
```bash
docker compose -f deploy/docker-compose.yml up -d --build
# api on :8000 (auto-seeds on boot), pgadmin on :5050 (profile debug)
```

## Notes for this machine (macOS + Colima)
- Docker runs via Colima: `colima start` first (no Docker Desktop).
- The `docker compose` plugin is not installed: use `docker run` (see deploy/docker-compose.yml for the equivalent commands) or `brew install docker-compose`.
- Pull flakiness from Docker Hub on this network: retry, or use the ECR mirror `public.ecr.aws/docker/library/postgres:16-alpine`.
- Verified on 2026-12-03: 23/23 pytest, live API (SQLite + PostgreSQL), RE-02 exclusion constraint proven live (overlap rejected at DB level).
