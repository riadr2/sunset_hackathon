"""M2 Reservations, M3 SSE Live Events, M5 AP-01/AP-02 External API, M6 Recurring Series."""
import asyncio
from contextlib import nullcontext
import json
import threading
from collections import deque

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import Actor, require_actor
from app.db.session import get_db
from app.models import Reservation, Room
from app.schemas.booking import (
    AlternativesOut,
    DecisionIn,
    ReservationIn,
    ReservationOut,
    SeriesIn,
)
from app.services import booking as B
from app.services.booking import BookingError
from app.services.search import parse_slot, room_slot_state

router = APIRouter(tags=["reservations-api"])

_BUS: deque = deque(maxlen=64)
_SUBS: set = set()
_SQLITE_BOOK_LOCK = threading.Lock()


def publish_event(event: dict) -> None:
    _BUS.append(event)
    for q in list(_SUBS):
        try:
            q.put_nowait(event)
        except asyncio.QueueFull:
            pass


@router.get("/events")
async def sse_events(request: Request):
    """M3 CA-03: Server-Sent Events pushing reservation & ticket changes in real time."""
    q: asyncio.Queue = asyncio.Queue(maxsize=64)
    _SUBS.add(q)

    async def gen():
        try:
            yield f"data: {json.dumps({'type': 'connected'})}\n\n"
            while True:
                if await request.is_disconnected():
                    break
                try:
                    ev = await asyncio.wait_for(q.get(), timeout=1.5)
                    yield f"data: {json.dumps(ev, default=str)}\n\n"
                except asyncio.TimeoutError:
                    yield ": keepalive\n\n"
        except asyncio.CancelledError:
            pass
        finally:
            _SUBS.discard(q)

    return StreamingResponse(
        gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.get("/availability")
def ap01_availability_batch(
    rooms: str,
    date_from: str = "",
    time_from: str = "",
    date_to: str = "",
    time_to: str = "",
    db: Session = Depends(get_db),
):
    """M5 AP-01: Batch availability endpoint for one or multiple rooms."""
    codes = [c.strip().upper() for c in rooms.split(",") if c.strip()]
    if not codes:
        raise HTTPException(422, "Parametre rooms requis (ex: AMPHI-01,ELN-43)")
    slot = parse_slot(date_from, time_from, date_to, time_to)
    if not slot:
        raise HTTPException(422, "Creneau requis : date_from + time_from")
    found = {r.code: r for r in db.execute(select(Room).where(Room.code.in_(codes))).scalars()}
    results = []
    for code in codes:
        room = found.get(code)
        if not room:
            results.append({"room_code": code, "state": "introuvable", "next_busy_at": None})
            continue
        state = room_slot_state(db, room, *slot)
        next_busy = (
            db.execute(
                select(Reservation.starts_at)
                .where(
                    Reservation.room_code == code,
                    Reservation.status.in_(("demandee", "confirmee")),
                    Reservation.ends_at > slot[1],
                )
                .order_by(Reservation.starts_at)
            )
            .scalars()
            .first()
        )
        results.append({
            "room_code": code,
            "state": state,
            "next_busy_at": next_busy.isoformat() if next_busy else None,
        })
    return {
        "slot_start": slot[0].isoformat(),
        "slot_end": slot[1].isoformat(),
        "results": results,
    }


@router.get("/rooms/{code}/availability")
def ap01_availability(
    code: str,
    date_from: str = "",
    time_from: str = "",
    date_to: str = "",
    time_to: str = "",
    db: Session = Depends(get_db),
):
    """M5 AP-01: Availability endpoint for R2 (EDT) & R6 (Événements)."""
    room = db.execute(select(Room).where(Room.code == code)).scalar_one_or_none()
    if not room:
        raise HTTPException(404, f"Salle {code} introuvable")
    slot = parse_slot(date_from, time_from, date_to, time_to)
    if not slot:
        raise HTTPException(422, "Créneau requis : date_from + time_from")
    state = room_slot_state(db, room, *slot)
    next_busy = (
        db.execute(
            select(Reservation.starts_at)
            .where(
                Reservation.room_code == code,
                Reservation.status.in_(("demandee", "confirmee")),
                Reservation.ends_at > slot[1],
            )
            .order_by(Reservation.starts_at)
        )
        .scalars()
        .first()
    )
    return {
        "room_code": code,
        "state": state,  # libre | occupe | maintenance
        "slot_start": slot[0].isoformat(),
        "slot_end": slot[1].isoformat(),
        "next_busy_at": next_busy.isoformat() if next_busy else None,
    }


@router.post("/reservations", response_model=ReservationOut, status_code=201)
def create_reservation(
    payload: ReservationIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
    idempotency_key: str | None = Header(default=None),
):
    """M2 + M5 AP-02: Unified booking endpoint (UI, R2 EDT, R6 Events) with idempotence."""
    use_sqlite_lock = bool(db.bind and db.bind.dialect.name == "sqlite")
    with _SQLITE_BOOK_LOCK if use_sqlite_lock else nullcontext():
        try:
            res = B.create_reservation(
                db,
                actor=actor,
                room_code=payload.room_code,
                start=payload.starts_at,
                end=payload.ends_at,
                usage=payload.usage,
                effectif=payload.effectif,
                motive=payload.motive,
                group_name=payload.group_name,
                teacher=payload.teacher,
                equipment=payload.equipment,
                source=payload.source,
                idempotency_key=idempotency_key,
            )
        except BookingError as exc:
            raise HTTPException(
                exc.code,
                detail={"message": exc.message, "conflict": exc.conflict, "alternatives": exc.alternatives},
            )
        db.commit()
        db.refresh(res)
    publish_event(
        {
            "type": "reservation",
            "action": "created",
            "id": res.id,
            "room_code": res.room_code,
            "status": res.status,
            "source": res.source,
        }
    )
    return res


@router.get("/reservations", response_model=list[ReservationOut])
def list_reservations(
    room_code: str = "",
    status: str = "",
    source: str = "",
    usage: str = "",
    demandeur: str = "",
    group_name: str = "",
    date_from: str = "",
    date_to: str = "",
    db: Session = Depends(get_db),
):
    from datetime import date, datetime, time, timezone
    stmt = select(Reservation).order_by(Reservation.starts_at)
    if room_code:
        stmt = stmt.where(Reservation.room_code == room_code)
    if status:
        stmt = stmt.where(Reservation.status == status)
    if source:
        stmt = stmt.where(Reservation.source == source)
    if usage:
        stmt = stmt.where(Reservation.usage == usage)
    if demandeur:
        stmt = stmt.where(Reservation.demandeur == demandeur)
    if group_name:
        stmt = stmt.where(Reservation.group_name == group_name)
    if date_from:
        try:
            d1 = date.fromisoformat(date_from)
            stmt = stmt.where(Reservation.ends_at > datetime.combine(d1, time(0, 0), tzinfo=timezone.utc))
        except ValueError:
            pass
    if date_to:
        try:
            d2 = date.fromisoformat(date_to)
            stmt = stmt.where(Reservation.starts_at < datetime.combine(d2, time(23, 59, 59), tzinfo=timezone.utc))
        except ValueError:
            pass
    return list(db.execute(stmt).scalars())


@router.get("/reservations/{res_id}", response_model=ReservationOut)
def get_reservation(res_id: int, db: Session = Depends(get_db)):
    res = db.get(Reservation, res_id)
    if not res:
        raise HTTPException(404, f"Réservation #{res_id} introuvable")
    return res


@router.post("/reservations/{res_id}/decision", response_model=ReservationOut)
def decide_reservation(
    res_id: int,
    payload: DecisionIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    try:
        res = B.decide_reservation(db, res_id, payload.decision, payload.motif, actor)
    except BookingError as exc:
        raise HTTPException(exc.code, exc.message)
    db.commit()
    db.refresh(res)
    publish_event(
        {
            "type": "reservation",
            "action": "decided",
            "id": res.id,
            "room_code": res.room_code,
            "status": res.status,
        }
    )
    return res


@router.get("/reservations/{res_id}/alternatives", response_model=AlternativesOut)
def reservation_alternatives(res_id: int, db: Session = Depends(get_db)):
    res = db.get(Reservation, res_id)
    if not res:
        raise HTTPException(404, f"Réservation #{res_id} introuvable")
    room = db.execute(select(Room).where(Room.code == res.room_code)).scalar_one()
    alts = B.find_alternatives(db, room, res.starts_at, res.ends_at, res.effectif, res.required_equipment or [])
    return {"alternatives": alts}


@router.post("/reservations/series")
def create_recurring_series(
    payload: SeriesIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    """M6 RE-07 / W3: Weekly semester recurring bookings."""
    try:
        report = B.create_series(
            db,
            actor=actor,
            room_code=payload.room_code,
            start=payload.starts_at,
            end=payload.ends_at,
            weeks=payload.weeks,
            usage=payload.usage,
            effectif=payload.effectif,
            motive=payload.motive,
            group_name=payload.group_name,
            teacher=payload.teacher,
            equipment=payload.equipment,
            source=payload.source,
        )
    except BookingError as exc:
        raise HTTPException(exc.code, exc.message)
    db.commit()
    publish_event(
        {
            "type": "series",
            "action": "created",
            "series_id": report["series_id"],
            "created": len(report["created"]),
        }
    )
    return report
