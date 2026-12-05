from datetime import date, timedelta


def test_ap01_availability_external(client):
    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    r = client.get(
        "/api/v1/rooms/ELN-43/availability",
        params={"date_from": tomorrow, "time_from": "09:00"},
    )
    assert r.status_code == 200
    assert r.json()["state"] in ("libre", "occupe", "maintenance")


def test_m7_occupancy_report_and_exports(client):
    r_json = client.get("/api/v1/reports/occupancy")
    assert r_json.status_code == 200
    assert "average_occupancy_pct" in r_json.json()

    r_csv = client.get("/api/v1/reports/occupancy.csv")
    assert r_csv.status_code == 200
    assert "text/csv" in r_csv.headers["content-type"]

    r_pdf = client.get("/api/v1/reports/occupancy.pdf")
    assert r_pdf.status_code == 200
    assert "application/pdf" in r_pdf.headers["content-type"]


def test_m8_patrimoine_report_and_pdf(client):
    r_json = client.get("/api/v1/patrimoine/annual-report")
    assert r_json.status_code == 200
    assert r_json.json()["total_units"] >= 5

    r_pdf = client.get("/api/v1/patrimoine/annual-report.pdf")
    assert r_pdf.status_code == 200
    assert "application/pdf" in r_pdf.headers["content-type"]


def test_n3_settings_priority_rules(client):
    # A1 cannot update rules
    r1 = client.patch(
        "/api/v1/priority-rules/usage_libre",
        json={"rank": 5, "auto_confirm": False},
        headers={"X-Role": "A1"},
    )
    assert r1.status_code == 403

    # N3 can update rules
    r2 = client.patch(
        "/api/v1/priority-rules/usage_libre",
        json={"rank": 5, "auto_confirm": False},
        headers={"X-Role": "N3"},
    )
    assert r2.status_code == 200
    assert r2.json()["auto_confirm"] is False


def test_admin_dashboard_overview(client):
    assert client.get("/api/v1/dashboard/overview", headers={"X-Role": "A1"}).status_code == 403
    r = client.get("/api/v1/dashboard/overview", headers={"X-Role": "N3"})
    assert r.status_code == 200
    b = r.json()
    assert b["rooms_total"] >= 200
    assert len(b["weekly_load"]) == 5
    assert "tickets" in b and "keys_gear" in b and "lab_benches" in b


def test_ap01_plural_availability(client):
    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    r = client.get(
        "/api/v1/availability",
        params={"rooms": "AMPHI-01,LAB-08", "date_from": tomorrow, "time_from": "09:30"},
    )
    assert r.status_code == 200
    res = {x["room_code"]: x["state"] for x in r.json()["results"]}
    assert res["LAB-08"] == "maintenance"
    assert res["AMPHI-01"] in ("libre", "occupe")
