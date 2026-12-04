def test_facilities_patrimony_crud_and_rbac(client):
    for kind in ("restaurant", "library", "sports"):
        r = client.get(f"/api/v1/facilities/{kind}")
        assert r.status_code == 200
        b = r.json()
        assert b["total_assets"] >= 5
        assert b["total_asset_value_dzd"] > 0

    # A1 / A2 cannot modify patrimony
    assert client.post(
        "/api/v1/facilities/restaurant/assets",
        json={"zone_name": "Kitchen", "asset_name": "Prep Table", "quantity": 2},
        headers={"X-Role": "A1"},
    ).status_code == 403

    # A3 adds, updates condition, and deletes an asset cleanly
    cr = client.post(
        "/api/v1/facilities/sports/assets",
        json={"zone_name": "Outdoor Turf Pitch", "asset_name": "Handball Nets", "category": "Equipment", "quantity": 4, "estimated_value_dzd": 120000},
        headers={"X-Role": "A3"},
    )
    assert cr.status_code == 201
    aid = cr.json()["id"]

    up = client.patch(
        f"/api/v1/facilities/assets/{aid}",
        json={"condition": "faulty", "notes": "Mesh torn"},
        headers={"X-Role": "A3"},
    )
    assert up.status_code == 200
    assert up.json()["condition"] == "faulty"

    dl = client.delete(f"/api/v1/facilities/assets/{aid}", headers={"X-Role": "A3"})
    assert dl.status_code == 200
