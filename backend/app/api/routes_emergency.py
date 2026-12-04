"""Emergency & Evacuation Radar API (Live Headcounts, PMR Exits, & Drill Broadcast)."""
from datetime import datetime, time, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import Actor, optional_actor, require_actor
from app.core.security import can_manage_maintenance
from app.db.session import get_db
from app.models import AfterHoursPass, BuildingUnit, Reservation, Room
from app.services.booking import add_audit
from app.services.search import as_utc

router = APIRouter(prefix="/emergency", tags=["emergency"])

# Process-local drill banner state (for instant live campus demo)
_DRILL_STATE = {
    "active": False,
    "kind": "drill",  # drill | emergency
    "message": "",
    "started_by": "",
    "started_at": None,
}

ASSEMBLY_POINTS = {
    "AMPHI": "Esplanade Rectorat UBMA",
    "BLOC-A": "Cour Faculté de Technologie",
    "BLOC-B": "Cour Faculté de Technologie",
    "BLOC-C": "Cour Faculté de Technologie",
    "BLOC-D": "Cour Faculté de Technologie",
    "BLOC-ELN": "Esplanade Rectorat UBMA",
    "BLOC-H": "Cour Faculté de Technologie",
    "BLOC-J": "Esplanade Rectorat UBMA",
    "BLOC-G": "Terrain Omnisports Sidi Amar",
    "BLOC-SCI": "Parvis Bibliothèque Centrale (19 Mai)",
    "BLOC-I": "Esplanade Centrale (Sciences)",
    "BLOC-K": "Parvis Bibliothèque Centrale (19 Mai)",
    "BLOC-MI": "Esplanade Centrale (Sciences)",
    "BLOC-S": "Parvis Bibliothèque Centrale (19 Mai)",
    "BLOC-SNV": "Parvis Bibliothèque Centrale (19 Mai)",
    "LAB": "Cour Faculté de Technologie",
}


class DrillIn(BaseModel):
    active: bool
    kind: str = "drill"
    message: str = "Evacuation drill in progress — proceed calmly to your building assembly point."


@router.get("/status")
def emergency_status(
    snapshot: str = "now",  # now | peak
    db: Session = Depends(get_db),
    actor: Actor = Depends(optional_actor),
):
    now = datetime.now(timezone.utc)
    if snapshot == "peak":
        # Pick next teaching day (Sunday-Thursday) at 10:00 UTC for evacuation capacity planning
        ref_date = now.date()
        while ref_date.weekday() in (4, 5):
            ref_date += timedelta(days=1)
        ref_time = datetime.combine(ref_date, time(10, 0), tzinfo=timezone.utc)
    else:
        ref_time = now

    buildings = list(
        db.execute(
            select(BuildingUnit)
            .where(BuildingUnit.unit_type == "batiment")
            .order_by(BuildingUnit.code)
        ).scalars()
    )
    rooms = list(db.execute(select(Room)).scalars())
    room_map = {r.code: r for r in rooms}

    active_res = list(
        db.execute(
            select(Reservation).where(
                Reservation.status.in_(("confirmee", "demandee")),
                Reservation.starts_at <= ref_time,
                Reservation.ends_at > ref_time,
            )
        ).scalars()
    )

    today_iso = ref_time.date().isoformat()
    active_passes = list(
        db.execute(
            select(AfterHoursPass).where(
                AfterHoursPass.pass_date == today_iso,
                AfterHoursPass.status == "active",
            )
        ).scalars()
    )

    bld_stats = []
    total_people = 0
    for b in buildings:
        b_rooms = [r for r in rooms if r.building_code == b.code]
        pmr_rooms = [r.code for r in b_rooms if r.equip_pmr]
        b_res = [rv for rv in active_res if room_map.get(rv.room_code) and room_map[rv.room_code].building_code == b.code]
        b_passes = [p for p in active_passes if room_map.get(p.room_code) and room_map[p.room_code].building_code == b.code]

        headcount = sum(rv.effectif for rv in b_res) + (len(b_passes) * 5 if snapshot == "now" else 0)
        total_people += headcount
        occupied_codes = sorted({rv.room_code for rv in b_res} | ({p.room_code for p in b_passes} if snapshot == "now" else set()))

        bld_stats.append(
            {
                "code": b.code,
                "name": b.name,
                "floors": b.floors,
                "assembly_point": ASSEMBLY_POINTS.get(b.code, "Esplanade Centrale UBMA"),
                "headcount": headcount,
                "active_rooms": len(occupied_codes),
                "occupied_codes": occupied_codes[:8],
                "total_rooms": len(b_rooms),
                "pmr_rooms": pmr_rooms,
            }
        )

    return {
        "snapshot": snapshot,
        "reference_time": ref_time.isoformat(),
        "total_headcount": total_people,
        "drill": _DRILL_STATE,
        "buildings": bld_stats,
    }


@router.post("/alert")
def toggle_emergency_alert(
    payload: DrillIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_maintenance(actor.role):
        raise HTTPException(403, "Only campus staff and administration can manage emergency alerts")
    _DRILL_STATE["active"] = payload.active
    _DRILL_STATE["kind"] = payload.kind
    _DRILL_STATE["message"] = payload.message.strip() if payload.active else ""
    _DRILL_STATE["started_by"] = actor.name if payload.active else ""
    _DRILL_STATE["started_at"] = datetime.now(timezone.utc).isoformat() if payload.active else None

    add_audit(
        db, actor.login, actor.role.value,
        "emergency.alert_on" if payload.active else "emergency.alert_off",
        "emergency", "campus", _DRILL_STATE["message"] or "Cleared",
    )
    db.commit()
    return _DRILL_STATE
