from datetime import date, datetime, time, timedelta, timezone


def test_lab_benches_safety_gate_and_cooldown_enforcement(client):
    # A1 cannot access lab benches
    assert client.get("/api/v1/lab-benches", headers={"X-Role": "A1"}).status_code == 403

    benches = client.get("/api/v1/lab-benches", headers={"X-Role": "N4"}).json()
    assert len(benches) >= 8

    # Find a bench requiring safety cert (LASE FPGA bench, 30m cooldown)
    lase = next(b for b in benches if b["lab_code"] == "LASE")
    assert lase["requires_safety_cert"] is True

    d = date.today() + timedelta(days=12)
    s1 = datetime.combine(d, time(10, 0), tzinfo=timezone.utc)
    e1 = datetime.combine(d, time(11, 30), tzinfo=timezone.utc)

    # Without safety_attested -> 422
    bad = client.post(
        "/api/v1/lab-benches/book",
        json={"bench_id": lase["id"], "starts_at": s1.isoformat(), "ends_at": e1.isoformat(), "purpose": "Test FPGA", "safety_attested": False},
        headers={"X-Role": "A2"},
    )
    assert bad.status_code == 422

    # With safety_attested -> 201
    ok = client.post(
        "/api/v1/lab-benches/book",
        json={"bench_id": lase["id"], "starts_at": s1.isoformat(), "ends_at": e1.isoformat(), "purpose": "Test FPGA", "safety_attested": True},
        headers={"X-Role": "A2"},
    )
    assert ok.status_code == 201

    # Booking 10m later (inside 30m cooldown) -> 409
    s2 = e1 + timedelta(minutes=10)
    e2 = s2 + timedelta(hours=1)
    clash = client.post(
        "/api/v1/lab-benches/book",
        json={"bench_id": lase["id"], "starts_at": s2.isoformat(), "ends_at": e2.isoformat(), "purpose": "Too soon", "safety_attested": True},
        headers={"X-Role": "A2"},
    )
    assert clash.status_code == 409
