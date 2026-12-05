"""الممتلكات المنسية — Patrimoine oublié API: Stored warehouse assets & reallocation."""
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import Actor, require_actor
from app.core.security import can_manage_maintenance
from app.db.session import get_db
from app.models import Room, StoredAsset
from app.services.booking import add_audit

router = APIRouter(prefix="/forgotten-assets", tags=["patrimoine-oublie"])


class StoredAssetCreateIn(BaseModel):
    asset_code: str = Field(min_length=2, max_length=24)
    name: str = Field(min_length=3, max_length=160)
    category: Literal["Projector", "Screen", "Furniture", "Audio", "Lab Instrument", "Workstation", "Other"] = "Other"
    quantity: int = Field(default=1, ge=1, le=500)
    warehouse_location: str = "Hangar Central Sidi Amar"
    condition: Literal["operational", "repairable", "scrap"] = "operational"
    donor_room: str = ""
    notes: str = ""
    estimated_value_dzd: int = 50000


class ReallocateIn(BaseModel):
    target_room_code: str
    notes: str = ""


@router.get("")
def list_stored_assets(
    category: str = "",
    status: str = "",
    condition: str = "",
    db: Session = Depends(get_db),
):
    stmt = select(StoredAsset).order_by(StoredAsset.created_at.desc())
    if category:
        stmt = stmt.where(StoredAsset.category == category)
    if status in ("in_storage", "reallocated"):
        stmt = stmt.where(StoredAsset.status == status)
    if condition in ("operational", "repairable", "scrap"):
        stmt = stmt.where(StoredAsset.condition == condition)
    rows = list(db.execute(stmt).scalars())
    return [
        {
            "id": a.id,
            "asset_code": a.asset_code,
            "name": a.name,
            "category": a.category,
            "quantity": a.quantity,
            "warehouse_location": a.warehouse_location,
            "condition": a.condition,
            "donor_room": a.donor_room,
            "notes": a.notes,
            "status": a.status,
            "reallocated_to_room": a.reallocated_to_room,
            "estimated_value_dzd": a.estimated_value_dzd,
            "created_at": a.created_at.isoformat() if a.created_at else None,
            "updated_at": a.updated_at.isoformat() if a.updated_at else None,
        }
        for a in rows
    ]


@router.post("", status_code=201)
def create_stored_asset(
    payload: StoredAssetCreateIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_maintenance(actor.role):
        raise HTTPException(403, "Patrimoine warehouse registration restricted to staff (A3) and admins")

    code = payload.asset_code.strip().upper()
    if db.execute(select(StoredAsset).where(StoredAsset.asset_code == code)).scalar_one_or_none():
        raise HTTPException(409, f"Asset {code} already registered")

    asset = StoredAsset(
        asset_code=code,
        name=payload.name.strip(),
        category=payload.category,
        quantity=payload.quantity,
        warehouse_location=payload.warehouse_location.strip(),
        condition=payload.condition,
        donor_room=payload.donor_room.strip().upper(),
        notes=payload.notes.strip(),
        estimated_value_dzd=payload.estimated_value_dzd,
        status="in_storage",
    )
    db.add(asset)
    add_audit(db, actor.login, actor.role.value, "patrimoine_oublie.registered", "stored_asset", code, asset.name)
    db.commit()
    db.refresh(asset)
    return {"id": asset.id, "asset_code": asset.asset_code, "name": asset.name, "status": asset.status}


@router.post("/{asset_id}/reallocate")
def reallocate_asset(
    asset_id: int,
    payload: ReallocateIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_maintenance(actor.role):
        raise HTTPException(403, "Asset reallocation restricted to A3/N* managers")

    asset = db.get(StoredAsset, asset_id)
    if not asset:
        raise HTTPException(404, "Stored asset not found")
    if asset.status == "reallocated":
        raise HTTPException(409, f"Asset {asset.asset_code} is already reallocated to {asset.reallocated_to_room}")

    rc = payload.target_room_code.strip().upper()
    room = db.execute(select(Room).where(Room.code == rc)).scalar_one_or_none()
    if not room:
        raise HTTPException(404, f"Target room {rc} not found")

    asset.status = "reallocated"
    asset.reallocated_to_room = rc
    if payload.notes:
        asset.notes = f"{asset.notes} | Transfer: {payload.notes}".strip(" |")

    # If reallocated asset is a working projector, smartboard or A/C, activate the room hardware flag!
    if asset.condition == "operational":
        if "projector" in asset.category.lower() or "vp" in asset.name.lower():
            room.equip_vp = True
        elif "whiteboard" in asset.name.lower():
            room.equip_whiteboard = True
        elif "chalkboard" in asset.name.lower():
            room.equip_chalkboard = True

    add_audit(db, actor.login, actor.role.value, "patrimoine_oublie.reallocated", "stored_asset", asset.asset_code, f"Transferred to {rc}")
    db.commit()
    return {
        "success": True,
        "asset_code": asset.asset_code,
        "reallocated_to_room": rc,
        "status": asset.status,
    }
