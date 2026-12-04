# CDC Traceability Matrix — Module M1 (Référentiel des espaces)

| CDC requirement | Where implemented | Proof / test |
|---|---|---|
| SA-01 — six space types | `models/entities.py` ROOMS seed; `services/search.py` TYPE_LABELS | `test_seed.py::test_all_six_types_present` |
| SA-02 — fiche salle (code, bâtiment+niveau, cap. nominale/max, équipements VP/TBI/clim/PMR/réseau, entité, responsable, statut) | `models/entities.py::Room`; `schemas/room.py::RoomOut` | `test_rbac.py` (fields + edit rule) |
| SA-02 — RBAC: view = everyone; create/edit = A3 + N* only | `core/security.py`; `api/routes_rooms.py` | `test_rbac.py` (403 for A1/A2, 201 for A3) |
| SA-03 — search by type + min capacity + equipment (incl. PMR) + building + free slot | `services/search.py::search_rooms` | `test_search.py` (5 filter tests) |
| SA-03 — results in < 300 ms | single SQL + anti-join; `X-Query-Time-Ms` middleware | `test_search.py` latency tests (budget asserted) |
| Page 8 seed — 1 faculty, 3 buildings, 40 rooms (2 maintenance), 150 reservations, 2 weeks | `seed/loader.py` (conflict-aware allocator) | `test_seed.py::test_seed_counts` |
| RE-02 purity at data level | seed occupancy map + (Postgres) exclusion constraint in migration 0001 | `test_seed.py::test_no_overlapping_blocking_reservations` |
| Timing-quality rule (prime slots; 08:00/14:00/Saturday scarce) | `seed/loader.py` PRIME/OK_M/OK_A pools + specials | seed inspection |
| Proximity rule (one home room per group per semester) | `seed/loader.py` home-room map | seed inspection |
| Best-Fit % anti-waste ranking | `services/search.py::_fit` | `test_search.py::test_best_fit_ranking` |
| NetLab software tags on TP/labo rooms | `Room.software_tags` + free-text search | `test_search.py::test_free_text_query_software` |
| Door page (public, live state, next free slot) | `services/door.py`; `api/routes_door.py` | `test_door.py` |
| Adjacent-room pairing | `services/search.py::find_pairs` | `test_door.py::test_pairing_engine` |

## Deferred to later modules (by design)
- M2: reservation creation API + validation workflow (RE-05), priorities (RE-04),
  recurrence (RE-07), EDT/events import (AP-02).
- M4: tickets lifecycle (MA-01..07) — M1 ships the read model + seed.
- M8: floor-plan upload (PA-03) — frontend renders hand-crafted SVG plans in M1.
