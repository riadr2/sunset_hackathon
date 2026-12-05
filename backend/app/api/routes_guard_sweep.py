"""Guard Sweep API: Morning Unlock, Evening AC/Lights Shutdown, & After-Hours Clearances."""
from datetime import datetime, time, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import Actor, require_actor
from app.core.security import Role
from app.db.session import get_db
from app.models import AfterHoursPass, GearCustody, GuardSweepLog, Reservation, Room
from app.services.booking import add_audit
from app.services.search import as_utc

router = APIRouter(prefix="/guard-sweep", tags=["guard-sweep"])
ALLOWED_ROLES = {Role.A3, Role.N1, Role.N2, Role.N3, Role.N4, Role.W1, Role.SUP}
SWEEP_EXECUTORS = {Role.A3, Role.W1, Role.SUP}


class SweepCheckIn(BaseModel):
    mode: Literal["morning", "evening"]
    room_codes: list[str] = Field(min_length=1)
    note: str = ""


class PassIn(BaseModel):
    room_code: str
    holder_name: str = Field(min_length=2, max_length=120)
    reason: str = Field(min_length=3, max_length=200)
    valid_until: str = "20:30"


def _guard_check_role(actor: Actor) -> None:
    if actor.role not in ALLOWED_ROLES:
        raise HTTPException(403, "Guard Sweep is restricted to staff, lab directors, and administration")


@router.get("/board")
def get_sweep_board(
    mode: Literal["morning", "evening"] = "evening",
    building: str = "",
    show_all: bool = False,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    _guard_check_role(actor)
    now = datetime.now(timezone.utc)
    today_date = now.date()
    today_iso = today_date.isoformat()
    day_start = datetime.combine(today_date, time(0, 0), tzinfo=timezone.utc)
    day_end = day_start + timedelta(days=1)

    stmt = select(Room).order_by(Room.building_code, Room.code)
    if building:
        stmt = stmt.where(Room.building_code == building)
    rooms = list(db.execute(stmt).scalars())

    # Today's reservations for last_session_end
    res_rows = list(
        db.execute(
            select(Reservation).where(
                Reservation.status.in_(("confirmee", "demandee")),
                Reservation.starts_at < day_end,
                Reservation.ends_at > day_start,
            )
        ).scalars()
    )
    sessions_by_room: dict[str, list[Reservation]] = {}
    for rv in res_rows:
        sessions_by_room.setdefault(rv.room_code, []).append(rv)

    # Active keys still out in Keys & Gear Desk
    keys_out = {
        g.room_code: g.holder_name
        for g in db.execute(
            select(GearCustody).where(
                GearCustody.item_type == "room_key",
                GearCustody.status == "checked_out",
            )
        ).scalars()
    }

    # Active after-hours passes today
    passes_today = {
        p.room_code: p
        for p in db.execute(
            select(AfterHoursPass).where(
                AfterHoursPass.pass_date == today_iso,
                AfterHoursPass.status == "active",
            )
        ).scalars()
    }

    # Today's completed sweep logs
    swept_logs = {
        s.room_code: s
        for s in db.execute(
            select(GuardSweepLog).where(
                GuardSweepLog.sweep_date == today_iso,
                GuardSweepLog.mode == mode,
            )
        ).scalars()
    }

    items = []
    for rm in rooms:
        sess = sorted(sessions_by_room.get(rm.code, []), key=lambda x: as_utc(x.ends_at))
        last_end = as_utc(sess[-1].ends_at).strftime("%H:%M") if sess else None
        first_start = as_utc(sess[0].starts_at).strftime("%H:%M") if sess else None
        pass_obj = passes_today.get(rm.code)
        sweep_obj = swept_logs.get(rm.code)

        has_activity = bool(sess or pass_obj or keys_out.get(rm.code) or sweep_obj)
        # Keep board focused on active rooms (sessions today, keys out, passes, swept) unless user filters or toggles show_all
        if not show_all and not building:
            # On weekends (0 classes across campus), show rooms with passes/keys/swept + key central amphis & computer labs
            if not has_activity and rm.space_type not in ("amphi",) and not rm.code.startswith(("INFO-", "ELN-")):
                continue

        items.append(
            {
                "room_code": rm.code,
                "building_code": rm.building_code,
                "department": rm.department,
                "floor": rm.floor,
                "sessions_today": len(sess),
                "first_start": first_start,
                "last_end": last_end,
                "key_held_by": keys_out.get(rm.code),
                "after_hours_until": pass_obj.valid_until if pass_obj else None,
                "after_hours_holder": pass_obj.holder_name if pass_obj else None,
                "swept": sweep_obj is not None,
                "swept_at": as_utc(sweep_obj.swept_at).isoformat() if sweep_obj else None,
                "swept_by": sweep_obj.swept_by if sweep_obj else None,
            }
        )

    # Stable sort: rooms with sessions/passes/keys first, then alphabetically (never jump on click!)
    items.sort(key=lambda x: (-(x["sessions_today"] > 0), -(x["after_hours_until"] is not None), x["room_code"]))
    return {
        "date": today_iso,
        "mode": mode,
        "total": len(items),
        "swept_count": sum(1 for x in items if x["swept"]),
        "items": items,
    }


@router.post("/check")
def mark_rooms_swept(
    payload: SweepCheckIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if actor.role not in SWEEP_EXECUTORS:
        raise HTTPException(403, "Only campus guard/staff (A3, W1, SUP) can mark rooms swept")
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
                GuardSweepLog.mode == payload.mode,
                GuardSweepLog.room_code == code,
            )
        ).scalar_one_or_none()
        if not existing:
            db.add(
                GuardSweepLog(
                    sweep_date=today_iso,
                    mode=payload.mode,
                    room_code=code,
                    building_code=rm.building_code,
                    swept_by=actor.name,
                    swept_at=now,
                    note=payload.note.strip(),
                )
            )
            count += 1

    add_audit(db, actor.login, actor.role.value, f"guard.{payload.mode}_sweep", "guard_sweep", today_iso, f"{count} room(s) swept")
    db.commit()
    return {"swept": count, "date": today_iso, "mode": payload.mode}



