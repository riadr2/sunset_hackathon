# API Contract (v1) — R13 SUNSET

Base URL: http://localhost:8000/api/v1 — OpenAPI / Swagger UI live at /docs.

## Auth & Securite
- POST /auth/login (Argon2id -> JWT ou 2FA TOTP/Email OTP)
- POST /auth/2fa/verify, /auth/2fa/setup, /auth/2fa/confirm
- POST /auth/webauthn/register/*, /auth/webauthn/login/*
- POST /auth/qr/init, GET /auth/qr/{sid}/stream
- GET /audit-logs

## M1 — Referentiel des espaces (< 300 ms)
- GET /rooms/search (types, min_capacity, equipment incl. pmr, building, faculty, department, date_from, time_from, for_usage, q) + X-Query-Time-Ms
- GET /rooms, GET /rooms/{code}, POST /rooms, PATCH /rooms/{code}, DELETE /rooms/{code}
- GET /rooms/pairing, GET /salles/{code}/porte

## M2, M3 & M6 — Reservations, Concurrence, Temps reel & QR
- POST /reservations (Idempotency-Key, RE-01..04, timeline W1, QR RE-08)
- GET /reservations, GET /reservations/{id}, POST /reservations/{id}/decision, GET /reservations/{id}/alternatives
- POST /reservations/series (RE-07 / W3)
- GET /events (SSE temps reel CA-03)
- GET /verify/{qr_token} (RE-08)

## M4 & M9 — Maintenance & R7 MGx
- POST /tickets, GET /tickets, GET /tickets/{number}
- POST /tickets/{number}/plan (verrouillage salle + alertes impactes MA-04 + mock R7 MGx MA-06)
- POST /tickets/{number}/progress, POST /tickets/{number}/close
- POST /mocks/r7-mgx/validate?quote_dzd=...
- GET /contracts, POST /contracts (MA-07)

## M5 — API R2 & R6
- GET /rooms/{code}/availability, GET /availability?rooms=AMPHI-01,ELN-43 (AP-01)
- POST /reservations avec source R2 ou R6 (AP-02)

## M7 & M8 — Rapports & Patrimoine
- GET /reports/occupancy, /reports/occupancy.csv, /reports/occupancy.pdf (CA-05)
- GET /patrimoine/units, POST /patrimoine/units, PATCH /patrimoine/units/{code}, POST /patrimoine/units/{code}/plan (PA-01..03)
- GET /patrimoine/annual-report, /patrimoine/annual-report.pdf (PA-04)
- GET /priority-rules, PATCH /priority-rules/{usage_type} (N3)
- GET /notifications, GET /notifications/outbox, POST /notifications/read-all
