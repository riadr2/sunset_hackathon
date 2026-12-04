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
