"""Meta, Auth, Priority Rules (N3), Audit Trail (Page 9), & Notifications (RE-06)."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.auth import Actor, optional_actor, require_actor
from app.core.security import Role, can_configure_priorities, can_manage_maintenance
from app.db.session import get_db
from app.models import (
    AuditEntry,
    BuildingUnit,
    DemoUser,
    MaintenanceTicket,
    Notification,
    PriorityRule,
    Reservation,
    Room,
)
from app.schemas.booking import (
    AuditLogOut,
    LoginIn,
    NotificationOut,
    PriorityRuleOut,
    PriorityRuleUpdateIn,
    TokenOut,
)
from app.schemas.room import BuildingUnitOut
from app.services.booking import add_audit

router = APIRouter(tags=["auth-meta"])





@router.get("/buildings", response_model=list[BuildingUnitOut])
def list_buildings(db: Session = Depends(get_db)):
    return list(
        db.execute(
            select(BuildingUnit)
            .where(BuildingUnit.unit_type == "batiment")
            .order_by(BuildingUnit.code)
        ).scalars()
    )


@router.get("/stats")
def get_stats(db: Session = Depends(get_db)):
    return {
        "faculty": "Faculté de Technologie — UBMA (Sidi Ammar)",
        "buildings": db.scalar(select(func.count()).select_from(BuildingUnit).where(BuildingUnit.unit_type == "batiment")),
        "rooms": db.scalar(select(func.count()).select_from(Room)),
        "rooms_maintenance": db.scalar(select(func.count()).select_from(Room).where(Room.status == "maintenance")),
        "reservations": db.scalar(select(func.count()).select_from(Reservation)),
        "pending_arbitrage": db.scalar(select(func.count()).select_from(Reservation).where(Reservation.status == "arbitrage")),
        "tickets": db.scalar(select(func.count()).select_from(MaintenanceTicket)),
        "open_tickets": db.scalar(select(func.count()).select_from(MaintenanceTicket).where(MaintenanceTicket.status != "closed")),
    }


@router.get("/priority-rules", response_model=list[PriorityRuleOut])
def list_priority_rules(db: Session = Depends(get_db)):
    return list(db.execute(select(PriorityRule).order_by(PriorityRule.rank)).scalars())


@router.patch("/priority-rules/{usage_type}", response_model=PriorityRuleOut)
def update_priority_rule(
    usage_type: str,
    payload: PriorityRuleUpdateIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_configure_priorities(actor.role):
        raise HTTPException(403, "Configuration des priorités réservée au Rectorat (N3)")
    rule = db.get(PriorityRule, usage_type)
    if not rule:
        raise HTTPException(404, f"Règle {usage_type} introuvable")
    rule.rank = payload.rank
    rule.auto_confirm = payload.auto_confirm
    add_audit(
        db, actor.login, actor.role.value, "priority_rule.updated", "priority_rule",
        usage_type, f"rank={payload.rank}, auto_confirm={payload.auto_confirm}",
    )
    db.commit()
    db.refresh(rule)
    return rule


@router.get("/audit-logs", response_model=list[AuditLogOut])
def get_audit_logs(
    limit: int = 80,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_maintenance(actor.role):
        raise HTTPException(403, "Journal d'audit réservé à A3/N1/N2/N3")
    return list(
        db.execute(select(AuditEntry).order_by(AuditEntry.created_at.desc()).limit(limit)).scalars()
    )


@router.get("/notifications", response_model=list[NotificationOut])
def my_notifications(
    channel: str = "in_app",
    db: Session = Depends(get_db),
    actor: Actor = Depends(optional_actor),
):
    stmt = select(Notification).where(Notification.login == actor.login)
    if channel != "all":
        stmt = stmt.where(Notification.channel == channel)
    return list(db.execute(stmt.order_by(Notification.created_at.desc()).limit(50)).scalars())


@router.get("/notifications/outbox", response_model=list[NotificationOut])
def simulated_outbox(
    channel: str = "",
    db: Session = Depends(get_db),
    actor: Actor = Depends(optional_actor),
):
    """Page 8 simulated Email & SMS dispatch log visible for the jury."""
    stmt = select(Notification).where(Notification.channel.in_(("email", "sms")))
    if channel in ("email", "sms"):
        stmt = stmt.where(Notification.channel == channel)
    return list(db.execute(stmt.order_by(Notification.created_at.desc()).limit(60)).scalars())


@router.post("/notifications/read-all")
def mark_notifications_read(
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    rows = db.execute(select(Notification).where(Notification.login == actor.login)).scalars()
    for n in rows:
        n.is_read = True
    db.commit()
    return {"read": True}


@router.get("/hierarchy")
def get_campus_hierarchy(db: Session = Depends(get_db)):
    """Full organized Sidi Amar Hierarchy: Faculty -> Departments & Blocs -> Room Counts."""
    rooms = list(db.execute(select(Room).order_by(Room.faculty, Room.building_code, Room.code)).scalars())
    fac_map: dict[str, dict] = {}
    for r in rooms:
        f = fac_map.setdefault(
            r.faculty,
            {"faculty": r.faculty, "room_count": 0, "departments": set(), "blocs": {}},
        )
        f["room_count"] += 1
        f["departments"].add(r.department)
        b = f["blocs"].setdefault(
            r.building_code,
            {"code": r.building_code, "name": r.bloc or r.building_name, "room_count": 0},
        )
        b["room_count"] += 1

    out = []
    for fac_name in (
        "Faculté de Technologie",
        "Faculté des Sciences",
        "Faculté des Sciences de la Terre",
        "Services Centraux",
    ):
        if fac_name not in fac_map:
            continue
        item = fac_map[fac_name]
        out.append(
            {
                "faculty": item["faculty"],
                "room_count": item["room_count"],
                "departments": sorted(item["departments"]),
                "blocs": sorted(item["blocs"].values(), key=lambda x: x["code"]),
            }
        )
    return out


@router.get("/timetables/programs")
def list_timetable_programs():
    import json
    from pathlib import Path
    cp = Path(__file__).resolve().parents[1] / "seed" / "ubma_timetables_compiled.json"
    if not cp.exists():
        return {"programs": [], "conflicts": []}
    data = json.loads(cp.read_text(encoding="utf-8"))
    return {
        "total_programs": data.get("total_programs", 0),
        "total_entries": data.get("total_entries", 0),
        "pdf_conflicts_detected": data.get("pdf_conflicts_detected", 0),
        "programs": data.get("programs", []),
        "conflicts": data.get("conflicts", []),
    }
