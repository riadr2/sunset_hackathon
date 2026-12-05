import itertools
from datetime import date, datetime, time, timedelta, timezone

_COUNTER = itertools.count(200)


def _unique_slot(days=40, h1=10, h2=11, m1=0, m2=30):
    idx = next(_COUNTER)
    d = date.today() + timedelta(days=days + idx)
    s = datetime.combine(d, time(h1, m1), tzinfo=timezone.utc)
    e = datetime.combine(d, time(h2, m2), tzinfo=timezone.utc)
    return s.isoformat(), e.isoformat()


def test_re01_capacity_exceeded_rejected(client):
    rm = client.get("/api/v1/rooms/ELN-43").json()
    s, e = _unique_slot()
    r = client.post(
        "/api/v1/reservations",
        json={
            "room_code": "ELN-43",
            "starts_at": s,
            "ends_at": e,
            "usage": "reunion",
            "effectif": rm["capacity_max"] + 5,
            "motive": "Session test effectif trop grand",
        },
        headers={"X-Role": "A2"},
    )
    assert r.status_code == 422
    assert "RE-01" in r.json()["detail"]["message"]


def test_re02_maintenance_room_rejected_with_alternatives(client):
    s, e = _unique_slot()
    # LAB-08 is seeded in maintenance
    r = client.post(
        "/api/v1/reservations",
        json={
            "room_code": "LAB-08",
            "starts_at": s,
            "ends_at": e,
            "usage": "reunion",
            "effectif": 20,
            "motive": "Test réservation maintenance",
        },
        headers={"X-Role": "A2"},
    )
    assert r.status_code == 409
    det = r.json()["detail"]
    assert det["conflict"]["type"] == "maintenance"
    assert len(det["alternatives"]) >= 1


def test_re02_missing_equipment_rejected_with_alternatives(client):
    s, e = _unique_slot()
    # H12 has no TBI
    r = client.post(
        "/api/v1/reservations",
        json={
            "room_code": "H12",
            "starts_at": s,
            "ends_at": e,
            "usage": "reunion",
            "effectif": 20,
            "motive": "Besoin de TBI",
            "equipment": ["tbi"],
        },
        headers={"X-Role": "A2"},
    )
    assert r.status_code == 409
    det = r.json()["detail"]
    assert det["conflict"]["type"] == "equipment"
    assert "tbi" in det["conflict"]["missing"]
    assert len(det["alternatives"]) >= 1


def test_re02_and_re03_overlap_returns_at_least_3_alternatives(client):
    s, e = _unique_slot()
    first = client.post(
        "/api/v1/reservations",
        json={
            "room_code": "ELN-43",
            "starts_at": s,
            "ends_at": e,
            "usage": "reunion",
            "effectif": 25,
            "motive": "Première réservation bloquante",
        },
        headers={"X-Role": "A2"},
    )
    assert first.status_code == 201

    second = client.post(
        "/api/v1/reservations",
        json={
            "room_code": "ELN-43",
            "starts_at": s,
            "ends_at": e,
            "usage": "reunion",
            "effectif": 25,
            "motive": "Deuxième réservation en conflit direct",
        },
        headers={"X-Role": "A2"},
    )
    assert second.status_code == 409
    det = second.json()["detail"]
    assert det["conflict"]["type"] == "overlap"
    assert len(det["alternatives"]) >= 3


def test_re04_exam_arbitrates_reunion_and_notifies(client):
    s, e = _unique_slot()
    # 1. Lower priority (reunion rank 4) booked by student A1
    r1 = client.post(
        "/api/v1/reservations",
        json={
            "room_code": "ELN-43",
            "starts_at": s,
            "ends_at": e,
            "usage": "reunion",
            "effectif": 20,
            "motive": "Réunion club info",
        },
        headers={"X-Role": "A1"},
    )
    assert r1.status_code == 201
    id1 = r1.json()["id"]

    # 2. Higher priority (examen rank 2) booked by teacher A2
    r2 = client.post(
        "/api/v1/reservations",
        json={
            "room_code": "ELN-43",
            "starts_at": s,
            "ends_at": e,
            "usage": "examen",
            "effectif": 35,
            "motive": "Examen session rattrapage",
        },
        headers={"X-Role": "A2"},
    )
    assert r2.status_code == 201
    b2 = r2.json()
    assert b2["status"] == "arbitrage"
    assert b2["arbitrage_required"] is True
    assert b2["displaced_reservation_id"] == id1

    # 3. Arbitrage decision confirmed by A3
    dec = client.post(
        f"/api/v1/reservations/{b2['id']}/decision",
        json={"decision": "confirmee", "motif": "Examen prioritaire selon CDC RE-04"},
        headers={"X-Role": "A3"},
    )
    assert dec.status_code == 200
    assert dec.json()["status"] == "confirmee"

    # Displaced booking was cancelled
    res1_after = client.get(f"/api/v1/reservations/{id1}").json()
    assert res1_after["status"] == "annulee"


def test_re05_decision_requires_motif_on_refusal(client):
    s, e = _unique_slot()
    r = client.post(
        "/api/v1/reservations",
        json={
            "room_code": "ELN-43",
            "starts_at": s,
            "ends_at": e,
            "usage": "reunion",
            "effectif": 15,
            "motive": "Demande à refuser",
        },
        headers={"X-Role": "A2"},
    ).json()

    # Refusal without motif -> 422
    bad = client.post(
        f"/api/v1/reservations/{r['id']}/decision",
        json={"decision": "refusee", "motif": ""},
        headers={"X-Role": "A3"},
    )
    assert bad.status_code == 422

    # Refusal with motif -> 200
    good = client.post(
        f"/api/v1/reservations/{r['id']}/decision",
        json={"decision": "refusee", "motif": "Salle réservée pour maintenance préventive"},
        headers={"X-Role": "A3"},
    )
    assert good.status_code == 200
    assert good.json()["status"] == "refusee"


