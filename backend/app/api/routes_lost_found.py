"""Room Lost & Found API with automatic schedule cross-referencing."""
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import Actor, require_actor
from app.core.security import can_manage_maintenance
from app.db.session import get_db
from app.models import LostItem, Reservation, Room
from app.services.booking import add_audit, notify_all_channels
from app.services.search import as_utc

router = APIRouter(prefix="/lost-found", tags=["lost-found"])


class LostItemIn(BaseModel):
    kind: Literal["found", "lost"]
    room_code: str
    category: Literal["electronics", "id_card", "notebook", "keys", "other"] = "other"
    item_name: str = Field(min_length=2, max_length=160)
    description: str = ""
    photo_data: str = ""
    occurred_at: datetime | None = None


class ClaimIn(BaseModel):
    claimed_by: str = Field(min_length=2, max_length=120)


def _find_closest_session(db: Session, room_code: str, when: datetime) -> tuple[str, str]:
    """Finds the class occupying or recently finished in room_code near `when`."""
    w = as_utc(when)
    win_start = w - timedelta(hours=3)
    win_end = w + timedelta(minutes=30)
    rows = list(
        db.execute(
            select(Reservation)
            .where(
                Reservation.room_code == room_code,
                Reservation.status.in_(("confirmee", "demandee")),
                Reservation.starts_at <= win_end,
                Reservation.ends_at >= win_start,
            )
            .order_by(Reservation.starts_at.desc())
        ).scalars()
    )
    if not rows:
        return "", ""
    rv = rows[0]
    s_t = as_utc(rv.starts_at).strftime("%H:%M")
    e_t = as_utc(rv.ends_at).strftime("%H:%M")
    return f"{room_code} · {s_t}–{e_t}", rv.demandeur


def _out(x: LostItem) -> dict:
    return {
        "id": x.id,
        "kind": x.kind,
        "room_code": x.room_code,
        "category": x.category,
        "item_name": x.item_name,
        "description": x.description,
        "photo_data": x.photo_data,
        "occurred_at": x.occurred_at.isoformat(),
        "reporter_login": x.reporter_login,
        "reporter_name": x.reporter_name,
        "matched_session": x.matched_session,
        "status": x.status,
        "claimed_by": x.claimed_by,
        "created_at": x.created_at.isoformat() if x.created_at else None,
    }


@router.get("")
def list_lost_items(kind: str = "", status: str = "", db: Session = Depends(get_db)):
    stmt = select(LostItem).order_by(LostItem.created_at.desc())
    if kind in ("found", "lost"):
        stmt = stmt.where(LostItem.kind == kind)
    if status in ("open", "returned"):
        stmt = stmt.where(LostItem.status == status)
    return [_out(x) for x in db.execute(stmt).scalars()]


@router.post("", status_code=201)
def create_lost_item(
    payload: LostItemIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    room = db.execute(select(Room).where(Room.code == payload.room_code)).scalar_one_or_none()
    if not room:
        raise HTTPException(404, f"Room {payload.room_code} not found")

    when = as_utc(payload.occurred_at) if payload.occurred_at else datetime.now(timezone.utc)
    matched_label, target_login = _find_closest_session(db, room.code, when)

    item = LostItem(
        kind=payload.kind,
        room_code=room.code,
        category=payload.category,
        item_name=payload.item_name.strip(),
        description=payload.description.strip(),
        photo_data=payload.photo_data,
        occurred_at=when,
        reporter_login=actor.login,
        reporter_name=actor.name,
        matched_session=matched_label,
        status="open",
    )
    db.add(item)
    db.flush()

    if target_login:
        notify_all_channels(
            db,
            target_login,
            f"Lost & Found ({room.code}) — {item.item_name}",
            f"An item ({item.item_name}) was reported {item.kind} in {room.code} near your session: {matched_label}.",
            "/lost-found",
        )
    add_audit(db, actor.login, actor.role.value, f"lost_found.{item.kind}", "lost_item", str(item.id), f"{room.code}: {item.item_name}")
    db.commit()
    db.refresh(item)
    return _out(item)


@router.post("/{item_id}/return")
def mark_item_returned(
    item_id: int,
    payload: ClaimIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    item = db.get(LostItem, item_id)
    if not item:
        raise HTTPException(404, "Item not found")
    if item.reporter_login != actor.login and not can_manage_maintenance(actor.role):
        raise HTTPException(403, "Only the reporter or campus staff can mark an item returned")
    item.status = "returned"
    item.claimed_by = payload.claimed_by.strip()
    add_audit(db, actor.login, actor.role.value, "lost_found.returned", "lost_item", str(item.id), f"Claimed by {item.claimed_by}")
    db.commit()
    db.refresh(item)
    return _out(item)
