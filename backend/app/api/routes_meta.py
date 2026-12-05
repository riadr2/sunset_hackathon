from datetime import datetime, timezone
from typing import Any
from pydantic import BaseModel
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


_COMPILED_TT_CACHE = None

@router.get("/timetables/programs")
def list_timetable_programs(db: Session = Depends(get_db)):
    rows = db.execute(
        select(Reservation.group_name, Reservation.department, func.count())
        .where(Reservation.usage == "cours_regulier", Reservation.group_name != "")
        .group_by(Reservation.group_name, Reservation.department)
        .order_by(Reservation.department, Reservation.group_name)
    ).all()
    programs = [
        {"program": grp, "department": dept, "entries_count": cnt}
        for grp, dept, cnt in rows
    ]
    return {
        "total_programs": len(programs),
        "total_entries": sum(p["entries_count"] for p in programs),
        "pdf_conflicts_detected": 0,
        "programs": programs,
        "conflicts": [],
    }



class VaultUserCreateIn(BaseModel):
    role: str
    name: str
    login: str
    department: str
    password: str = "sunset-demo"
    powers: str = ""
    totp_enabled: bool = False

class VaultUserUpdateIn(BaseModel):
    name: str | None = None
    role: str | None = None
    department: str | None = None
    password: str | None = None
    powers: str | None = None
    totp_enabled: bool | None = None

