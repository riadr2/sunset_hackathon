"""M1 Search & AP-01 Availability Engine — zero N+1 queries, < 300ms SLA."""
from __future__ import annotations

import time as _time
from datetime import date, datetime, time, timedelta, timezone
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models import MaintenanceTicket, PriorityRule, Reservation, Room

EQ_KEYS = ("vp", "tbi", "clim", "pmr", "reseau")
EQ_COLS = {
    "vp": Room.equip_vp,
    "tbi": Room.equip_tbi,
    "clim": Room.equip_clim,
    "pmr": Room.equip_pmr,
    "reseau": Room.equip_reseau,
}
TYPE_LABELS = {
    "amphi": "Amphithéâtre",
    "td": "Salle TD",
    "tp": "Salle TP",
    "td_tp": "TD/TP",
    "labo": "Laboratoire de recherche",
    "reunion": "Salle de réunion",
    "visio": "Visioconférence",
    "sport": "Espace sportif",
}
BLOCKING = ("demandee", "confirmee")


def as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def floor_label(floor: int) -> str:
    return {0: "RDC", 1: "1er étage", 2: "2ème étage"}.get(floor, f"{floor}ème étage")


def parse_slot(
    date_from: str = "",
    time_from: str = "",
    date_to: str = "",
    time_to: str = "",
) -> tuple[datetime, datetime] | None:
    if not date_from:
        return None
    try:
        d1 = date.fromisoformat(date_from)
    except ValueError:
        return None
    try:
        t1 = time.fromisoformat(time_from) if time_from else time(8, 0)
    except ValueError:
        t1 = time(8, 0)
    start = datetime.combine(d1, t1, tzinfo=timezone.utc)

    if date_to or time_to:
        try:
            d2 = date.fromisoformat(date_to) if date_to else d1
            t2 = time.fromisoformat(time_to) if time_to else time(18, 0)
            end = datetime.combine(d2, t2, tzinfo=timezone.utc)
        except ValueError:
            end = start + timedelta(minutes=90)
    else:
        end = start + timedelta(minutes=90)

    if end <= start:
        end = start + timedelta(minutes=30)
    return start, end


def room_slot_state(db: Session, room: Room, start: datetime, end: datetime) -> str:
    if room.status == "maintenance":
        return "maintenance"
    cnt = db.execute(
        select(func.count())
        .select_from(Reservation)
        .where(
            Reservation.room_code == room.code,
            Reservation.status.in_(BLOCKING),
            Reservation.starts_at < end,
            Reservation.ends_at > start,
        )
    ).scalar_one()
    return "occupe" if cnt > 0 else "libre"


