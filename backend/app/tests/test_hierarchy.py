def test_every_room_mapped_in_hierarchy(client):
    rooms = client.get("/api/v1/rooms").json()
    assert len(rooms) >= 210
    for r in rooms:
        assert r["faculty"] in (
            "Faculté de Technologie",
            "Faculté des Sciences",
            "Faculté des Sciences de la Terre",
            "Services Centraux",
        )
        assert r["department"]
        assert r["bloc"]
        assert r["building_code"]


def test_hierarchy_tree_and_cascading_filters(client):
    h = client.get("/api/v1/hierarchy")
    assert h.status_code == 200
    tree = h.json()
    facs = {x["faculty"]: x for x in tree}
    assert "Faculté de Technologie" in facs
    assert "Faculté des Sciences" in facs
    assert "Faculté des Sciences de la Terre" in facs
    assert "Architecture" in facs["Faculté des Sciences de la Terre"]["departments"]

    # Cascading filter by faculty & department
    res = client.get(
        "/api/v1/rooms/search",
        params={"faculty": "Faculté des Sciences", "department": "Biologie"},
    )
    assert res.status_code == 200
    assert res.json()["total"] >= 20
    for rm in res.json()["rooms"]:
        assert rm["faculty"] == "Faculté des Sciences"
