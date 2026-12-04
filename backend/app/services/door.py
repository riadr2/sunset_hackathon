"""Public Classroom Door Kiosk service (/salles/{code}/porte)."""
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Reservation, Room
from app.services.search import EQ_KEYS, TYPE_LABELS, as_utc, floor_label

BLOCKING = ("demandee", "confirmee")


def door_info(db: Session, code: str) -> dict | None:
    room = db.execute(select(Room).where(Room.code == code)).scalar_one_or_none()
    if not room:
        return None

    now = datetime.now(timezone.utc).replace(microsecond=0)
    day_start = now.replace(hour=0, minute=0, second=0)
    horizon = day_start + timedelta(days=2)

    sessions = list(
        db.execute(
            select(Reservation)
            .where(
                Reservation.room_code == code,
                Reservation.status.in_(BLOCKING),
                Reservation.ends_at > day_start,
                Reservation.starts_at < horizon,
            )
            .order_by(Reservation.starts_at)
        ).scalars()
    )

    current = None
    for s in sessions:
        if as_utc(s.starts_at) <= now < as_utc(s.ends_at):
            current = s
            break

    def _sess(s: Reservation) -> dict:
        return {
            "title": s.motive,
            "group_name": s.group_name,
            "teacher": s.teacher,
            "starts_at": as_utc(s.starts_at).isoformat(),
            "ends_at": as_utc(s.ends_at).isoformat(),
        }

    if room.status == "maintenance":
        now_state = "maintenance"
    elif current:
        now_state = "occupe"
    else:
        now_state = "libre"

    next_from = now
    for s in sessions:
        if as_utc(s.ends_at) <= now:
            continue
        if as_utc(s.starts_at) <= next_from < as_utc(s.ends_at):
            next_from = as_utc(s.ends_at)

    future = [s for s in sessions if as_utc(s.starts_at) > next_from]
    next_until = as_utc(future[0].starts_at) if future else None
    upcoming = [s for s in sessions if as_utc(s.ends_at) > now][:6]

    return {
        "code": room.code,
        "name": room.name,
        "type_label": TYPE_LABELS.get(room.space_type, room.space_type),
        "floor_label": floor_label(room.floor),
        "building_name": room.building_name,
        "capacity_nom": room.capacity_nom,
        "equipment": {k: getattr(room, f"equip_{k}") for k in EQ_KEYS},
        "status": room.status,
        "now_state": now_state,
        "current": _sess(current) if current else None,
        "next_free_from": next_from.isoformat(),
        "next_free_until": next_until.isoformat() if next_until else None,
        "next_sessions": [_sess(s) for s in upcoming],
        "manager": room.manager,
    }