def search_rooms(
    db: Session,
    *,
    types: list[str] | None = None,
    min_capacity: int = 0,
    equipment: list[str] | None = None,
    building: str = "",
    faculty: str = "",
    department: str = "",
    bloc: str = "",
    for_usage: str = "",
    slot: tuple[datetime, datetime] | None = None,
    query: str = "",
    free_now_only: bool = False,
    include_all: bool = False,
) -> tuple[list[dict[str, Any]], float]:
    t0 = _time.perf_counter()

    stmt = select(Room)
    if types:
        expanded_types = []
        for tp_item in types:
            if tp_item == "td_tp":
                expanded_types.extend(["td", "tp", "td_tp"])
            else:
                expanded_types.append(tp_item)
        stmt = stmt.where(Room.space_type.in_(expanded_types))
    if min_capacity > 0:
        stmt = stmt.where(Room.capacity_max >= min_capacity)
    for k in (equipment or []):
        col = EQ_COLS.get(k)
        if col is not None:
            stmt = stmt.where(col.is_(True))
    if building:
        stmt = stmt.where(Room.building_code == building)
    if faculty:
        stmt = stmt.where(Room.faculty == faculty)
    if department:
        stmt = stmt.where(Room.department == department)
    if bloc:
        stmt = stmt.where(Room.bloc == bloc)
    if query:
        like = f"%{query.lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(Room.name).like(like),
                func.lower(Room.code).like(like),
                func.lower(Room.department).like(like),
                func.lower(Room.faculty).like(like),
                func.lower(Room.bloc).like(like),
            )
        )

    rooms = list(db.execute(stmt.order_by(Room.faculty, Room.building_code, Room.floor, Room.code)).scalars())
    if not rooms:
        return [], (_time.perf_counter() - t0) * 1000

    room_codes = [r.code for r in rooms]
    now = datetime.now(timezone.utc)

    # Batch 1: reservations relevant for free_now & next_busy_at
    res_rows = list(
        db.execute(
            select(Reservation).where(
                Reservation.room_code.in_(room_codes),
                Reservation.status.in_(BLOCKING),
                Reservation.ends_at > now,
            )
        ).scalars()
    )
    res_by_room: dict[str, list[Reservation]] = {}
    for rv in res_rows:
        res_by_room.setdefault(rv.room_code, []).append(rv)
    for lst in res_by_room.values():
        lst.sort(key=lambda x: as_utc(x.starts_at))

    # Batch 2: slot overlaps + priority ranks for priority-aware search
    slot_clashes: dict[str, list[Reservation]] = {}
    if slot:
        s_start, s_end = slot
        clash_rows = list(
            db.execute(
                select(Reservation).where(
                    Reservation.room_code.in_(room_codes),
                    Reservation.status.in_(BLOCKING),
                    Reservation.starts_at < s_end,
                    Reservation.ends_at > s_start,
                )
            ).scalars()
        )
        for cr in clash_rows:
            slot_clashes.setdefault(cr.room_code, []).append(cr)
    busy_in_slot = set(slot_clashes.keys())

    ranks = {"cours_regulier": 1, "examen": 2, "evenement": 3, "reunion": 4, "usage_libre": 5}
    for pr in db.execute(select(PriorityRule)).scalars():
        ranks[pr.usage_type] = pr.rank
    req_rank = ranks.get(for_usage, 5) if for_usage else 5

    # Batch 3: active open tickets count
    tk_rows = db.execute(
        select(MaintenanceTicket.room_code, func.count())
        .where(
            MaintenanceTicket.room_code.in_(room_codes),
            MaintenanceTicket.status != "closed",
        )
        .group_by(MaintenanceTicket.room_code)
    ).all()
    tickets_count = {rc: cnt for rc, cnt in tk_rows}

    out: list[dict[str, Any]] = []
    for r in rooms:
        upcoming = res_by_room.get(r.code, [])
        is_busy_now = any(as_utc(rv.starts_at) <= now < as_utc(rv.ends_at) for rv in upcoming)
        free_now = (r.status == "disponible") and (not is_busy_now)
        future_after_now = [rv for rv in upcoming if as_utc(rv.starts_at) > now]
        next_busy = future_after_now[0].starts_at if future_after_now else None

        reclaimable = False
        occ_usage = ""
        occ_motive = ""
        if slot:
            if r.status == "maintenance":
                slot_state = "maintenance"
            elif r.code in busy_in_slot:
                clashes = slot_clashes[r.code]
                highest_occ = min(clashes, key=lambda c: ranks.get(c.usage, 5))
                occ_rank = ranks.get(highest_occ.usage, 5)
                if for_usage and req_rank < occ_rank:
                    slot_state = "reclaimable"
                    reclaimable = True
                    occ_usage = highest_occ.usage
                    occ_motive = highest_occ.motive
                else:
                    slot_state = "occupe"
            else:
                slot_state = "libre"
            if not include_all and slot_state not in ("libre", "reclaimable"):
                continue
        else:
            if r.status == "maintenance":
                slot_state = "maintenance"
            elif free_now:
                slot_state = "libre"
            else:
                slot_state = "occupe"

        if free_now_only and not free_now:
            continue

        out.append(
            {
                "code": r.code,
                "name": r.name,
                "space_type": r.space_type,
                "type_label": TYPE_LABELS.get(r.space_type, r.space_type),
                "faculty": r.faculty,
                "bloc": r.bloc,
                "building_code": r.building_code,
                "building_name": r.building_name,
                "floor": r.floor,
                "floor_label": floor_label(r.floor),
                "capacity_nom": r.capacity_nom,
                "capacity_max": r.capacity_max,
                "equipment": {k: getattr(r, f"equip_{k}") for k in EQ_KEYS},
                "department": r.department,
                "manager": r.manager,
                "status": r.status,
                "surface_m2": r.surface_m2,
                "built_year": r.built_year,
                "free_now": free_now,
                "next_busy_at": next_busy.isoformat() if next_busy else None,
                "free_until": next_busy.isoformat() if (free_now and next_busy) else None,
                "slot_state": slot_state,
                "reclaimable": reclaimable,
                "occupant_usage": occ_usage,
                "occupant_motive": occ_motive,
                "active_tickets_count": tickets_count.get(r.code, 0),
            }
        )

    if slot and for_usage:
        out.sort(key=lambda x: (1 if x["reclaimable"] else 0))
    ms = (_time.perf_counter() - t0) * 1000
    return out, ms
