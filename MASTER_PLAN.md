# MASTER_PLAN — R13 · SUNSET
**THE continuation contract. Any AI session (Claude, GPT, Cursor, Copilot, ZCode…) MUST read this file FIRST and continue from the state described here. Do not restart, do not re-scaffold, do not re-architect.**

- Project: R13 « Patrimoine et occupation des salles » — hackathon CDC v6
- Client: Faculté de Technologie — Université Badji Mokhtar Annaba (UBMA), campus Sidi Ammar
- Repo (Mac): `~/Desktop/code/sunset_project/app` · monorepo: `backend/ frontend/ deploy/ docs/ scripts/`
- Plan owner: the user ("riqd"). AI sessions are executors, not decision-makers on locked items (§4).
- Language: French UI + docs; engineering docs may be English. Keep the UI French.

---

## 1. MISSION

A production-grade room-heritage & occupancy platform for the faculty: searchable room catalog with live availability, booking with double-booking prevention (the hard CDC rule), fault tickets, QR-based door pages, and role-based access. Judged on: correctness of the 3 core flows (W1 search, W2 reserve, W3 ticket), the < 300 ms query budget proven live, and the RE-02 exclusion constraint working at the DB level.

## 2. GROUND TRUTH — what exists RIGHT NOW (M1, verified on the Mac)

Verified live 2026-12-03 on the user's Mac (not in any cloud — everything runs locally):

| Item | State |
|---|---|
| API | FastAPI + SQLAlchemy 2 + Pydantic v2, uvicorn on `127.0.0.1:8000` (reload mode), `/health` → `{"status":"ok"}` |
| DB | PostgreSQL in Docker, container `sunset-db`, db `sunset`, user `sunset/sunset`, port 5432 |
| Data | Seeded: 3 buildings · **40 rooms** · **150 reservations** · **10 tickets** · 5 demo users |
| Tests | `pytest` **23/23 green** (door 3 · rbac 7 · search 8 · seed 5) — on sandbox AND on the Mac |
| Migration | Alembic `0001_initial` — includes `btree_gist` extension + RE-02 EXCLUDE constraint (live-proven) |
| Frontend | React 18 + TS + Vite 5.4.21 + TanStack Query + Three.js. Pages: omnibar search, filters, room grid, fiche modal (truth state), free-now board, floor plan, campus 3D twin, door page `/salles/:code/porte`. Vite on `:5173`, proxy `/api` → `:8000` |
| Perf | Search returns `query_ms` in body + `X-Query-Time-Ms` header; typical **37 ms** vs 300 ms budget; `within_budget` flag |
| M2 engine | JWT auth (`/auth/login`, Argon2, demo password `sunset-demo`), reservations W1 with RE-01..06 + RE-07 series, tickets W2 MA-01..04, notifications in-app+email, SSE `/events`, AP-01 availability, Idempotency-Key | 
| E2E (manual) | All flows verified, 0 console errors, 375 px clean |
| Artifacts | `docs/API.md`, `docs/CDC_TRACEABILITY.md`, `docs/RUNBOOK.md`; QR door stickers for 3 rooms |

The API intentionally has NO route at `/` — `404 {"detail":"Not Found"}` at :8000 root is correct behavior. Favicon 404s in the log are noise.

## 3. THE FIVE DEMO ACCOUNTS (RBAC — SA-02: everyone views; only managers create/edit)

| Login | Role | Person | Powers |
|---|---|---|---|
| `etudiant@univ-annaba.dz` | A1 Étudiant | Y. Meziane | search + free usage booking + panne |
| `mansouri@univ-annaba.dz` | A2 Enseignant | Dr. F. Mansouri | + teaching reservation |
| `benali@univ-annaba.dz` | A3 Personnel ATS | Mme L. Benali | **manage rooms** + validation + maintenance |
| `deptinfo@univ-annaba.dz` | N1 Département | Chef Dépt Info | manage own rooms + validation |
| `rectorat@univ-annaba.dz` | N3 Rectorat | Patrimoine central | priorities + global view |

Roles enum: `A1 A2 A3 N1 N2 N3` (backend/app/core/security.py). `MANAGER_ROLES = {A3,N1,N2,N3}`, `VIEWER_ROLES = {A1,A2}`.

## 4. LOCKED ARCHITECTURE DECISIONS (ADR — do NOT revisit)

1. **Monorepo** `app/{backend,frontend,deploy,docs,scripts}` — no microservices for M2/M3; the scale does not justify them.
2. **API versioned** under `/api/v1` — never break existing paths; add v2 only with a real contract change.
3. **Postgres is the source of truth**, including time conflicts: RE-02 stays an **EXCLUDE USING gist** partial constraint on reservations (`room_code =` + `tstzrange &&`) — never move conflict detection to app-level only.
4. **Perf contract**: every search response carries `query_ms` + `X-Query-Time-Ms`; the 300 ms budget is a hard CI gate, not a vibe.
5. **Frontend stays React+TS+Vite SPA** (no Next.js migration) — server rendering brings nothing here; the door page must work from a QR scan.
6. **RBAC as designed in §3** — do not invent new roles before M4.
7. **Tests before features**: nothing merges with a red pytest suite; 23 → grows only.
8. **Docs are deliverables**: CDC_TRACEABILITY matrix stays in sync with every feature.

## 5. API SURFACE (v1 — exact)

