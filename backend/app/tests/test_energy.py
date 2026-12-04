def test_energy_overview_rbac_and_power_off(client):
    assert client.get("/api/v1/energy/overview", headers={"X-Role": "A1"}).status_code == 403
    assert client.get("/api/v1/energy/overview", headers={"X-Role": "A2"}).status_code == 403

    r = client.get("/api/v1/energy/overview", headers={"X-Role": "A3"})
    assert r.status_code == 200
    body = r.json()
    assert len(body["buildings"]) >= 11
    assert body["total_daily_kwh"] > 0

    po = client.post("/api/v1/energy/power-off", json={"room_codes": ["J24"]}, headers={"X-Role": "N3"})
    assert po.status_code == 200
    assert po.json()["powered_off"] in (0, 1)
