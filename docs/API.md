# API Contract (v1)

Base URL: `http://localhost:8000/api/v1` — OpenAPI live at `/docs`.

## Endpoints

### Search — SA-03
`GET /rooms/search`
Query params (all combinable):
- `types` — comma list: `amphi,td_tp,labo,reunion,visio,sport`
- `min_capacity` — int ≥ 0
- `equipment` — comma list: `vp,tbi,clim,pmr,reseau` (all must match)
- `building` — `A|B|C`
- `date_from` / `time_from` / (`date_to` / `time_to`) — free-slot window (SA-03)
- `q` — free text (code, name, department, software stack)

Response: `{ rooms: RankedRoom[], total, query_ms, budget_ms, within_budget }`
Every response carries `X-Query-Time-Ms` header (live SA-03 proof).

### Smart pairing
`GET /rooms/pairing?capacity=80&date_from=2026-12-04&time_from=10:00[&building=A]`
→ adjacent same-floor twin rooms covering the requested capacity.

### Rooms
- `GET /rooms` — list (all roles)
- `GET /rooms/{code}` — fiche salle (all roles)
- `POST /rooms` — **A3/N1/N2/N3 only** (X-Role header) — SA-02 RBAC
- `PATCH /rooms/{code}` — **A3/N1/N2/N3 only**

Role selection (demo auth, real SSO in M2): send `X-Role: A1|A2|A3|N1|N2|N3`.

### Door page (public, QR target)
`GET /salles/{code}/porte` → live state (free/busy/maintenance), current session,
next free window, next sessions. No auth.

### Meta
`GET /buildings`, `GET /stats`, `GET /profiles`, `GET /health`

## Error contract
- `403` — role lacks permission (RBAC SA-02)
- `404` — unknown room
- `409` — duplicate room code
- `422` — validation (capacity_max < capacity_nom, unknown type/building…)
