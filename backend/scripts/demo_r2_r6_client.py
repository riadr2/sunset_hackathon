"""Client de test autonome simulant R2 (EDT) et R6 (Manifestations) — M5 (AP-01, AP-02, W3)."""
from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone
import sys
import uuid
import httpx

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000/api/v1"


def main() -> int:
    print(f"=== Client de test R2 (EDT) & R6 (Manifestations) -> {BASE} ===")
    with httpx.Client(timeout=15.0) as client:
        r2_login = client.post(f"{BASE}/auth/login", json={"login": "deptinfo@univ-annaba.dz", "password": "sunset-demo"})
        r2_login.raise_for_status()
        r2_headers = {"Authorization": f"Bearer {r2_login.json()['token']}"}

        target_day = (date.today() + timedelta(days=14)).isoformat()
        print(f"\n[1] AP-01 Disponibilite multi-salles le {target_day} a 09:30 :")
        av = client.get(f"{BASE}/availability", params={"rooms": "AMPHI-01,ELN-43,LAB-08", "date_from": target_day, "time_from": "09:30"})
        av.raise_for_status()
        for item in av.json()["results"]:
            print(f"    - {item['room_code']:10s} -> {item['state']}")

        d_obj = date.fromisoformat(target_day)
        s = datetime.combine(d_obj, time(10, 0), tzinfo=timezone.utc).isoformat()
        e = datetime.combine(d_obj, time(11, 30), tzinfo=timezone.utc).isoformat()
        idem_key = f"r2-edt-{uuid.uuid4().hex[:8]}"
        print("\n[2] AP-02 Reservation R2 avec Idempotency-Key...")
        b1 = client.post(
            f"{BASE}/reservations",
            json={"room_code": "ELN-43", "starts_at": s, "ends_at": e, "usage": "cours_regulier", "effectif": 35, "motive": "Cours R2 EDT", "source": "R2"},
            headers={**r2_headers, "Idempotency-Key": idem_key},
        )
        print(f"    HTTP {b1.status_code} -> reservation #{b1.json().get('id')} ({b1.json().get('status')})")

        b1_retry = client.post(
            f"{BASE}/reservations",
            json={"room_code": "ELN-43", "starts_at": s, "ends_at": e, "usage": "cours_regulier", "effectif": 35, "motive": "Cours R2 EDT", "source": "R2"},
            headers={**r2_headers, "Idempotency-Key": idem_key},
        )
        assert b1_retry.json()["id"] == b1.json()["id"]
        print(f"    Retry idempotent -> meme ID #{b1_retry.json()['id']}")

        print("\n[3] AP-02 Client R6 tente le meme creneau...")
        r6 = client.post(
            f"{BASE}/reservations",
            json={"room_code": "ELN-43", "starts_at": s, "ends_at": e, "usage": "evenement", "effectif": 30, "motive": "Colloque R6", "source": "R6"},
            headers=r2_headers,
        )
        print(f"    HTTP {r6.status_code} -> {r6.json()['detail']['message']}")
        print(f"    Alternatives : {[a['room_code'] for a in r6.json()['detail'].get('alternatives', [])]}")

        print("\n[4] W3 / RE-07 Serie hebdomadaire depuis R2...")
        s_ser = datetime.combine(d_obj + timedelta(days=21), time(14, 0), tzinfo=timezone.utc).isoformat()
        e_ser = datetime.combine(d_obj + timedelta(days=21), time(15, 30), tzinfo=timezone.utc).isoformat()
        ser = client.post(
            f"{BASE}/reservations/series",
            json={"room_code": "J24", "starts_at": s_ser, "ends_at": e_ser, "weeks": 4, "usage": "cours_regulier", "effectif": 30, "motive": "Serie EDT R2", "source": "R2"},
            headers=r2_headers,
        )
        ser.raise_for_status()
        sb = ser.json()
        print(f"    Serie {sb['series_id']} : {len(sb['created'])} creees, {len(sb['conflicts'])} conflit(s)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
