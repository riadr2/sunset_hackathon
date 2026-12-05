from datetime import date, datetime, time, timedelta, timezone


def _slot(days=50):
    d = date.today() + timedelta(days=days)
    s = datetime.combine(d, time(14, 0), tzinfo=timezone.utc)
    e = datetime.combine(d, time(16, 0), tzinfo=timezone.utc)
    return s.isoformat(), e.isoformat()


def test_ma01_declare_ticket_creates_receipt(client):
    r = client.post(
        "/api/v1/tickets",
        json={
            "room_code": "ELN-43",
            "equipment": "clim",
            "description": "Climatiseur fait un bruit anormal et ne refroidit plus.",
            "urgency": "haute",
            "photo_data": "data:image/png;base64,mockphoto",
        },
        headers={"X-Role": "A1"},
    )
    assert r.status_code == 201
    b = r.json()
    assert b["number"].startswith("TCK-")
    assert b["status"] == "declared"
    assert len(b["workflow_timeline"]) == 4


def test_ma02_to_ma04_full_lifecycle_and_impact_alerts(client):
    s, e = _slot()
    # 1. Book a room
    bk = client.post(
        "/api/v1/reservations",
        json={
            "room_code": "H12",
            "starts_at": s,
            "ends_at": e,
            "usage": "reunion",
            "effectif": 20,
            "motive": "Réunion avant travaux",
        },
        headers={"X-Role": "A2"},
    ).json()

    # 2. Declare breakdown
    tk = client.post(
        "/api/v1/tickets",
        json={
            "room_code": "H12",
            "equipment": "vp",
            "description": "Projecteur hors service complet",
            "urgency": "haute",
        },
        headers={"X-Role": "A1"},
    ).json()

    # 3. Plan intervention overlapping booking -> flags room to maintenance + alerts holder
    plan_res = client.post(
        f"/api/v1/tickets/{tk['number']}/plan",
        json={
            "planned_for": s,
            "provider": "SARL BATI-EST",
            "quote_dzd": 45000,
            "duration_hours": 3,
            "validate_r7_mgx": True,
        },
        headers={"X-Role": "A3"},
    )
    assert plan_res.status_code == 200
    plan_body = plan_res.json()
    assert plan_body["ticket"]["status"] == "planned"
    assert plan_body["ticket"]["r7_mgx_status"] == "accord"
    assert len(plan_body["impacted_reservations"]) >= 1

    # Verify room is now in maintenance
    rm = client.get("/api/v1/rooms/H12").json()
    assert rm["status"] == "maintenance"

    # 4. Progress + 5. Close -> restores room to disponible
    p = client.post(
        f"/api/v1/tickets/{tk['number']}/progress",
        json={"progress": 50, "note": "Pièces livrées"},
        headers={"X-Role": "A3"},
    )
    assert p.status_code == 200

    c = client.post(
        f"/api/v1/tickets/{tk['number']}/close",
        json={"final_cost_dzd": 42000, "note": "Réceptionnée avec succès"},
        headers={"X-Role": "A3"},
    )
    assert c.status_code == 200
    assert c.json()["status"] == "closed"

    rm_after = client.get("/api/v1/rooms/H12").json()
    assert rm_after["status"] == "disponible"


def test_ma06_r7_mgx_refusal_over_200k(client):
    s, _ = _slot(days=75)
    tk = client.post(
        "/api/v1/tickets",
        json={"room_code": "J24", "equipment": "clim", "description": "Remplacement complet groupe froid", "urgency": "haute"},
        headers={"X-Role": "A1"},
    ).json()

    ref = client.post(
        f"/api/v1/tickets/{tk['number']}/plan",
        json={"planned_for": s, "provider": "EXT-CLIM", "quote_dzd": 320000, "duration_hours": 4, "validate_r7_mgx": True},
        headers={"X-Role": "A3"},
    )
    assert ref.status_code == 200
    b = ref.json()
    assert b["ticket"]["r7_mgx_status"] == "refus"
    assert b["ticket"]["status"] == "declared"
    assert client.get("/api/v1/rooms/J24").json()["status"] == "disponible"
