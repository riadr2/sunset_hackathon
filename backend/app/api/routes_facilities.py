"""Specialized Patrimony Management API for University Restaurant, Central Library, and Sports Complex."""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import Actor, require_actor
from app.core.security import can_manage_facility, can_manage_maintenance
from app.db.session import get_db
from app.models import FacilityAsset, MaintenanceTicket, Room
from app.services.booking import add_audit

router = APIRouter(prefix="/facilities", tags=["facilities-patrimony"])

FacilityKind = Literal["restaurant", "library", "sports"]

FACILITY_META = {
    "restaurant": {
        "code": "RESTO-SA-01",
        "title_en": "University Restaurant",
        "title_ar": "المطعم الجامعي سيدي عمار",
        "subtitle_en": "Sidi Amar Central Dining Complex · Physical spaces, kitchen assets & cold storage patrimony",
        "subtitle_ar": "المركب المركزي للإطعام سيدي عمار · تسيير القاعات، التجهيزات وغرف التبريد",
        "surface_m2": 2400,
        "capacity": 850,
        "built_year": 1999,
        "location": "Sidi Amar South Wing",
        "zones": [
            {"name": "Main Student Dining Hall", "seats": 600, "area_m2": 1100},
            {"name": "Staff & Faculty Dining Room", "seats": 120, "area_m2": 260},
            {"name": "Hot Kitchen & Prep Line", "seats": 0, "area_m2": 540},
            {"name": "Cold Storage & Dry Pantry", "seats": 0, "area_m2": 320},
            {"name": "Dishwashing & Hygiene Block", "seats": 0, "area_m2": 180},
        ],
    },
    "library": {
        "code": "VIS-BU",
        "title_en": "Central Library (19 Mai)",
        "title_ar": "المكتبة المركزية 19 ماي",
        "subtitle_en": "UBMA Central Library · Reading halls, archives vault, shelving bays & catalog equipment",
        "subtitle_ar": "المكتبة المركزية لجامعة باجي مختار · قاعات المطالعة، الأرشيف، الرفوف وتجهيزات الفهرسة",
        "surface_m2": 4200,
        "capacity": 620,
        "built_year": 1984,
        "location": "36.81175° N, 7.71888° E · Sidi Amar",
        "zones": [
            {"name": "Grand Reading Hall", "seats": 320, "area_m2": 1500},
            {"name": "Postgraduate & Thesis Hall", "seats": 110, "area_m2": 580},
            {"name": "Book Stacks & Archives Vault", "seats": 0, "area_m2": 1350},
            {"name": "Digital Catalog & Visio Room", "seats": 90, "area_m2": 420},
            {"name": "Periodicals & Binding Unit", "seats": 100, "area_m2": 350},
        ],
    },
    "sports": {
        "code": "SPORT-SA-01",
        "title_en": "Sports Complex & Courts",
        "title_ar": "المركب الرياضي والملاعب",
        "subtitle_en": "Salle Omnisports & Outdoor Pitches · Court flooring, lighting masts, bleachers & gear patrimony",
        "subtitle_ar": "القاعة متعددة الرياضات والملاعب · الأرضيات، الإنارة، المدرجات والتجهيزات الرياضية",
        "surface_m2": 6800,
        "capacity": 1200,
        "built_year": 2009,
        "location": "36.8165° N, 7.7172° E · Sidi Amar North",
        "zones": [
            {"name": "Omnisports Main Arena", "seats": 800, "area_m2": 1850},
            {"name": "Covered Multi-Sport Court", "seats": 250, "area_m2": 1200},
            {"name": "Outdoor Turf Pitch", "seats": 150, "area_m2": 3100},
            {"name": "Fitness & Martial Arts Hall", "seats": 0, "area_m2": 350},
            {"name": "Athletes' Lockers & Showers", "seats": 0, "area_m2": 300},
        ],
    },
}



ACTIVITY_SERIES = {
    "restaurant": {
        "title_en": "Daily Dining Rush Profile",
        "title_ar": "ذروة الإقبال اليومي على المطعم",
        "unit": "students",
        "points": [
            {"label": "11:00", "val": 140},
            {"label": "11:45", "val": 520},
            {"label": "12:30", "val": 810},
            {"label": "13:15", "val": 640},
            {"label": "14:00", "val": 210},
            {"label": "18:30", "val": 310},
            {"label": "19:30", "val": 490},
            {"label": "20:30", "val": 180},
        ],
    },
    "library": {
        "title_en": "Reading Hall Occupancy (08:00 – 20:00)",
        "title_ar": "إشغال قاعات المطالعة (08:00 – 20:00)",
        "unit": "seats",
        "points": [
            {"label": "08:00", "val": 135},
            {"label": "09:30", "val": 380},
            {"label": "11:00", "val": 540},
            {"label": "13:00", "val": 310},
            {"label": "14:30", "val": 575},
            {"label": "16:00", "val": 490},
            {"label": "18:00", "val": 290},
            {"label": "20:00", "val": 110},
        ],
    },
    "sports": {
        "title_en": "Weekly Courts & Arena Sessions",
        "title_ar": "الحصص الأسبوعية بالمركب الرياضي",
        "unit": "sessions",
        "points": [
            {"label": "Sun", "val": 11},
            {"label": "Mon", "val": 14},
            {"label": "Tue", "val": 13},
            {"label": "Wed", "val": 16},
            {"label": "Thu", "val": 15},
            {"label": "Sat", "val": 9},
        ],
    },
}