@router.get("/vault/users")
def list_vault_users(
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_maintenance(actor.role):
        raise HTTPException(403, "User directory restricted to A3/N1/N2/N3")
    users = db.execute(select(DemoUser).order_by(DemoUser.role, DemoUser.login)).scalars().all()
    return [
        {
            "id": u.id,
            "role": u.role,
            "name": u.name,
            "login": u.login,
            "department": u.department,
            "powers": u.powers,
            "totp_enabled": u.totp_enabled,
        }
        for u in users
    ]

@router.post("/vault/users", status_code=201)
def create_vault_user(
    payload: VaultUserCreateIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_maintenance(actor.role):
        raise HTTPException(403, "Account creation restricted to A3/N1/N2/N3")
    clean = payload.login.strip().lower()
    if db.execute(select(DemoUser).where(DemoUser.login == clean)).scalar_one_or_none():
        raise HTTPException(409, f"User {clean} already exists")
    
    from app.core.auth import hash_password
    u = DemoUser(
        role=payload.role.strip().upper(),
        name=payload.name.strip(),
        login=clean,
        department=payload.department.strip(),
        powers=payload.powers.strip() or f"Permissions for {payload.role}",
        password_hash=hash_password(payload.password),
        totp_enabled=payload.totp_enabled,
    )
    db.add(u)
    add_audit(db, actor.login, actor.role.value, "user.created", "demo_user", clean, payload.name)
    db.commit()
    db.refresh(u)
    return {"id": u.id, "login": u.login, "name": u.name, "role": u.role}

@router.patch("/vault/users/{user_id}")
def update_vault_user(
    user_id: int,
    payload: VaultUserUpdateIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_maintenance(actor.role):
        raise HTTPException(403, "Account update restricted to A3/N1/N2/N3")
    u = db.get(DemoUser, user_id)
    if not u:
        raise HTTPException(404, "User not found")
    
    data = payload.model_dump(exclude_unset=True)
    if "password" in data and data["password"]:
        from app.core.auth import hash_password
        u.password_hash = hash_password(data.pop("password"))
    for k, v in data.items():
        setattr(u, k, v)
    
    add_audit(db, actor.login, actor.role.value, "user.updated", "demo_user", u.login, str(data))
    db.commit()
    db.refresh(u)
    return {"id": u.id, "login": u.login, "name": u.name, "role": u.role}

@router.delete("/vault/users/{user_id}")
def delete_vault_user(
    user_id: int,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_maintenance(actor.role):
        raise HTTPException(403, "Account deletion restricted to A3/N1/N2/N3")
    u = db.get(DemoUser, user_id)
    if not u:
        raise HTTPException(404, "User not found")
    if u.login == actor.login:
        raise HTTPException(400, "Cannot delete your own active account")
    db.delete(u)
    add_audit(db, actor.login, actor.role.value, "user.deleted", "demo_user", u.login, u.name)
    db.commit()
    return {"deleted": True, "login": u.login}

@router.get("/vault/export-json")
def export_campus_json(
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_maintenance(actor.role):
        raise HTTPException(403, "Campus export restricted to A3/N1/N2/N3")
    
    units = [
        {
            "code": u.code, "name": u.name, "unit_type": u.unit_type,
            "parent_code": u.parent_code, "floors": u.floors, "surface_m2": u.surface_m2,
            "built_year": u.built_year, "condition_state": u.condition_state,
            "estimated_value_dzd": u.estimated_value_dzd, "affectation": u.affectation,
            "plan_filename": u.plan_filename,
        }
        for u in db.execute(select(BuildingUnit)).scalars()
    ]
    rooms = [
        {
            "code": r.code, "name": r.name, "space_type": r.space_type,
            "building_code": r.building_code, "building_name": r.building_name,
            "floor": r.floor, "capacity_nom": r.capacity_nom, "capacity_max": r.capacity_max,
            "equip_vp": r.equip_vp, "equip_tbi": r.equip_tbi, "equip_clim": r.equip_clim,
            "equip_pmr": r.equip_pmr, "equip_reseau": r.equip_reseau,
            "department": r.department, "manager": r.manager, "status": r.status,
            "surface_m2": r.surface_m2, "built_year": r.built_year,
        }
        for r in db.execute(select(Room)).scalars()
    ]
    users = [
        {
            "role": u.role, "name": u.name, "login": u.login,
            "department": u.department, "powers": u.powers, "totp_enabled": u.totp_enabled,
        }
        for u in db.execute(select(DemoUser)).scalars()
    ]
    rules = [
        {"usage_type": r.usage_type, "label": r.label, "rank": r.rank, "auto_confirm": r.auto_confirm}
        for r in db.execute(select(PriorityRule)).scalars()
    ]
    
    return {
        "version": "1.0",
        "institution": "Université Badji Mokhtar – Annaba",
        "campus": "Sidi Amar",
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "exported_by": actor.name,
        "units": units,
        "rooms": rooms,
        "users": users,
        "priority_rules": rules,
    }

class CampusRestoreIn(BaseModel):
    units: list[dict[str, Any]] = []
    rooms: list[dict[str, Any]] = []
    users: list[dict[str, Any]] = []
    priority_rules: list[dict[str, Any]] = []

@router.post("/vault/import-json")
def import_campus_json(
    payload: CampusRestoreIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_maintenance(actor.role):
        raise HTTPException(403, "Campus restore restricted to A3/N1/N2/N3")
    
    from app.core.auth import hash_password
    default_pw_hash = hash_password("sunset-demo")
    
    # Update or insert building units
    for u in payload.units:
        existing_u = db.execute(select(BuildingUnit).where(BuildingUnit.code == u["code"])).scalar_one_or_none()
        if existing_u:
            for k, v in u.items():
                if hasattr(existing_u, k):
                    setattr(existing_u, k, v)
        else:
            db.add(BuildingUnit(**u))
    db.flush()
    
    # Update or insert rooms
    for r in payload.rooms:
        existing_r = db.execute(select(Room).where(Room.code == r["code"])).scalar_one_or_none()
        if existing_r:
            for k, v in r.items():
                if hasattr(existing_r, k):
                    setattr(existing_r, k, v)
        else:
            db.add(Room(**r))
    db.flush()
    
    # Update or insert users
    for u in payload.users:
        clean = u["login"].strip().lower()
        existing_user = db.execute(select(DemoUser).where(DemoUser.login == clean)).scalar_one_or_none()
        if existing_user:
            existing_user.name = u.get("name", existing_user.name)
            existing_user.role = u.get("role", existing_user.role)
            existing_user.department = u.get("department", existing_user.department)
            existing_user.powers = u.get("powers", existing_user.powers)
            existing_user.totp_enabled = u.get("totp_enabled", existing_user.totp_enabled)
        else:
            db.add(DemoUser(
                role=u.get("role", "A1"),
                name=u.get("name", "New User"),
                login=clean,
                department=u.get("department", "Faculté de Technologie"),
                powers=u.get("powers", "Permissions"),
                password_hash=default_pw_hash,
                totp_enabled=u.get("totp_enabled", False),
            ))
    db.flush()
    
    # Update or insert priority rules
    for pr in payload.priority_rules:
        existing_pr = db.get(PriorityRule, pr["usage_type"])
        if existing_pr:
            existing_pr.rank = pr.get("rank", existing_pr.rank)
            existing_pr.auto_confirm = pr.get("auto_confirm", existing_pr.auto_confirm)
        else:
            db.add(PriorityRule(**pr))
            
    add_audit(db, actor.login, actor.role.value, "campus.restored_json", "system", "UBMA", f"Restored {len(payload.rooms)} rooms, {len(payload.units)} units")
    db.commit()
    return {
        "status": "ok",
        "units_processed": len(payload.units),
        "rooms_processed": len(payload.rooms),
        "users_processed": len(payload.users),
    }


@router.get("/dashboard/overview")
def admin_dashboard_overview(
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_maintenance(actor.role):
        raise HTTPException(403, "Admin Dashboard restricted to A3/N1/N2/N3")

    from datetime import timedelta
    from app.models import (
        AfterHoursPass,
        BenchBooking,
        ExamProposal,
        GearCustody,
        GuardSweepLog,
        LabBench,
        LostItem,
    )
    from app.services.search import as_utc

    now = datetime.now(timezone.utc)
    today_iso = now.date().isoformat()

    rooms = list(db.execute(select(Room)).scalars())
    reservations = list(db.execute(select(Reservation)).scalars())
    tickets = list(db.execute(select(MaintenanceTicket)).scalars())
    lost_items = list(db.execute(select(LostItem)).scalars())
    gear_items = list(db.execute(select(GearCustody)).scalars())
    sweeps_today = list(
        db.execute(select(GuardSweepLog).where(GuardSweepLog.sweep_date == today_iso)).scalars()
    )
    passes_active = db.scalar(
        select(func.count()).select_from(AfterHoursPass).where(AfterHoursPass.status == "active")
    ) or 0
    benches = list(db.execute(select(LabBench)).scalars())
    bench_bookings = list(
        db.execute(select(BenchBooking).where(BenchBooking.status == "active", BenchBooking.ends_at >= now)).scalars()
    )
    exam_cohorts = db.scalar(select(func.count()).select_from(ExamProposal)) or 0

    # Rooms breakdown by type
    type_counts: dict[str, int] = {}
    for r in rooms:
        type_counts[r.space_type] = type_counts.get(r.space_type, 0) + 1

    # Rooms & Seats by Faculty
    fac_map: dict[str, dict] = {}
    for r in rooms:
        fac = getattr(r, "faculty", None) or "Faculté de Technologie"
        entry = fac_map.setdefault(fac, {"faculty": fac, "rooms": 0, "seats": 0, "maintenance": 0})
        entry["rooms"] += 1
        entry["seats"] += r.capacity_nom
        if r.status == "maintenance":
            entry["maintenance"] += 1

    # 5-Day (Sun..Thu) Activity Series across upcoming teaching week
    start_day = now.date()
    while start_day.weekday() != 6:  # next Sunday (or today if Sunday)
        if start_day.weekday() == 6:
            break
        start_day += timedelta(days=1)

    day_names = ["Sun", "Mon", "Tue", "Wed", "Thu"]
    weekly_load = []
    for idx in range(5):
        d = start_day + timedelta(days=idx)
        d_iso = d.isoformat()
        day_res = [
            rv for rv in reservations
            if rv.status in ("confirmee", "demandee") and as_utc(rv.starts_at).date().isoformat() == d_iso
        ]
        weekly_load.append({
            "day": day_names[idx],
            "date": d_iso,
            "total": len(day_res),
            "exams": sum(1 for rv in day_res if rv.usage == "examen"),
            "events": sum(1 for rv in day_res if rv.usage == "evenement"),
        })

    # Tickets breakdown
    t_declared = sum(1 for t in tickets if t.status == "declared")
    t_planned = sum(1 for t in tickets if t.status == "planned")
    t_progress = sum(1 for t in tickets if t.status == "in_progress")
    t_closed = sum(1 for t in tickets if t.status == "closed")
    t_urgent = sum(1 for t in tickets if t.status != "closed" and t.urgency == "haute")
    total_maint_dzd = sum(t.final_cost_dzd or t.quote_dzd for t in tickets)

    # Keys & Gear
    gear_out = [g for g in gear_items if g.status == "checked_out"]
    gear_overdue = [g for g in gear_out if as_utc(g.due_back_at) < now]

    # Events & Bookings
    active_bookings = [rv for rv in reservations if rv.status in ("confirmee", "demandee", "arbitrage")]
    events_count = sum(1 for rv in active_bookings if rv.usage == "evenement")
    exams_count = sum(1 for rv in active_bookings if rv.usage == "examen")
    arbitrage_count = sum(1 for rv in active_bookings if rv.status == "arbitrage")

    # Energy estimate
    total_area = sum(max(30, r.surface_m2) for r in rooms)
    est_daily_kwh = round(len(active_bookings) * 0.45 + total_area * 0.025, 1)

    return {
        "rooms_total": len(rooms),
        "rooms_available": sum(1 for r in rooms if r.status == "disponible"),
        "rooms_maintenance": sum(1 for r in rooms if r.status == "maintenance"),
        "total_seats": sum(r.capacity_nom for r in rooms),
        "total_surface_m2": total_area,
        "type_breakdown": [{"type": k, "count": v} for k, v in sorted(type_counts.items(), key=lambda x: -x[1])],
        "faculty_breakdown": sorted(fac_map.values(), key=lambda x: -x["rooms"]),
        "weekly_load": weekly_load,
        "tickets": {
            "total": len(tickets),
            "open": len(tickets) - t_closed,
            "declared": t_declared,
            "planned": t_planned,
            "in_progress": t_progress,
            "closed": t_closed,
            "urgent_open": t_urgent,
            "total_cost_dzd": total_maint_dzd,
        },
        "bookings": {
            "total_active": len(active_bookings),
            "events": events_count,
            "exams": exams_count,
            "exam_cohorts": exam_cohorts,
            "arbitrage": arbitrage_count,
        },
        "lost_found": {
            "open": sum(1 for x in lost_items if x.status == "open"),
            "returned": sum(1 for x in lost_items if x.status == "returned"),
        },
        "keys_gear": {
            "checked_out": len(gear_out),
            "overdue": len(gear_overdue),
        },
        "guard_sweep": {
            "swept_today": len(sweeps_today),
            "active_passes": passes_active,
        },
        "lab_benches": {
            "total": len(benches),
            "allocated": len({b.bench_id for b in bench_bookings}),
        },
        "energy": {
            "est_daily_kwh": est_daily_kwh,
        },
    }
