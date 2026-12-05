# Schema de la Base de Donnees — R13 SUNSET

## Contrainte critique RE-02 (Zero double reservation au niveau SGBD)

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE reservations
ADD CONSTRAINT no_double_booking
EXCLUDE USING gist (
  room_code WITH =,
  tstzrange(starts_at, ends_at) WITH &&
) WHERE (status IN ('demandee', 'confirmee'));
```

## Diagramme Entite-Relation

```mermaid
erDiagram
    BUILDING_UNITS ||--o{ BUILDING_UNITS : parent_code
    BUILDING_UNITS ||--o{ ROOMS : building_code
    ROOMS ||--o{ RESERVATIONS : room_code
    ROOMS ||--o{ MAINTENANCE_TICKETS : room_code
    ROOMS ||--o{ ROOM_EQUIPMENT_STATES : room_code
    ROOMS ||--o{ LOST_ITEMS : room_code
    ROOMS ||--o{ GEAR_CUSTODY : room_code
    ROOMS ||--o{ GUARD_SWEEP_LOGS : room_code
    LAB_BENCHES ||--o{ BENCH_BOOKINGS : bench_id
    PRIORITY_RULES ||--o{ RESERVATIONS : usage
```
