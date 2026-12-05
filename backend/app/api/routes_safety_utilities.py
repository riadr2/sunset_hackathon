"""Block Utilities (Water/Power/Heating) & CCTV Security Cameras Management."""
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import Actor, require_actor
from app.core.security import can_manage_maintenance
from app.db.session import get_db
from app.models import BlockUtilityOutage, BuildingUnit, CampusCamera
from app.services.booking import add_audit

router = APIRouter(prefix="/safety", tags=["safety-utilities"])


class OutageReportIn(BaseModel):
    building_code: str
    utility_type: Literal["water", "electricity", "heating"] = "water"  # "No water in block" failure type
    severity: Literal["critical", "moderate"] = "critical"
    description: str = Field(min_length=3, max_length=240)


class CameraStatusIn(BaseModel):
    status: Literal["online", "offline", "maintenance"]


@router.get("/utilities")
def list_utilities_status(db: Session = Depends(get_db)):
    buildings = list(
        db.execute(select(BuildingUnit).where(BuildingUnit.unit_type == "batiment").order_by(BuildingUnit.code)).scalars()
    )
    active_outages = list(
        db.execute(select(BlockUtilityOutage).where(BlockUtilityOutage.status == "active")).scalars()
    )
    outage_by_bld: dict[str, list[dict]] = {}
    for o in active_outages:
        outage_by_bld.setdefault(o.building_code, []).append({
            "id": o.id,
            "utility_type": o.utility_type,
            "severity": o.severity,
            "reported_by": o.reported_by,
            "description": o.description,
            "started_at": o.started_at.isoformat() if o.started_at else None,
        })

    return {
        "total_buildings": len(buildings),
        "active_outages_count": len(active_outages),
        "water_outages_count": sum(1 for o in active_outages if o.utility_type == "water"),
        "power_outages_count": sum(1 for o in active_outages if o.utility_type == "electricity"),
        "buildings": [
            {
                "code": b.code,
                "name": b.name,
                "has_outage": b.code in outage_by_bld,
                "outages": outage_by_bld.get(b.code, []),
            }
            for b in buildings
        ],
    }


@router.post("/utilities/report", status_code=201)
def report_utility_outage(
    payload: OutageReportIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    bld_code = payload.building_code.strip().upper()
    bld = db.execute(select(BuildingUnit).where(BuildingUnit.code == bld_code)).scalar_one_or_none()
    if not bld:
        raise HTTPException(404, f"Building {bld_code} not found")

    outage = BlockUtilityOutage(
        building_code=bld_code,
        utility_type=payload.utility_type,
        severity=payload.severity,
        reported_by=actor.name,
        description=payload.description.strip(),
    )
    db.add(outage)
    add_audit(db, actor.login, actor.role.value, f"utility.{payload.utility_type}_outage", "block_utility_outage", bld_code, outage.description)
    db.commit()
    db.refresh(outage)
    return {
        "id": outage.id,
        "building_code": outage.building_code,
        "utility_type": outage.utility_type,
        "status": outage.status,
        "description": outage.description,
    }


@router.post("/utilities/{outage_id}/resolve")
def resolve_utility_outage(
    outage_id: int,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_maintenance(actor.role):
        raise HTTPException(403, "Outage resolution restricted to staff (A3) and admins")
    outage = db.get(BlockUtilityOutage, outage_id)
    if not outage:
        raise HTTPException(404, "Outage report not found")
    outage.status = "resolved"
    outage.resolved_at = datetime.now(timezone.utc)
    add_audit(db, actor.login, actor.role.value, f"utility.{outage.utility_type}_resolved", "block_utility_outage", outage.building_code, "Outage resolved")
    db.commit()
    return {"resolved": True, "id": outage.id}


@router.get("/cameras")
def list_cameras(building_code: str = "", status: str = "", db: Session = Depends(get_db)):
    stmt = select(CampusCamera).order_by(CampusCamera.building_code, CampusCamera.camera_code)
    if building_code:
        stmt = stmt.where(CampusCamera.building_code == building_code.upper())
    if status:
        stmt = stmt.where(CampusCamera.status == status)
    rows = list(db.execute(stmt).scalars())
    return [
        {
            "id": c.id,
            "camera_code": c.camera_code,
            "building_code": c.building_code,
            "floor": c.floor,
            "location_desc": c.location_desc,
            "status": c.status,
            "has_recording": c.has_recording,
            "resolution": c.resolution,
            "ip_address": c.ip_address,
            "last_motion_at": c.last_motion_at.isoformat() if c.last_motion_at else None,
        }
        for c in rows
    ]


@router.post("/cameras/{camera_id}/status")
def update_camera_status(
    camera_id: int,
    payload: CameraStatusIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_maintenance(actor.role):
        raise HTTPException(403, "Camera management restricted to staff (A3) and admins")
    cam = db.get(CampusCamera, camera_id)
    if not cam:
        raise HTTPException(404, "Camera not found")
    cam.status = payload.status
    add_audit(db, actor.login, actor.role.value, f"cctv.status_{payload.status}", "campus_camera", cam.camera_code, f"Status -> {payload.status}")
    db.commit()
    return {"id": cam.id, "camera_code": cam.camera_code, "status": cam.status}
