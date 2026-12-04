"""Energy Use & Schedule-Driven Waste Analysis API (Lighting, Heating, & Lab PCs)."""
from datetime import datetime, time, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import Actor, require_actor
from app.core.security import can_manage_maintenance
from app.db.session import get_db
from app.models import BuildingUnit, GuardSweepLog, Reservation, Room
from app.services.booking import add_audit
from app.services.search import as_utc

router = APIRouter(prefix="/energy", tags=["energy"])


class PowerOffIn(BaseModel):
    room_codes: list[str]
    note: str = "Lights & equipment powered off"


@router.get("/overview")
def energy_overview(
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_maintenance(actor.role):
        raise HTTPException(403, "Energy Use is restricted to campus staff and administration")

    now = datetime.now(timezone.utc)
    # Pick next active teaching week window for realistic idle-gap calculation
    ref_day = now.date()
    while ref_day.weekday() in (4, 5):
        ref_day += timedelta(days=1)
    day_start = datetime.combine(ref_day, time(0, 0), tzinfo=timezone.utc)
    day_end = day_start + timedelta(days=1)
    today_iso = now.date().isoformat()

    buildings = list(
        db.execute(
            select(BuildingUnit)
            .where(BuildingUnit.unit_type == "batiment")
            .order_by(BuildingUnit.code)
        ).scalars()
    )
    rooms = list(db.execute(select(Room)).scalars())
    res_day = list(
        db.execute(
            select(Reservation).where(
                Reservation.status.in_(("confirmee", "demandee")),
                Reservation.starts_at < day_end,
                Reservation.ends_at > day_start,
            )
        ).scalars()
    )
    swept_today = {
        s.room_code
        for s in db.execute(
            select(GuardSweepLog).where(
                GuardSweepLog.sweep_date == today_iso,
                GuardSweepLog.mode == "evening",
            )
        ).scalars()
    }

    by_room: dict[str, list[Reservation]] = {}
    for rv in res_day:
        by_room.setdefault(rv.room_code, []).append(rv)

    idle_alerts = []
    building_rows = []
    total_daily_kwh = 0.0
    total_saveable_kwh = 0.0

    for b in buildings:
        b_rooms = [r for r in rooms if r.building_code == b.code]
        area_m2 = sum(max(30, r.surface_m2) for r in b_rooms) or 100
        active_hours = 0.0
        idle_gap_hours = 0.0
        used_rooms_count = 0

        for rm in b_rooms:
            sess = sorted(by_room.get(rm.code, []), key=lambda x: as_utc(x.starts_at))
            if not sess:
                continue
            used_rooms_count += 1
            rm_active = sum(
                max(0.5, (as_utc(x.ends_at) - as_utc(x.starts_at)).total_seconds() / 3600.0)
                for x in sess
            )
            active_hours += rm_active

            # Check empty gaps >= 1.5h between first and last class in the same room
            span_h = (as_utc(sess[-1].ends_at) - as_utc(sess[0].starts_at)).total_seconds() / 3600.0
            gap_h = round(max(0.0, span_h - rm_active), 1)
            if gap_h >= 1.5 and rm.code not in swept_today:
                idle_gap_hours += gap_h
                # Lighting + winter heating + projector/lab standby ~ 2.4 kW (lab) or 1.4 kW (classroom)
                kw_rate = 2.6 if rm.space_type == "labo" else 1.4
                est_waste = round(gap_h * kw_rate, 1)
                idle_alerts.append(
                    {
                        "room_code": rm.code,
                        "building_code": rm.building_code,
                        "department": rm.department,
                        "space_type": rm.space_type,
                        "gap_hours": gap_h,
                        "first_start": as_utc(sess[0].starts_at).strftime("%H:%M"),
                        "last_end": as_utc(sess[-1].ends_at).strftime("%H:%M"),
                        "est_waste_kwh": est_waste,
                        "powered_off": rm.code in swept_today,
                    }
                )

        # Estimate daily lighting + heating + equipment kWh (approx 0.045 kWh/m2 active + 0.025 kWh/m2 idle)
        active_kwh = round((active_hours * 1.8) + (area_m2 * 0.03), 1)
        waste_kwh = round(idle_gap_hours * 1.6, 1)
        util_pct = round((used_rooms_count / max(1, len(b_rooms))) * 100.0, 1)
        intensity = round((active_kwh + waste_kwh) / area_m2 * 100.0, 2)  # kWh per 100 m2

        total_daily_kwh += active_kwh + waste_kwh
        total_saveable_kwh += waste_kwh

        building_rows.append(
            {
                "code": b.code,
                "name": b.name,
                "rooms_count": len(b_rooms),
                "used_rooms_count": used_rooms_count,
                "utilization_pct": util_pct,
                "area_m2": area_m2,
                "daily_kwh": round(active_kwh + waste_kwh, 1),
                "saveable_kwh": waste_kwh,
                "intensity_per_100m2": intensity,
                "consolidation_candidate": 0 < util_pct < 25.0,
            }
        )

    idle_alerts.sort(key=lambda x: x["est_waste_kwh"], reverse=True)
    building_rows.sort(key=lambda x: x["daily_kwh"], reverse=True)

    # Approximate Sonelgaz institutional tariff ~ 4.2 DA/kWh
    est_monthly_dzd_saved = int(round(total_saveable_kwh * 22 * 4.2))

    hourly_curve = []
    for h in range(8, 19):
        slot_t = datetime.combine(ref_day, time(h, 30), tzinfo=timezone.utc)
        active_cnt = sum(
            1 for rv in res_day if as_utc(rv.starts_at) <= slot_t < as_utc(rv.ends_at)
        )
        # Estimate lighting + heating + lab load active at hour h vs idle gap load
        active_kw = round(active_cnt * 1.9 + 18.0, 1)
        idle_kw = round(max(2.0, (len(idle_alerts) * 0.6) if h in (12, 13, 17, 18) else (len(idle_alerts) * 0.25)), 1)
        hourly_curve.append({"hour": f"{h:02d}:00", "active_kw": active_kw, "idle_kw": idle_kw})

    return {
        "reference_date": ref_day.isoformat(),
        "total_daily_kwh": round(total_daily_kwh, 1),
        "saveable_daily_kwh": round(total_saveable_kwh, 1),
        "est_monthly_dzd_saved": est_monthly_dzd_saved,
        "idle_alerts": idle_alerts[:40],
        "buildings": building_rows,
        "hourly_curve": hourly_curve,
    }


@router.post("/power-off")
def log_power_off(
    payload: PowerOffIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_maintenance(actor.role):
        raise HTTPException(403, "Only campus staff and administration can log power-off actions")
    today_iso = datetime.now(timezone.utc).date().isoformat()
    now = datetime.now(timezone.utc)
    count = 0

    for code in payload.room_codes:
        rm = db.execute(select(Room).where(Room.code == code)).scalar_one_or_none()
        if not rm:
            continue
        existing = db.execute(
            select(GuardSweepLog).where(
                GuardSweepLog.sweep_date == today_iso,
                GuardSweepLog.mode == "evening",
                GuardSweepLog.room_code == code,
            )
        ).scalar_one_or_none()
        if not existing:
            db.add(
                GuardSweepLog(
                    sweep_date=today_iso,
                    mode="evening",
                    room_code=code,
                    building_code=rm.building_code,
                    swept_by=actor.name,
                    swept_at=now,
                    note=payload.note,
                )
            )
            count += 1

    add_audit(db, actor.login, actor.role.value, "energy.power_off", "energy", today_iso, f"{count} room(s) powered down")
    db.commit()
    return {"powered_off": count}