```
GET  /health                         → {"status":"ok","app":"R13 · SUNSET"}
GET  /api/v1/stats                   → faculty, buildings, rooms, reservations, tickets counts
GET  /api/v1/rooms/search            → filters + omnibar q; returns items, total, query_ms, within_budget
GET  /api/v1/rooms                   → full list
GET  /api/v1/rooms/{code}            → one room
POST /api/v1/rooms                   → create (A3/N* only, 201)
GET  /api/v1/rooms/pairing           → jumeaux (twin rooms)
GET  /api/v1/rooms/{code}/porte      → door page payload (name, type, floor, building, now/next, PMR…)
GET  /api/v1/buildings               → list
GET  /api/v1/profiles                → demo accounts
```

Dev servers: backend `:8000` (docs at `/docs`), frontend `:5173` (Vite proxies `/api`). Start order: db → API → seed → frontend.

## 6. RUN COMMANDS (Mac)

```bash
# DB
docker compose -f deploy/docker-compose.yml up -d db        # container sunset-db
# API
cd backend && source .venv/bin/activate
SUNSET_DATABASE_URL='postgresql+psycopg://sunset:sunset@localhost:5432/sunset' \
  uvicorn app.main:app --reload
# Frontend (second terminal!)
cd frontend && npm run dev                                  # deps installed, node_modules present
# Tests / seed
make -C backend test                                        # 23/23
make -C backend seed
```

Two terminals are mandatory: `uvicorn --reload` blocks the first one. Runbook has the Colima variant note.

## 7. ROADMAP — M3 and beyond (build IN this order)

**M2 status: BUILT & VERIFIED (2026-12-03).** Auth, W1/W2/W3 engines, tickets, notifications, SSE, calendar, AP-01/02 are live. What remains below is polish + hardening.

**M3 — polish & completeness (next session starts here):**
1. Playwright E2E suite (search → reserve → conflict → ticket), wired into GitHub Actions with the pg service container.
2. Observability: request-ID middleware, structured logs, `/metrics` (Prometheus) optional but logging is mandatory.
3. Design tokens + dark mode + WCAG AA pass (focus rings, contrast, keyboard nav).
4. i18n fr/ar/en with RTL — Arabic is a differentiator for UBMA.
5. PWA: offline-capable door page (QR scan on campus Wi-Fi must work), install prompt.
6. Floor plan + 3D twin upgrade (labels, occupancy heat overlay).

**M4 — scale-out (only if asked):** S3-compatible upload for room photos, notification emails, LDAP/SSO bridge, multi-campus.

## 8. SESSION PROTOCOL — every AI session MUST

1. **Open this file first.** Then `docs/RUNBOOK.md`, `docs/API.md`.
2. Verify state before building: run `make -C backend test` (expect 23/23) and `curl :8000/health`. If the Mac is reachable via the MCP bridge, verify there instead of assuming.
3. Follow §4 locked decisions; propose changes only in the final reply, never silently.
4. Never commit or push unless the user explicitly asks (repo is intentionally untracked/uncommitted — their choice).
5. After work: append one line to §9 Session Log (date, scope, files, tests state). Update §2/§5/§7 if reality changed.
6. Keep CDC traceability current: every feature maps to a CDC requirement ID in `docs/CDC_TRACEABILITY.md`.
7. UI text stays French; code identifiers English; no placeholder text left in the UI.
8. Do not delete QR artifacts or seed data; the demo scenario depends on them.

## 9. SESSION LOG

| Date | Session | Scope | Tests |
|---|---|---|---|
| 2026-12-03 | M1 build | Full monorepo, seed, RBAC, RE-02 migration, E2E verify, transfer to Mac | 23/23 green |
| 2026-12-03 | M2 build | JWT/Argon2 auth, reservation engine RE-01..07 (conflicts/alternatives/priority arbitration/RE-07 series), tickets MA-01..04 (plan→maintenance→impacted alerts→close), notifications RE-06 (in-app + email outbox), SSE realtime CA-03, AP-01/02 availability + Idempotency-Key, calendar UI, login bar, booking modal, ATS dashboard + validation queue; migration 0002; live-verified on Mac end-to-end | 45/45 green (sandbox + Mac) |
| 2026-12-03 | M3 rebuild — platform-grade UI | Frontend rebuilt from scratch (v2): React 19 + Vite 7 + Tailwind 4 + TS strict; feature-sliced structure (app/features/shared/stores); design system OKLCH dark ops-console (white primaries, tabular-nums, 1px-border elevation, focus-visible rings, kbd layer); app shell (sidebar 56/248px + topbar 48px w/ live latency badge, SSE freshness, clock); ⌘K command palette (fuzzy + highlighting, groups, FR/EN/Darija omnibar → filter chips); pages: Dashboard, Salles (rail+chips+Best-Fit+pairing), Fiche (truth scores), Plan 2D (PMR path), Jumeau 3D (scrubber shared clock), Planning, Maintenance (MA-02 plan dialog, RE-05 queue), Door kiosk, LoginDialog; SSEProvider invalidate fan-out; URL-synced filters; route code-splitting w/ three chunk (493KB→127KB gz); tsc clean + vite build clean on sandbox AND Mac; deployed to Mac via MCP bridge, live-verified (login, booking id=167, SSE 200, proxy 200) | backend untouched — 45/45 still green |

## 10. FILE MAP (key files only)

```
backend/app/{api/routes_{search,rooms,door,meta}.py, core/{config,security,perf}.py,
  models/entities.py, schemas/, services/{search,door}.py, seed/loader.py, tests/}
backend/alembic/versions/0001_initial.py        # RE-02 exclusion constraint
frontend/src/{App.tsx, api/client.ts, hooks/useSearch.ts,
  components/{common/OmniBar,grid/RoomGrid,grid/FreeNowBoard,fiche/FicheModal,
  plan/FloorPlan,twin/CampusTwin}.tsx, pages/DoorPage.tsx}
deploy/docker-compose.yml · docs/{API,CDC_TRACEABILITY,RUNBOOK}.md
```
