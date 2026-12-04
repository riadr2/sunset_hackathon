def test_guard_sweep_board_check_and_after_hours_pass(client):
    # A1/A2 cannot access Guard Sweep
    assert client.get("/api/v1/guard-sweep/board", headers={"X-Role": "A1"}).status_code == 403
    assert client.get("/api/v1/guard-sweep/board", headers={"X-Role": "A2"}).status_code == 403

    # A3 gets evening board and marks ELN-43 swept
    b = client.get("/api/v1/guard-sweep/board", params={"mode": "evening"}, headers={"X-Role": "A3"})
    assert b.status_code == 200
    assert b.json()["total"] > 0

    chk = client.post(
        "/api/v1/guard-sweep/check",
        json={"mode": "evening", "room_codes": ["ELN-43"]},
        headers={"X-Role": "A3"},
    )
    assert chk.status_code == 200
    assert chk.json()["swept"] == 1

    # Issue and clear an after-hours pass
    ps = client.post(
        "/api/v1/guard-sweep/passes",
        json={"room_code": "INFO-01", "holder_name": "Hariri Walid", "reason": "Server check", "valid_until": "21:00"},
        headers={"X-Role": "N4"},
    )
    assert ps.status_code == 201
    pid = ps.json()["id"]

    clr = client.post(f"/api/v1/guard-sweep/passes/{pid}/clear", headers={"X-Role": "A3"})
    assert clr.status_code == 200
    assert clr.json()["status"] == "cleared"
