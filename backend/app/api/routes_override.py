"""Live Admin / ATS Override API: equipment truth scores, states, and 5-star ratings."""
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import Actor, require_actor
from app.core.security import can_manage_rooms
from app.db.session import get_db
from app.models import Room, RoomEquipmentState
from app.services.booking import add_audit

router = APIRouter(prefix="/override", tags=["admin-override"])


class EquipmentOverrideIn(BaseModel):
    room_code: str
    equipment: Literal["vp", "whiteboard", "chalkboard", "clim", "tbi", "reseau"]
    state: Literal["operational", "degraded", "broken"]
    detail: str = ""


@router.get("/equipment")
def list_equipment_states(
    building_code: str = "",
    room_code: str = "",
    db: Session = Depends(get_db),
):
    stmt = select(RoomEquipmentState).order_by(RoomEquipmentState.updated_at.desc())
    if room_code:
        stmt = stmt.where(RoomEquipmentState.room_code == room_code.upper())
    states = list(db.execute(stmt).scalars())
    return [
        {
            "id": s.id,
            "room_code": s.room_code,
            "equipment": s.equipment,
            "state": s.state,
            "detail": s.detail,
            "verified_by": s.verified_by,
            "updated_at": s.updated_at.isoformat() if s.updated_at else None,
        }
        for s in states
    ]


@router.post("/equipment")
def set_equipment_state(
    payload: EquipmentOverrideIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_rooms(actor.role):
        raise HTTPException(403, "Live ATS override is restricted to staff (A3) and administration (N*)")

    rc = payload.room_code.upper()
    room = db.execute(select(Room).where(Room.code == rc)).scalar_one_or_none()
    if not room:
        raise HTTPException(404, f"Room {rc} not found")

    existing = db.execute(
        select(RoomEquipmentState).where(
            RoomEquipmentState.room_code == rc,
            RoomEquipmentState.equipment == payload.equipment,
        )
    ).scalar_one_or_none()

    if existing:
        existing.state = payload.state
        existing.detail = payload.detail.strip()
        existing.verified_by = actor.name
        existing.updated_at = datetime.now(timezone.utc)
        rec = existing
    else:
        rec = RoomEquipmentState(
            room_code=rc,
            equipment=payload.equipment,
            state=payload.state,
            detail=payload.detail.strip(),
            verified_by=actor.name,
        )
        db.add(rec)

    add_audit(db, actor.login, actor.role.value, "equipment.override", "room_equipment_state", rc, f"{payload.equipment} -> {payload.state}")
    db.commit()
    db.refresh(rec)
    return {
        "id": rec.id,
        "room_code": rec.room_code,
        "equipment": rec.equipment,
        "state": rec.state,
        "detail": rec.detail,
        "verified_by": rec.verified_by,
        "updated_at": rec.updated_at.isoformat(),
    }
