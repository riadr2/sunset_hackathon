"""Automated verification of the 6-step Imposed Jury Demo Scenario (PDF Page 10)."""
from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone
import sys
import httpx

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000/api/v1"


def login(client: httpx.Client, email: str) -> dict[str, str]:
    r = client.post(f"{BASE}/auth/login", json={"login": email, "password": "sunset-demo"})
    r.raise_for_status()
    return {"Authorization": f"Bearer {r.json()['token']}"}


def main() -> int:
    print(f"=== Verifying 6-Step Imposed Demo Scenario against {BASE} ===")
    d = date.today() + timedelta(days=30)
    s1 = datetime.combine(d, time(9, 30), tzinfo=timezone.utc).isoformat()
    e1 = datetime.combine(d, time(11, 0), tzinfo=timezone.utc).isoformat()
    s2 = datetime.combine(d, time(14, 0), tzinfo=timezone.utc).isoformat()
    e2 = datetime.combine(d, time(15, 30), tzinfo=timezone.utc).isoformat()

    with httpx.Client(timeout=15.0) as c:
        h_a1 = login(c, "etudiant@univ-annaba.dz")
        h_a2 = login(c, "mansouri@univ-annaba.dz")
        h_a3 = login(c, "benali@univ-annaba.dz")

        # 1. Enseignant searches 40 seats + VP (< 300ms) and reserves
        sr = c.get(f"{BASE}/rooms/search", params={"min_capacity": 40, "equipment": "vp", "date_from": d.isoformat(), "time_from": "09:30"})
        sr.raise_for_status()
        assert sr.json()["within_budget"] is True
        room_code = sr.json()["rooms"][0]["code"]
        b_a2 = c.post(f"{BASE}/reservations", json={"room_code": room_code, "starts_at": s1, "ends_at": e1, "usage": "cours_regulier", "effectif": 40, "motive": "Demo Step 1 Cours"}, headers=h_a2)
        assert b_a2.status_code == 201
        print(f"[1/6] OK — Teacher booked {room_code} (SQL {sr.json()['query_ms']} ms)")

        # 2. Etudiant tries same slot and gets 3 alternatives
        b_a1 = c.post(f"{BASE}/reservations", json={"room_code": room_code, "starts_at": s1, "ends_at": e1, "usage": "usage_libre", "effectif": 20, "motive": "Demo Step 2 Groupe"}, headers=h_a1)
        assert b_a1.status_code == 409
        alts = b_a1.json()["detail"]["alternatives"]
        assert len(alts) >= 3
        print(f"[2/6] OK — Student blocked (409) & received {len(alts)} alternatives: {[a['room_code'] for a in alts]}")

        # 3. Reunion booked -> Examen triggers arbitration -> A3 confirms & displaces
        r_reu = c.post(f"{BASE}/reservations", json={"room_code": "ELN-43", "starts_at": s2, "ends_at": e2, "usage": "reunion", "effectif": 18, "motive": "Demo Step 3 Reunion"}, headers=h_a1)
        assert r_reu.status_code == 201
        r_ex = c.post(f"{BASE}/reservations", json={"room_code": "ELN-43", "starts_at": s2, "ends_at": e2, "usage": "examen", "effectif": 30, "motive": "Demo Step 3 Examen"}, headers=h_a2)
        assert r_ex.status_code == 201 and r_ex.json()["status"] == "arbitrage"
        dec = c.post(f"{BASE}/reservations/{r_ex.json()['id']}/decision", json={"decision": "confirmee", "motif": "Priorite examen"}, headers=h_a3)
        assert dec.status_code == 200 and dec.json()["status"] == "confirmee"
        print("[3/6] OK — Exam triggered arbitration & displaced reunion")

        # 4. SSE endpoint reachable
        with c.stream("GET", f"{BASE}/events") as stream:
            first_line = next(stream.iter_lines())
            assert "connected" in first_line
        print("[4/6] OK — SSE live calendar stream connected")

        # 5. Student declares AC breakdown -> A3 plans -> room enters maintenance -> impacted alert -> close
        c.post(f"{BASE}/reservations", json={"room_code": "J24", "starts_at": s2, "ends_at": e2, "usage": "reunion", "effectif": 15, "motive": "Session avant panne"}, headers=h_a2)
        tk = c.post(f"{BASE}/tickets", json={"room_code": "J24", "equipment": "clim", "description": "Climatisation HS", "urgency": "haute"}, headers=h_a1)
        assert tk.status_code == 201
        tnum = tk.json()["number"]
        pl = c.post(f"{BASE}/tickets/{tnum}/plan", json={"planned_for": s2, "provider": "SARL CLIM", "quote_dzd": 45000, "duration_hours": 3, "validate_r7_mgx": True}, headers=h_a3)
        assert pl.status_code == 200 and len(pl.json()["impacted_reservations"]) >= 1
        assert c.get(f"{BASE}/rooms/J24").json()["status"] == "maintenance"
        c.post(f"{BASE}/tickets/{tnum}/close", json={"final_cost_dzd": 45000, "note": "OK"}, headers=h_a3)
        assert c.get(f"{BASE}/rooms/J24").json()["status"] == "disponible"
        print(f"[5/6] OK — Ticket {tnum} locked J24, flagged impacted booking, and reopened cleanly")

        # 6. R2 availability API
        av = c.get(f"{BASE}/rooms/{room_code}/availability", params={"date_from": d.isoformat(), "time_from": "09:30"})
        assert av.status_code == 200 and av.json()["state"] == "occupe"
        print(f"[6/6] OK — AP-01 availability returned '{av.json()['state']}' for {room_code}")

    print("\nALL 6 DEMO STEPS VERIFIED!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
