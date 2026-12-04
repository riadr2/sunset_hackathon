# R13 · SUNSET — Gestion du patrimoine et de l'occupation des salles

> **⚠️ ANY AI SESSION (Claude/GPT/Cursor/ZCode…): open [`MASTER_PLAN.md`](MASTER_PLAN.md) FIRST.**
> It is the continuation contract: current verified state, locked architecture decisions (ADR),
> roadmap M2→M4 and the session protocol. Do not re-scaffold or re-architect anything.

Plateforme complète (hackathon **R13**, « Patrimoine et occupation des salles », CDC v6).
Faculté de Technologie — Université Badji Mokhtar Annaba (UBMA), campus Sidi Ammar.

## Architecture

```
sunset_project/app
├── backend/          FastAPI · SQLAlchemy 2 · PostgreSQL 16 · Alembic · pytest
├── frontend/         React 18 · TypeScript · Vite · Three.js · TanStack Query
├── deploy/           docker-compose (API + PostgreSQL + pgAdmin)
├── docs/             CDC traceability matrix, API contract, runbook
└── scripts/          dev utilities
```

## Démarrage rapide

```bash
# 1. Base de données + API (Docker)
docker compose -f deploy/docker-compose.yml up -d db
make -C backend seed          # 40 salles · 150 réservations · 10 tickets

# 2. API
make -C backend run           # http://localhost:8000 · docs /docs

# 3. Frontend
make -C frontend dev          # http://localhost:5173
```

## Tests

```bash
make -C backend test          # pytest (unit + intégration, SQLite in-memory)
```

## Modules (MVP → complet)

| Module | Statut | Contenu |
|---|---|---|
| M1 Référentiel des espaces | ✅ livré | SA-01..03, recherche < 300 ms, fiche salle, plans 2D, jumeau 3D |
| M2 Réservations | 🔄 M2 | conflits RE-02 contrainte d'exclusion, priorités RE-04 |
| ... | | voir docs/ROADMAP.md |
