from unittest.mock import patch

from app.services.ai_campus import reset_ai_rate_limit


def test_ai_campus_info_answers_ubma_history(client):
    reset_ai_rate_limit()
    mocked = {
        "intent": "campus_info",
        "reply": "Badji Mokhtar – Annaba University was founded on April 29, 1975.",
    }
    with patch("app.services.ai_campus._call_qwen_safe", return_value=mocked):
        r = client.post(
            "/api/v1/ai/ask",
            json={"prompt": "What school is this and when was it founded?", "lang": "en"},
            headers={"X-Role": "A1"},
        )
    assert r.status_code == 200
    b = r.json()
    assert b["intent"] == "campus_info"
    assert "1975" in b["reply"]
    assert b["rooms"] == []


def test_ai_action_proposal_and_execution(client):
    reset_ai_rate_limit()
    proposal = {
        "intent": "book_room",
        "reply": "Prepared booking proposal for ELN-43.",
        "action": {
            "name": "book_room",
            "requires_approval": True,
            "payload": {
                "room_code": "ELN-43",
                "date": "2026-12-20",
                "time_from": "14:00",
                "duration_min": 90,
                "motive": "Algorithms Makeup Session",
            },
        },
    }
    with patch("app.services.ai_campus._call_qwen_safe", return_value=proposal):
        r = client.post(
            "/api/v1/ai/ask",
            json={"prompt": "Book ELN-43 on 2026-12-20 at 14:00 for Algorithms", "lang": "en"},
            headers={"X-Role": "A2"},
        )
    assert r.status_code == 200
    assert r.json()["action"]["requires_approval"] is True

    # User clicks Approve & Execute
    exec_res = client.post(
        "/api/v1/ai/execute-action",
        json={"action": r.json()["action"]},
        headers={"X-Role": "A2"},
    )
    assert exec_res.status_code == 200
    b = exec_res.json()
    assert b["success"] is True
    assert b["action"] == "book_room"
    assert b["reservation_id"]
    assert b["qr_token"]


def test_ai_out_of_scope_blocks_coding_and_trivia(client):
    reset_ai_rate_limit()
    mocked = {
        "intent": "out_of_scope",
        "reply": "I only assist with UBMA campus spaces and facilities.",
    }
    with patch("app.services.ai_campus._call_qwen_safe", return_value=mocked):
        r = client.post(
            "/api/v1/ai/ask",
            json={"prompt": "what is c code", "lang": "en"},
            headers={"X-Role": "A1"},
        )
    assert r.status_code == 200
    assert r.json()["intent"] == "out_of_scope"
    assert r.json()["rooms"] == []


def test_ai_greeting_does_not_dump_rooms(client):
    reset_ai_rate_limit()
    with patch("app.services.ai_campus._call_qwen_safe", return_value={}):
        r = client.post(
            "/api/v1/ai/ask",
            json={"prompt": "HELLO", "lang": "en"},
            headers={"X-Role": "A1"},
        )
    assert r.status_code == 200
    b = r.json()
    assert b["intent"] == "chat"
    assert b["rooms"] == []


def test_ai_time_window_excludes_partially_busy_rooms(client):
    from datetime import date, datetime, time, timedelta, timezone
    reset_ai_rate_limit()
    # Find next Sunday and book ELN-43 from 10:30 to 12:00
    today = date.today()
    days_to_sun = (6 - today.weekday()) % 7 or 7
    sun = today + timedelta(days=days_to_sun)
    s = datetime.combine(sun, time(10, 30), tzinfo=timezone.utc)
    e = datetime.combine(sun, time(12, 0), tzinfo=timezone.utc)

    client.post(
        "/api/v1/reservations",
        json={"room_code": "ELN-43", "starts_at": s.isoformat(), "ends_at": e.isoformat(), "usage": "reunion", "effectif": 20, "motive": "Mid-morning conflict"},
        headers={"X-Role": "A2"},
    )

    with patch("app.services.ai_campus._call_qwen_safe", return_value={}):
        r = client.post(
            "/api/v1/ai/ask",
            json={"prompt": "what rooms are free in Sunday between 8am and 11am", "lang": "en"},
            headers={"X-Role": "A2"},
        )
    assert r.status_code == 200
    b = r.json()
    assert b["extracted"]["time_from"] == "08:00"
    assert b["extracted"]["time_to"] == "11:00"
    returned_codes = {rm["code"] for rm in b["rooms"]}
    # ELN-43 is busy at 10:30 inside 08:00-11:00, so it MUST NOT be returned!
    assert "ELN-43" not in returned_codes


def test_ai_group_13_does_not_corrupt_8am_to_11am(client):
    reset_ai_rate_limit()
    with patch("app.services.ai_campus._call_qwen_safe", return_value={}):
        r = client.post(
            "/api/v1/ai/ask",
            json={
                "prompt": "I need to add an additional session to my class of L1 informatique section b group 13. what rooms are free in Sunday between 8am and 11am",
                "lang": "en",
            },
            headers={"X-Role": "A2"},
        )
    assert r.status_code == 200
    b = r.json()
    assert b["extracted"]["time_from"] == "08:00"
    assert b["extracted"]["time_to"] == "11:00"
    assert b["extracted"]["duration_min"] == 180
    assert b["extracted"]["min_capacity"] == 0
    assert b["rooms"][0]["space_type"] in ("td", "tp", "amphi")
    assert not b["rooms"][0]["code"].startswith("LABO-")


def test_ai_capabilities_and_analytics_charts(client):
    reset_ai_rate_limit()
    r_cap = client.post(
        "/api/v1/ai/ask",
        json={"prompt": "What actions can you execute for me?", "lang": "en"},
        headers={"X-Role": "SUP"},
    )
    assert r_cap.status_code == 200
    assert r_cap.json()["intent"] == "capabilities"
    assert "Statistics" in r_cap.json()["reply"]

    for prompt, expected_dim in [
        ("Affiche le graphique des statistiques d'occupation par type de salle", "occupancy_type"),
        ("Graphique des coûts de maintenance par équipement", "maintenance_cost"),
        ("Donne-moi le graphique des heures de pointe du campus", "peak_hours"),
    ]:
        reset_ai_rate_limit()
        r_st = client.post(
            "/api/v1/ai/ask",
            json={"prompt": prompt, "lang": "fr"},
            headers={"X-Role": "A2"},
        )
        assert r_st.status_code == 200
        b = r_st.json()
        assert b["intent"] == "analytics_stats"
        assert b["chart"]["dimension"] == expected_dim
        assert len(b["chart"]["categories"]) > 0
        assert len(b["chart"]["series"][0]["data"]) > 0