def test_ap02_idempotency_key_avoids_duplicates(client):
    s, e = _unique_slot()
    payload = {
        "room_code": "J24",
        "starts_at": s,
        "ends_at": e,
        "usage": "reunion",
        "effectif": 15,
        "motive": "Test idempotent",
    }
    h = {"X-Role": "A2", "Idempotency-Key": "idem-test-999"}
    r1 = client.post("/api/v1/reservations", json=payload, headers=h)
    assert r1.status_code == 201

    r2 = client.post("/api/v1/reservations", json=payload, headers=h)
    assert r2.status_code == 201
    assert r1.json()["id"] == r2.json()["id"]


def test_priority_aware_search_exposes_reclaimable_for_higher_priority_only(client):
    s, e = _unique_slot()
    d_str = s[:10]
    t_str = s[11:16]
    # Student books a Meeting (rank 4) in ELN-43
    r1 = client.post(
        "/api/v1/reservations",
        json={
            "room_code": "ELN-43",
            "starts_at": s,
            "ends_at": e,
            "usage": "reunion",
            "effectif": 20,
            "motive": "Club meeting",
        },
        headers={"X-Role": "A1"},
    )
    assert r1.status_code == 201

    # Another student searching for usage_libre (rank 5) must NOT see ELN-43
    sr_low = client.get(
        "/api/v1/rooms/search",
        params={"date_from": d_str, "time_from": t_str, "for_usage": "usage_libre", "q": "ELN-43"},
    ).json()
    assert len(sr_low["rooms"]) == 0

    # Teacher searching for an examen (rank 2) MUST see ELN-43 tagged reclaimable
    sr_high = client.get(
        "/api/v1/rooms/search",
        params={"date_from": d_str, "time_from": t_str, "for_usage": "examen", "q": "ELN-43"},
    ).json()
    assert len(sr_high["rooms"]) == 1
    assert sr_high["rooms"][0]["reclaimable"] is True
    assert sr_high["rooms"][0]["occupant_usage"] == "reunion"


def test_re07_recurring_series_partial_booking_and_conflicts(client):
    s, e = _unique_slot(days=120)
    d0 = datetime.fromisoformat(s)
    e0 = datetime.fromisoformat(e)
    s_w2 = (d0 + timedelta(weeks=1)).isoformat()
    e_w2 = (e0 + timedelta(weeks=1)).isoformat()
    blk = client.post(
        "/api/v1/reservations",
        json={
            "room_code": "J24",
            "starts_at": s_w2,
            "ends_at": e_w2,
            "usage": "cours_regulier",
            "effectif": 20,
            "motive": "Cours bloquant semaine 2",
        },
        headers={"X-Role": "N1"},
    )
    assert blk.status_code == 201

    ser = client.post(
        "/api/v1/reservations/series",
        json={
            "room_code": "J24",
            "starts_at": s,
            "ends_at": e,
            "weeks": 4,
            "usage": "cours_regulier",
            "effectif": 25,
            "motive": "Serie semestrielle RE-07",
            "source": "R2",
        },
        headers={"X-Role": "N1"},
    )
    assert ser.status_code == 200
    body = ser.json()
    assert len(body["created"]) == 3
    assert len(body["conflicts"]) == 1
    assert body["conflicts"][0]["week"] == 2
    assert len(body["conflicts"][0]["alternatives"]) >= 1


def test_n4_partial_reservation_rbac(client):
    s, e = _unique_slot(days=160)
    r_bad = client.post(
        "/api/v1/reservations",
        json={
            "room_code": "AG-B-13",
            "starts_at": s,
            "ends_at": e,
            "usage": "reunion",
            "effectif": 15,
            "motive": "Reunion hors labo",
        },
        headers={"X-Role": "N4"},
    )
    assert r_bad.status_code == 403

    r_ok = client.post(
        "/api/v1/reservations",
        json={
            "room_code": "LABO-LRI",
            "starts_at": s,
            "ends_at": e,
            "usage": "reunion",
            "effectif": 12,
            "motive": "Reunion LRI",
        },
        headers={"X-Role": "N4"},
    )
    assert r_ok.status_code == 201


def test_re02_concurrent_threads_zero_double_booking():
    from concurrent.futures import ThreadPoolExecutor
    from fastapi.testclient import TestClient
    from app.db.session import SessionLocal, get_db
    from app.main import app

    def _per_req_db():
        s_db = SessionLocal()
        try:
            yield s_db
        finally:
            s_db.close()

    prev = app.dependency_overrides.get(get_db)
    app.dependency_overrides[get_db] = _per_req_db
    s, e = _unique_slot(days=240)
    try:
        def fire(idx: int) -> int:
            with TestClient(app) as tc:
                r = tc.post(
                    "/api/v1/reservations",
                    json={
                        "room_code": "AG-B-13",
                        "starts_at": s,
                        "ends_at": e,
                        "usage": "reunion",
                        "effectif": 20,
                        "motive": f"Parallel race #{idx}",
                    },
                    headers={"X-Role": "A2"},
                )
                return r.status_code

        with ThreadPoolExecutor(max_workers=8) as pool:
            statuses = list(pool.map(fire, range(8)))
    finally:
        if prev is not None:
            app.dependency_overrides[get_db] = prev
        else:
            app.dependency_overrides.pop(get_db, None)

    assert statuses.count(201) == 1
    assert statuses.count(409) == 7
