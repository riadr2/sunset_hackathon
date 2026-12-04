"""M7 (CA-05 Occupancy Reports + CSV/PDF) & M8 (PA-04 Annual Asset Report)."""
from __future__ import annotations

import csv
import io
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import BuildingUnit, MaintenanceTicket, Reservation, Room
from app.services.search import as_utc


def monthly_occupancy_report(db: Session) -> dict:
    rooms = list(db.execute(select(Room).order_by(Room.code)).scalars())
    reservations = list(
        db.execute(
            select(Reservation).where(Reservation.status.in_(("confirmee", "demandee")))
        ).scalars()
    )

    hours_by_room: dict[str, float] = {r.code: 0.0 for r in rooms}
    bookings_by_room: dict[str, int] = {r.code: 0 for r in rooms}
    peak_hours: dict[int, int] = {h: 0 for h in range(8, 19)}

    for rv in reservations:
        s, e = as_utc(rv.starts_at), as_utc(rv.ends_at)
        dur = max(0.0, (e - s).total_seconds() / 3600.0)
        if rv.room_code in hours_by_room:
            hours_by_room[rv.room_code] += dur
            bookings_by_room[rv.room_code] += 1
        for h in range(s.hour, min(19, e.hour + 1)):
            if h in peak_hours:
                peak_hours[h] += 1

    # Baseline 2 weeks = 12 working days * 10h = 120h capacity per room
    baseline_h = 120.0
    per_room = []
    for r in rooms:
        hrs = round(hours_by_room[r.code], 1)
        rate = round(min(100.0, (hrs / baseline_h) * 100.0), 1)
        per_room.append(
            {
                "code": r.code,
                "name": r.name,
                "building_code": r.building_code,
                "space_type": r.space_type,
                "bookings_count": bookings_by_room[r.code],
                "booked_hours": hrs,
                "occupancy_pct": rate,
                "underutilized": rate < 15.0 and r.status == "disponible",
            }
        )

    underutilized = [x for x in per_room if x["underutilized"]]
    avg_rate = round(sum(x["occupancy_pct"] for x in per_room) / max(1, len(per_room)), 1)
    peak_list = [{"hour": f"{h:02d}:00", "sessions": cnt} for h, cnt in peak_hours.items()]

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "average_occupancy_pct": avg_rate,
        "total_rooms": len(rooms),
        "underutilized_count": len(underutilized),
        "peak_hours": peak_list,
        "rooms": per_room,
    }


def occupancy_csv(report: dict) -> str:
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["Code", "Salle", "Batiment", "Type", "Reservations", "Heures_Occupees", "Taux_%", "Sous_Utilisee"])
    for r in report["rooms"]:
        w.writerow([
            r["code"], r["name"], r["building_code"], r["space_type"],
            r["bookings_count"], r["booked_hours"], r["occupancy_pct"],
            "Oui" if r["underutilized"] else "Non",
        ])
    return buf.getvalue()


def simple_pdf_bytes(title: str, lines: list[str]) -> bytes:
    """Zero-dependency valid PDF 1.4 generator for instant CA-05 & PA-04 exports."""
    def esc(s: str) -> str:
        clean = s.encode("latin-1", "replace").decode("latin-1")
        return clean.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")

    content_lines = ["BT", "/F1 14 Tf", "50 780 Td", f"({esc(title)}) Tj", "/F1 10 Tf", "0 -24 Td"]
    for line in lines[:48]:
        content_lines.append(f"({esc(line)}) Tj")
        content_lines.append("0 -14 Td")
    content_lines.append("ET")
    stream = "\n".join(content_lines).encode("latin-1")

    objs = [
        b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
        b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
        b"3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n",
        f"4 0 obj << /Length {len(stream)} >> stream\n".encode("latin-1") + stream + b"\nendstream endobj\n",
        b"5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
    ]
    out = bytearray(b"%PDF-1.4\n")
    offsets = []
    for obj in objs:
        offsets.append(len(out))
        out.extend(obj)
    xref_pos = len(out)
    out.extend(f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode("latin-1"))
    for off in offsets:
        out.extend(f"{off:010d} 00000 n \n".encode("latin-1"))
    out.extend(f"trailer << /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("latin-1"))
    return bytes(out)


def annual_patrimoine_report(db: Session) -> dict:
    """M8 (PA-04): Annual real-estate diagnosis, priority works, estimated budget."""
    units = list(db.execute(select(BuildingUnit).order_by(BuildingUnit.id)).scalars())
    tickets = list(db.execute(select(MaintenanceTicket)).scalars())
    open_tickets = [t for t in tickets if t.status != "closed"]
    closed_cost = sum(t.final_cost_dzd for t in tickets if t.status == "closed")
    estimated_pending = sum(t.quote_dzd for t in open_tickets) + 150_000 * len([t for t in open_tickets if t.quote_dzd == 0])

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "total_units": len(units),
        "total_surface_m2": sum(u.surface_m2 for u in units if u.unit_type == "batiment"),
        "total_estimated_value_dzd": sum(u.estimated_value_dzd for u in units if u.unit_type == "batiment"),
        "open_tickets_count": len(open_tickets),
        "cumulative_closed_cost_dzd": closed_cost,
        "estimated_priority_budget_dzd": estimated_pending,
        "priority_works": [
            {
                "ticket": t.number,
                "room_code": t.room_code,
                "urgency": t.urgency,
                "description": t.description,
                "estimated_dzd": t.quote_dzd or 150_000,
            }
            for t in sorted(open_tickets, key=lambda x: {"haute": 0, "moyenne": 1, "basse": 2}.get(x.urgency, 3))
        ],
    }
