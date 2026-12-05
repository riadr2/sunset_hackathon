# Matrice de Tracabilite Complete — R13 SUNSET (CDC v6)

| Exigence | Module | Implementation | Preuve / Test |
|---|---|---|---|
| SA-01 Types d'espaces | M1 | models/entities.py, BookingStudioPage.tsx | test_m1.py |
| SA-02 Fiche salle & RBAC | M1 | routes_rooms.py, CampusVaultPage.tsx, InlineRoomCard.tsx | test_m1.py |
| SA-03 Recherche < 300 ms + PMR | M1 | services/search.py, BookingStudioPage.tsx | test_m1.py |
| RE-01..06 Conflits, verrou GiST, 3 alternatives, priorites, notif | M2 | booking.py, 0001_initial.py | test_m2.py |
| RE-07 / W3 Series semestrielles & resolution N1 | M6 | create_series, InlineRoomCard.tsx | test_m2.py |
| RE-08 QR Code d'acces | M6 | qr_token, VerifyQrPage.tsx | /verify/{token} |
| CA-01..04 Calendrier J/S/M, filtres, SSE, legende | M3 | BookingStudioPage.tsx, SSEProvider.tsx | /api/v1/events |
| CA-05 Rapport mensuel PDF/CSV | M7 | services/reports.py | test_extras.py |
| MA-01..04 Pannes + impactes | M4 | services/tickets.py, FaultDeskPage.tsx | test_m4.py |
| MA-05..07 Couts fiche salle, R7 MGx mock, contrats | M9 | routes_maintenance.py, InlineRoomCard.tsx | test_m4.py |
| AP-01 / AP-02 API R2/R6 + Idempotence | M5 | routes_bookings.py, demo_r2_r6_client.py | test_extras.py |
| PA-01..04 Patrimoine, plans, rapport annuel PDF | M8 | BuildingUnit, routes_patrimoine_reports.py | test_extras.py |
