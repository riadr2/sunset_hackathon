def test_emergency_status_and_staff_drill_toggle(client):
    r_now = client.get("/api/v1/emergency/status", params={"snapshot": "now"})
    assert r_now.status_code == 200
    assert len(r_now.json()["buildings"]) >= 11

    r_peak = client.get("/api/v1/emergency/status", params={"snapshot": "peak"})
    assert r_peak.status_code == 200
    assert r_peak.json()["total_headcount"] >= 0

    # A1 cannot trigger emergency drill
    assert client.post("/api/v1/emergency/alert", json={"active": True}, headers={"X-Role": "A1"}).status_code == 403

    # A3 triggers & clears drill cleanly
    on = client.post("/api/v1/emergency/alert", json={"active": True, "message": "Test drill"}, headers={"X-Role": "A3"})
    assert on.status_code == 200
    assert on.json()["active"] is True

    off = client.post("/api/v1/emergency/alert", json={"active": False}, headers={"X-Role": "A3"})
    assert off.status_code == 200
    assert off.json()["active"] is False