@router.post("/uncheck")
def unmark_room_swept(
    payload: SweepCheckIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    _guard_check_role(actor)
    today_iso = datetime.now(timezone.utc).date().isoformat()
    removed = 0
    for code in payload.room_codes:
        row = db.execute(
            select(GuardSweepLog).where(
                GuardSweepLog.sweep_date == today_iso,
                GuardSweepLog.mode == payload.mode,
                GuardSweepLog.room_code == code,
            )
        ).scalar_one_or_none()
        if row:
            db.delete(row)
            removed += 1
    db.commit()
    return {"removed": removed}


@router.get("/passes")
def list_passes(
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    _guard_check_role(actor)
    rows = list(db.execute(select(AfterHoursPass).order_by(AfterHoursPass.created_at.desc())).scalars())
    return [
        {
            "id": p.id,
            "room_code": p.room_code,
            "holder_name": p.holder_name,
            "reason": p.reason,
            "pass_date": p.pass_date,
            "valid_until": p.valid_until,
            "status": p.status,
            "issued_by": p.issued_by,
        }
        for p in rows
    ]


@router.post("/passes", status_code=201)
def create_pass(
    payload: PassIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    _guard_check_role(actor)
    rm = db.execute(select(Room).where(Room.code == payload.room_code)).scalar_one_or_none()
    if not rm:
        raise HTTPException(404, f"Room {payload.room_code} not found")
    today_iso = datetime.now(timezone.utc).date().isoformat()
    p = AfterHoursPass(
        room_code=rm.code,
        holder_name=payload.holder_name.strip(),
        reason=payload.reason.strip(),
        pass_date=today_iso,
        valid_until=payload.valid_until,
        status="active",
        issued_by=actor.name,
    )
    db.add(p)
    add_audit(db, actor.login, actor.role.value, "guard.pass_issued", "after_hours_pass", rm.code, f"{p.holder_name} until {p.valid_until}")
    db.commit()
    db.refresh(p)
    return {
        "id": p.id,
        "room_code": p.room_code,
        "holder_name": p.holder_name,
        "reason": p.reason,
        "pass_date": p.pass_date,
        "valid_until": p.valid_until,
        "status": p.status,
        "issued_by": p.issued_by,
    }


@router.post("/passes/{pass_id}/clear")
def clear_pass(
    pass_id: int,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    _guard_check_role(actor)
    p = db.get(AfterHoursPass, pass_id)
    if not p:
        raise HTTPException(404, "Pass not found")
    p.status = "cleared"
    add_audit(db, actor.login, actor.role.value, "guard.pass_cleared", "after_hours_pass", p.room_code, f"{p.holder_name} exited")
    db.commit()
    return {"id": p.id, "status": "cleared"}
