from datetime import date, timedelta


def test_global_university_exam_solver_all_24_departments_and_both_weeks(client):
    next_sun = date.today() + timedelta(days=((6 - date.today().weekday()) % 7) + 28)

    rooms_list = client.get("/api/v1/rooms").json()
    amphi_codes = {r["code"] for r in rooms_list if r["space_type"] == "amphi"}

    r = client.post(
        "/api/v1/exams/solve-all",
        json={"week1_start": next_sun.isoformat()},
    )
    assert r.status_code == 200
    body = r.json()
    assert body["cohorts_solved"] >= 25

    used_amphi_slots = set()
    used_teacher_slots = set()

    for cohort in body["cohorts"]:
        weeks_seen = set()
        in_person_dates = []
        for slot in cohort["schedule"]:
            if slot["mode"] == "online_remote":
                assert slot["week"] == 0
                assert slot["rooms"] == ["ONLINE"]
                continue

            weeks_seen.add(slot["week"])
            assert all(rm in amphi_codes for rm in slot["rooms"])

            for rm in slot["rooms"]:
                key = (rm, slot["starts_at"])
                assert key not in used_amphi_slots
                used_amphi_slots.add(key)

            if slot["teacher"]:
                tkey = (slot["teacher"], slot["starts_at"])
                assert tkey not in used_teacher_slots
                used_teacher_slots.add(tkey)

            if slot["mode"] == "in_person":
                in_person_dates.append(date.fromisoformat(slot["date"]))

        assert 1 in weeks_seen and 2 in weeks_seen
        in_person_dates.sort()
        for i in range(1, len(in_person_dates)):
            assert (in_person_dates[i] - in_person_dates[i - 1]).days >= 2


def test_solve_all_on_already_published_week(client):
    props = client.get("/api/v1/exams/proposals").json()
    assert len(props) >= 25
    same_week = props[0]["week1_start"]
    r = client.post("/api/v1/exams/solve-all", json={"week1_start": same_week})
    assert r.status_code == 200
    assert r.json()["cohorts_solved"] >= 25
