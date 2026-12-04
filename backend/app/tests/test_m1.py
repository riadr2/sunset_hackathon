from datetime import date, timedelta

API_SEARCH = "/api/v1/rooms/search"


def test_search_all_ubma_rooms(client):
    r = client.get(API_SEARCH)
    assert r.status_code == 200
    body = r.json()
    assert body["total"] >= 200
    assert body["within_budget"] is True
    assert body["query_ms"] < 300


def test_search_latency_header_present(client):
    r = client.get(API_SEARCH)
    assert "x-query-time-ms" in {k.lower(): v for k, v in r.headers.items()}
    ms = float(r.headers["x-query-time-ms"])
    assert ms < 300


def test_filter_type_and_capacity(client):
    r = client.get(API_SEARCH, params={"types": "amphi", "min_capacity": 150, "include_all": True})
    assert r.status_code == 200
    codes = {rm["code"] for rm in r.json()["rooms"]}
    assert "AMPHI-01" in codes
    assert "AMPHI-02" in codes
    assert "AMPHI-03" in codes


def test_filter_equipment_pmr(client):
    r = client.get(API_SEARCH, params={"equipment": "pmr"})
    assert r.status_code == 200
    for rm in r.json()["rooms"]:
        assert rm["equipment"]["pmr"] is True


def test_free_slot_excludes_busy_and_maintenance(client):
    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    r = client.get(API_SEARCH, params={"date_from": tomorrow, "time_from": "10:00"})
    assert r.status_code == 200
    for rm in r.json()["rooms"]:
        assert rm["status"] == "disponible"
        assert rm["slot_state"] == "libre"


def test_door_page_kiosk(client):
    r = client.get("/api/v1/salles/ELN-43/porte")
    assert r.status_code == 200
    b = r.json()
    assert b["code"] == "ELN-43"
    assert b["now_state"] in ("libre", "occupe", "maintenance")
    assert "next_free_from" in b


def test_room_rbac_permissions(client):
    new_rm = {
        "code": "TD-TEST1",
        "name": "Salle Test RBAC",
        "space_type": "td_tp",
        "building_code": "BLOC-A",
        "floor": 1,
        "capacity_nom": 30,
        "capacity_max": 35,
        "equipment": {"vp": True},
        "department": "Département Informatique",
        "manager": "Mme L. Benali",
    }
    # A1 student forbidden
    r1 = client.post("/api/v1/rooms", json=new_rm, headers={"X-Role": "A1"})
    assert r1.status_code == 403

    # A2 teacher forbidden
    r2 = client.post("/api/v1/rooms", json=new_rm, headers={"X-Role": "A2"})
    assert r2.status_code == 403

    # A3 ATS agent authorized
    r3 = client.post("/api/v1/rooms", json=new_rm, headers={"X-Role": "A3"})
    assert r3.status_code == 201
