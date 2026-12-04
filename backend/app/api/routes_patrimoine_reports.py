"""M7 (CA-05 Occupancy Reports + CSV/PDF) & M8 (PA-01..04 Patrimoine Hierarchy & Plans)."""
from pathlib import Path

from pydantic import BaseModel
from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import Actor, require_actor
from app.core.security import can_manage_maintenance
from app.db.session import get_db
from app.models import BuildingUnit
from app.schemas.room import BuildingUnitCreate, BuildingUnitOut
from app.services.booking import add_audit
from app.services.reports import (
    annual_patrimoine_report,
    monthly_occupancy_report,
    occupancy_csv,
    simple_pdf_bytes,
)

router = APIRouter(tags=["patrimoine-reports"])
UPLOAD_DIR = Path(__file__).resolve().parents[2] / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


@router.get("/patrimoine/units", response_model=list[BuildingUnitOut])
def list_units(db: Session = Depends(get_db)):
    return list(db.execute(select(BuildingUnit).order_by(BuildingUnit.id)).scalars())


@router.post("/patrimoine/units", response_model=BuildingUnitOut, status_code=201)
def create_unit(
    payload: BuildingUnitCreate,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_maintenance(actor.role):
        raise HTTPException(403, "Gestion du patrimoine réservée à A3/N1/N2/N3")
    if db.execute(select(BuildingUnit).where(BuildingUnit.code == payload.code)).scalar_one_or_none():
        raise HTTPException(409, f"Unité {payload.code} existe déjà")
    u = BuildingUnit(**payload.model_dump())
    db.add(u)
    add_audit(db, actor.login, actor.role.value, "patrimoine.unit_created", "building_unit", u.code, u.name)
    db.commit()
    db.refresh(u)
    return u


@router.post("/patrimoine/units/{code}/plan")
async def upload_plan(
    code: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_maintenance(actor.role):
        raise HTTPException(403, "Dépôt de plan réservé à A3/N1/N2/N3")
    u = db.execute(select(BuildingUnit).where(BuildingUnit.code == code)).scalar_one_or_none()
    if not u:
        raise HTTPException(404, f"Unité {code} introuvable")
    safe_name = f"{code}_{Path(file.filename or 'plan.pdf').name}"
    dest = UPLOAD_DIR / safe_name
    content = await file.read()
    dest.write_bytes(content)
    u.plan_filename = file.filename or safe_name
    u.plan_url = f"/uploads/{safe_name}"
    add_audit(db, actor.login, actor.role.value, "patrimoine.plan_uploaded", "building_unit", code, u.plan_filename)
    db.commit()
    return {"code": code, "plan_filename": u.plan_filename, "plan_url": u.plan_url}


@router.get("/patrimoine/annual-report")
def get_annual_report(db: Session = Depends(get_db)):
    return annual_patrimoine_report(db)


@router.get("/patrimoine/annual-report.pdf")
def export_annual_report_pdf(db: Session = Depends(get_db)):
    rep = annual_patrimoine_report(db)
    lines = [
        f"Faculte de Technologie - UBMA Sidi Ammar | Date: {rep['generated_at'][:10]}",
        f"Unites immobilieres: {rep['total_units']} | Surface totale: {rep['total_surface_m2']} m2",
        f"Valeur estimee: {rep['total_estimated_value_dzd']} DA | Tickets ouverts: {rep['open_tickets_count']}",
        f"Budget travaux prioritaires estime: {rep['estimated_priority_budget_dzd']} DA",
        "---------------------------------------------------------------------",
        "TRAVAUX PRIORITAIRES :",
    ]
    for w in rep["priority_works"]:
        lines.append(f"- [{w['urgency'].upper()}] {w['ticket']} ({w['room_code']}): {w['description']} ~ {w['estimated_dzd']} DA")
    pdf = simple_pdf_bytes("R13 SUNSET - Rapport Annuel d'Etat du Patrimoine (PA-04)", lines)
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": "attachment; filename=rapport_annuel_patrimoine.pdf"},
    )


@router.get("/reports/occupancy")
def get_occupancy_report(db: Session = Depends(get_db)):
    return monthly_occupancy_report(db)


@router.get("/reports/occupancy.csv")
def export_occupancy_csv(db: Session = Depends(get_db)):
    rep = monthly_occupancy_report(db)
    csv_text = occupancy_csv(rep)
    return Response(
        content=csv_text,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": "attachment; filename=rapport_occupation_r13.csv"},
    )


@router.get("/reports/occupancy.pdf")
def export_occupancy_pdf(db: Session = Depends(get_db)):
    rep = monthly_occupancy_report(db)
    lines = [
        f"Taux moyen d'occupation: {rep['average_occupancy_pct']}% | Salles: {rep['total_rooms']} | Sous-utilisees: {rep['underutilized_count']}",
        "---------------------------------------------------------------------",
        "DETAIL PAR SALLE (Code | Type | Reservations | Heures | Taux):",
    ]
    for r in rep["rooms"][:38]:
        flag = " [SOUS-UTILISEE]" if r["underutilized"] else ""
        lines.append(f"{r['code']:10s} | {r['space_type']:7s} | {r['bookings_count']:3d} res | {r['booked_hours']:5.1f}h | {r['occupancy_pct']:5.1f}%{flag}")
    pdf = simple_pdf_bytes("R13 SUNSET - Rapport Mensuel d'Occupation (CA-05)", lines)
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": "attachment; filename=rapport_occupation_r13.pdf"},
    )


class UnitPatchIn(BaseModel):
    name: str | None = None
    floors: int | None = None
    surface_m2: int | None = None
    built_year: int | None = None
    condition_state: str | None = None
    estimated_value_dzd: int | None = None
    affectation: str | None = None

@router.patch("/patrimoine/units/{code}", response_model=BuildingUnitOut)
def patch_unit(
    code: str,
    payload: UnitPatchIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_maintenance(actor.role):
        raise HTTPException(403, "Unit modification restricted to A3/N1/N2/N3")
    u = db.execute(select(BuildingUnit).where(BuildingUnit.code == code)).scalar_one_or_none()
    if not u:
        raise HTTPException(404, f"Unit {code} not found")
    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(u, k, v)
    add_audit(db, actor.login, actor.role.value, "patrimoine.unit_updated", "building_unit", code, str(data))
    db.commit()
    db.refresh(u)
    return u

@router.delete("/patrimoine/units/{code}")
def delete_unit(
    code: str,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_maintenance(actor.role):
        raise HTTPException(403, "Unit deletion restricted to A3/N1/N2/N3")
    u = db.execute(select(BuildingUnit).where(BuildingUnit.code == code)).scalar_one_or_none()
    if not u:
        raise HTTPException(404, f"Unit {code} not found")
    db.delete(u)
    add_audit(db, actor.login, actor.role.value, "patrimoine.unit_deleted", "building_unit", code, u.name)
    db.commit()
    return {"deleted": True, "code": code}
