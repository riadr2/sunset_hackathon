"""Keys & Gear Custody Desk API (Room Keys, Portable Projectors, Wireless Mics)."""
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import Actor, require_actor
from app.core.security import Role
from app.db.session import get_db
from app.models import GearCustody, Reservation, Room
from app.services.booking import add_audit
from app.services.search import as_utc

router = APIRouter(prefix="/keys-gear", tags=["keys-gear"])

ITEM_LABELS = {
    "room_key": "Room Key",
    "projector": "Portable Data-Show Projector",
    "mic_kit": "Wireless Microphone Kit",
    "hdmi_kit": "HDMI / Display Adapter Kit",
    "lab_badge": "Lab Access Badge",
}


class CheckoutIn(BaseModel):
    room_code: str
    item_type: Literal["room_key", "projector", "mic_kit", "hdmi_kit", "lab_badge"] = "room_key"
    item_label: str = ""
    holder_name: str = ""
    due_back_at: datetime | None = None
    notes: str = ""


class ReturnIn(BaseModel):
    notes: str = ""


def _serialize(g: GearCustody, now: datetime) -> dict:
    due_u = as_utc(g.due_back_at)
    is_overdue = g.status == "checked_out" and due_u < now
    return {
        "id": g.id,
        "room_code": g.room_code,
        "item_type": g.item_type,
        "item_label": g.item_label,
        "holder_name": g.holder_name,
        "holder_login": g.holder_login,
        "issued_by": g.issued_by,
        "checked_out_at": as_utc(g.checked_out_at).isoformat(),
        "due_back_at": due_u.isoformat(),
        "returned_at": as_utc(g.returned_at).isoformat() if g.returned_at else None,
        "status": g.status,
        "is_overdue": is_overdue,
        "notes": g.notes,
    }


@router.get("")
def list_custody(
    status: str = "",
    room_code: str = "",
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if actor.role == Role.A1:
        raise HTTPException(403, "Keys & Gear Desk is restricted to staff and faculty")
    now = datetime.now(timezone.utc)
    stmt = select(GearCustody).order_by(GearCustody.checked_out_at.desc())
    if status in ("checked_out", "returned"):
        stmt = stmt.where(GearCustody.status == status)
    if room_code:
        stmt = stmt.where(GearCustody.room_code == room_code)
    return [_serialize(g, now) for g in db.execute(stmt).scalars()]


@router.get("/room-hint/{room_code}")
def room_custody_hint(
    room_code: str,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    """Suggests current/next booked holder & due-back time for the selected room."""
    now = datetime.now(timezone.utc)
    upcoming = (
        db.execute(
            select(Reservation)
            .where(
                Reservation.room_code == room_code,
                Reservation.status.in_(("confirmee", "demandee")),
                Reservation.ends_at > now,
            )
            .order_by(Reservation.starts_at)
        )
        .scalars()
        .first()
    )
    active_key = (
        db.execute(
            select(GearCustody).where(
                GearCustody.room_code == room_code,
                GearCustody.item_type == "room_key",
                GearCustody.status == "checked_out",
            )
        )
        .scalars()
        .first()
    )
    return {
        "key_already_out": active_key.holder_name if active_key else None,
        "suggested_holder": upcoming.teacher if (upcoming and upcoming.teacher) else actor.name,
        "suggested_due_at": as_utc(upcoming.ends_at).isoformat() if upcoming else (now + timedelta(hours=2)).isoformat(),
        "session_title": upcoming.motive if upcoming else "",
    }


@router.post("/checkout", status_code=201)
def checkout_gear(
    payload: CheckoutIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if actor.role == Role.A1:
        raise HTTPException(403, "Keys & Gear Desk is restricted to staff and faculty")

    room = db.execute(select(Room).where(Room.code == payload.room_code)).scalar_one_or_none()
    if not room:
        raise HTTPException(404, f"Room {payload.room_code} not found")

    if payload.item_type == "room_key":
        existing_key = (
            db.execute(
                select(GearCustody).where(
                    GearCustody.room_code == room.code,
                    GearCustody.item_type == "room_key",
                    GearCustody.status == "checked_out",
                )
            )
            .scalars()
            .first()
        )
        if existing_key:
            raise HTTPException(
                409,
                f"Room key for {room.code} is already checked out to {existing_key.holder_name}",
            )

    now = datetime.now(timezone.utc)
    due = as_utc(payload.due_back_at) if payload.due_back_at else (now + timedelta(hours=2))
    holder = payload.holder_name.strip() or actor.name
    label = payload.item_label.strip() or f"{ITEM_LABELS[payload.item_type]} — {room.code}"

    rec = GearCustody(
        room_code=room.code,
        item_type=payload.item_type,
        item_label=label,
        holder_name=holder,
        holder_login=actor.login,
        issued_by=actor.name,
        checked_out_at=now,
        due_back_at=due,
        status="checked_out",
        notes=payload.notes.strip(),
    )
    db.add(rec)
    add_audit(db, actor.login, actor.role.value, "gear.checkout", "gear_custody", room.code, f"{label} -> {holder}")
    db.commit()
    db.refresh(rec)
    return _serialize(rec, now)


@router.post("/{custody_id}/return")
def return_gear(
    custody_id: int,
    payload: ReturnIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if actor.role == Role.A1:
        raise HTTPException(403, "Keys & Gear Desk is restricted to staff and faculty")
    rec = db.get(GearCustody, custody_id)
    if not rec:
        raise HTTPException(404, "Custody record not found")
    if rec.status == "returned":
        raise HTTPException(409, "Item already returned")

    now = datetime.now(timezone.utc)
    rec.status = "returned"
    rec.returned_at = now
    if payload.notes.strip():
        rec.notes = payload.notes.strip()

    add_audit(db, actor.login, actor.role.value, "gear.returned", "gear_custody", rec.room_code, f"{rec.item_label} returned")
    db.commit()
    db.refresh(rec)
    return _serialize(rec, now)