class AssetIn(BaseModel):
    zone_name: str = Field(min_length=2, max_length=120)
    asset_name: str = Field(min_length=2, max_length=160)
    category: Literal["Infrastructure", "Equipment", "Furniture", "Safety"] = "Equipment"
    quantity: int = Field(default=1, ge=1, le=5000)
    condition: Literal["good", "fair", "faulty"] = "good"
    estimated_value_dzd: int = Field(default=0, ge=0)
    notes: str = ""


class AssetPatchIn(BaseModel):
    zone_name: str | None = None
    asset_name: str | None = None
    category: Literal["Infrastructure", "Equipment", "Furniture", "Safety"] | None = None
    quantity: int | None = Field(default=None, ge=1, le=5000)
    condition: Literal["good", "fair", "faulty"] | None = None
    estimated_value_dzd: int | None = Field(default=None, ge=0)
    notes: str | None = None


def _serialize_asset(a: FacilityAsset) -> dict:
    return {
        "id": a.id,
        "facility_kind": a.facility_kind,
        "zone_name": a.zone_name,
        "asset_name": a.asset_name,
        "category": a.category,
        "quantity": a.quantity,
        "condition": a.condition,
        "estimated_value_dzd": a.estimated_value_dzd,
        "notes": a.notes,
        "updated_at": a.updated_at.isoformat() if a.updated_at else None,
    }


@router.get("/{kind}")
def get_facility(kind: FacilityKind, db: Session = Depends(get_db)):
    meta = FACILITY_META[kind]
    assets = list(
        db.execute(
            select(FacilityAsset)
            .where(FacilityAsset.facility_kind == kind)
            .order_by(FacilityAsset.zone_name, FacilityAsset.id)
        ).scalars()
    )
    linked_room = db.execute(select(Room).where(Room.code == meta["code"])).scalar_one_or_none()
    open_tickets = list(
        db.execute(
            select(MaintenanceTicket)
            .where(MaintenanceTicket.room_code == meta["code"], MaintenanceTicket.status != "closed")
            .order_by(MaintenanceTicket.created_at.desc())
        ).scalars()
    )
    total_val = sum(a.estimated_value_dzd for a in assets)
    cat_totals: dict[str, dict] = {}
    for cat in ("Infrastructure", "Equipment", "Furniture", "Safety"):
        cat_assets = [a for a in assets if a.category == cat]
        cat_totals[cat] = {
            "category": cat,
            "count": len(cat_assets),
            "value_dzd": sum(a.estimated_value_dzd for a in cat_assets),
        }
    return {
        "kind": kind,
        **meta,
        "room_exists": linked_room is not None,
        "total_assets": len(assets),
        "good_count": sum(1 for a in assets if a.condition == "good"),
        "fair_count": sum(1 for a in assets if a.condition == "fair"),
        "faulty_count": sum(1 for a in assets if a.condition == "faulty"),
        "total_asset_value_dzd": total_val,
        "category_breakdown": list(cat_totals.values()),
        "activity": ACTIVITY_SERIES[kind],
        "open_tickets": [
            {
                "number": t.number,
                "description": t.description,
                "urgency": t.urgency,
                "status": t.status,
            }
            for t in open_tickets
        ],
        "assets": [_serialize_asset(a) for a in assets],
    }


@router.post("/{kind}/assets", status_code=201)
def create_facility_asset(
    kind: FacilityKind,
    payload: AssetIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_facility(actor.role, kind):
        raise HTTPException(403, "Facility patrimony management restricted to A3/N1/N2/N3")
    a = FacilityAsset(
        facility_kind=kind,
        zone_name=payload.zone_name.strip(),
        asset_name=payload.asset_name.strip(),
        category=payload.category,
        quantity=payload.quantity,
        condition=payload.condition,
        estimated_value_dzd=payload.estimated_value_dzd,
        notes=payload.notes.strip(),
    )
    db.add(a)
    add_audit(db, actor.login, actor.role.value, f"facility.{kind}_asset_added", "facility_asset", kind, a.asset_name)
    db.commit()
    db.refresh(a)
    return _serialize_asset(a)


@router.patch("/assets/{asset_id}")
def update_facility_asset(
    asset_id: int,
    payload: AssetPatchIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    a = db.get(FacilityAsset, asset_id)
    if not a:
        raise HTTPException(404, "Asset not found")
    if not can_manage_facility(actor.role, a.facility_kind):
        raise HTTPException(403, "Facility patrimony management restricted")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(a, k, v.strip() if isinstance(v, str) else v)
    add_audit(db, actor.login, actor.role.value, f"facility.{a.facility_kind}_asset_updated", "facility_asset", str(a.id), f"{a.asset_name} ({a.condition})")
    db.commit()
    db.refresh(a)
    return _serialize_asset(a)


@router.delete("/assets/{asset_id}")
def delete_facility_asset(
    asset_id: int,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    a = db.get(FacilityAsset, asset_id)
    if not a:
        raise HTTPException(404, "Asset not found")
    if not can_manage_facility(actor.role, a.facility_kind):
        raise HTTPException(403, "Facility patrimony management restricted")
    db.delete(a)
    add_audit(db, actor.login, actor.role.value, f"facility.{a.facility_kind}_asset_deleted", "facility_asset", str(asset_id), a.asset_name)
    db.commit()
    return {"deleted": True, "id": asset_id}
