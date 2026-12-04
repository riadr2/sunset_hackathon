def test_keys_gear_checkout_prevents_duplicate_key_and_returns(client):
    # A1 Student cannot access Keys & Gear Desk
    r0 = client.get("/api/v1/keys-gear", headers={"X-Role": "A1"})
    assert r0.status_code == 403

    # A3 checks out room key for J24
    r1 = client.post(
        "/api/v1/keys-gear/checkout",
        json={"room_code": "J24", "item_type": "room_key", "holder_name": "Doghmane N."},
        headers={"X-Role": "A3"},
    )
    assert r1.status_code == 201
    gid = r1.json()["id"]

    # Duplicate checkout of same room key must be blocked with 409
    dup = client.post(
        "/api/v1/keys-gear/checkout",
        json={"room_code": "J24", "item_type": "room_key", "holder_name": "Someone Else"},
        headers={"X-Role": "A3"},
    )
    assert dup.status_code == 409

    # Return key -> succeeds
    ret = client.post(
        f"/api/v1/keys-gear/{gid}/return",
        json={"notes": "All fine"},
        headers={"X-Role": "A3"},
    )
    assert ret.status_code == 200
    assert ret.json()["status"] == "returned"
