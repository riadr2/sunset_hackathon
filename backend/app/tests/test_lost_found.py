def test_lost_found_create_matches_class_and_returns(client):
    r = client.post(
        "/api/v1/lost-found",
        json={
            "kind": "found",
            "room_code": "ELN-43",
            "category": "notebook",
            "item_name": "Black Algorithms Notebook",
            "description": "Found under front row desk",
        },
        headers={"X-Role": "A1"},
    )
    assert r.status_code == 201
    b = r.json()
    assert b["room_code"] == "ELN-43"
    assert b["status"] == "open"

    # Mark returned
    ret = client.post(
        f"/api/v1/lost-found/{b['id']}/return",
        json={"claimed_by": "Amine B. (L2 Info)"},
        headers={"X-Role": "A1"},
    )
    assert ret.status_code == 200
    assert ret.json()["status"] == "returned"
    assert ret.json()["claimed_by"] == "Amine B. (L2 Info)"
