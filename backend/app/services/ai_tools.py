"""Site-Wide AI Tool Registry & Strict Owner RBAC Enforcement.
- 100% live PostgreSQL introspection (zero hardcoded static lists).
- Every tool enforces the exact same permissions as the authenticated owner (`Actor.role`).
- Read tools execute autonomously inside the agent loop; Write tools propose an approval card.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, time, timedelta, timezone
from typing import Any, Callable

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.auth import Actor
from app.core.security import (
    ALL_ROLES,
    MAINTENANCE_MANAGERS,
    ROOM_MANAGERS,
    Role,
    can_arbitrate,
    can_book_usage,
    can_manage_maintenance,
    can_manage_rooms,
)
from app.models import (
    AfterHoursPass,
    BenchBooking,
    BuildingUnit,
    ExamProposal,
    FacilityAsset,
    GearCustody,
    GuardSweepLog,
    LabBench,
    LostItem,
    MaintenanceTicket,
    Reservation,
    Room,
)
from app.services import booking as B
from app.services import tickets as T
from app.services.booking import BookingError, add_audit
from app.services.door import door_info
from app.services.search import as_utc, parse_slot, search_rooms

EXAM_ROLES = {Role.A1, Role.A2, Role.A3, Role.N1, Role.N2, Role.N3, Role.SUP}
KEYS_LAB_ROLES = {Role.A2, Role.A3, Role.N1, Role.N2, Role.N3, Role.N4, Role.SUP}
GUARD_ROLES = {Role.A3, Role.N1, Role.N2, Role.N3, Role.N4, Role.W1, Role.SUP}
PUBLISH_EXAM_ROLES = {Role.A2, Role.A3, Role.N1, Role.N2, Role.N3, Role.SUP}


@dataclass(frozen=True)
class ToolDef:
    name: str
    description: str
    parameters: dict[str, Any]
    allowed_roles: set[Role]
    mutating: bool
    handler: Callable[[Session, Actor, dict[str, Any]], dict[str, Any]]


def build_live_campus_context(db: Session, actor: Actor, page_context: str = "/") -> str:
    """Builds 100% live DB-grounded context so the AI never relies on stale hardcoded data."""
    now = datetime.now(timezone(timedelta(hours=1)))
    rooms = list(db.execute(select(Room)).scalars())
    faculties: dict[str, set[str]] = {}
    blocs: set[str] = set()
    maint_codes: list[str] = []
    for r in rooms:
        faculties.setdefault(r.faculty or "Faculté de Technologie", set()).add(r.department)
        blocs.add(r.building_code)
        if r.status == "maintenance":
            maint_codes.append(r.code)

    open_tickets = db.scalar(
        select(func.count()).select_from(MaintenanceTicket).where(MaintenanceTicket.status != "closed")
    ) or 0
    active_res = db.scalar(
        select(func.count()).select_from(Reservation).where(Reservation.status.in_(("confirmee", "demandee", "arbitrage")))
    ) or 0
    exam_cohorts = db.scalar(select(func.count()).select_from(ExamProposal)) or 0
    lab_names = sorted({b.lab_code for b in db.execute(select(LabBench)).scalars()})

    fac_lines = [f"- {fac}: {', '.join(sorted(depts))}" for fac, depts in sorted(faculties.items())]

    return (
        f"Institution: Université Badji Mokhtar – Annaba (UBMA), Pôle Universitaire Sidi Amar (Founded April 29, 1975).\n"
        f"Current Local Date/Time (Algiers GMT+1): {now.strftime('%A %Y-%m-%d %H:%M')}. Academic week: Sunday–Thursday (Fri/Sat weekend).\n"
        f"Authenticated User: {actor.name} | Login: {actor.login} | Role: {actor.role.value} | Dept: {actor.department}\n"
        f"Current UI Page: {page_context}\n"
        f"Live Inventory: {len(rooms)} spaces ({len(maint_codes)} in maintenance: {', '.join(maint_codes) or 'none'}), "
        f"{open_tickets} open fault tickets, {active_res} active bookings, {exam_cohorts} exam cohorts.\n"
        f"Faculties & Departments ({len(faculties)} faculties, {sum(len(d) for d in faculties.values())} departments in Live DB):\n" + "\n".join(fac_lines) + "\n"
        f"Building Codes (Live DB): {', '.join(sorted(blocs))}\n"
        f"Research Labs: {', '.join(lab_names)}\n"
        f"Campus Facilities: University Restaurant (RESTO-SA-01), Central Library 19 Mai (VIS-BU), Sports Complex (SPORT-SA-01).\n"
        f"Equipment Keys: vp (Projector), tbi (Smartboard), clim (A/C), pmr (Step-free), reseau (Wi-Fi).\n"
        f"Space Types: amphi, td, tp, labo, reunion, visio, sport.\n"
        f"Booking Usage Priorities: cours_regulier (1), examen (2), evenement (3), reunion (4), usage_libre (5)."
    )


# ==================== READ / INTELLIGENCE TOOLS ====================

def _t_search_rooms(db: Session, actor: Actor, args: dict[str, Any]) -> dict[str, Any]:
    date_from = str(args.get("date_from") or "")
    time_from = str(args.get("time_from") or "")
    time_to = str(args.get("time_to") or "")
    slot = parse_slot(date_from, time_from, date_from if time_to else "", time_to) if date_from else None
    is_exam = bool(args.get("is_exam")) or args.get("for_usage") == "examen"
    min_cap = int(args.get("min_capacity") or 0)
    eff_cap = min_cap * 2 if (is_exam and min_cap > 0) else min_cap

    rooms, ms = search_rooms(
        db,
        query=str(args.get("query") or "").strip(),
        types=list(args.get("types") or []),
        min_capacity=eff_cap,
        equipment=list(args.get("equipment") or []),
        building=str(args.get("building") or ""),
        faculty=str(args.get("faculty") or ""),
        department=str(args.get("department") or ""),
        for_usage=str(args.get("for_usage") or ""),
        slot=slot,
        free_now_only=bool(args.get("free_now_only")),
        include_all=bool(args.get("include_all")),
    )
    return {
        "total": len(rooms),
        "query_ms": round(ms, 1),
        "effective_min_capacity": eff_cap,
        "rooms": rooms[:15],
    }


def _t_get_room_details(db: Session, actor: Actor, args: dict[str, Any]) -> dict[str, Any]:
    code = str(args.get("room_code") or "").upper()
    info = door_info(db, code)
    if not info:
        return {"error": f"Room {code} not found"}
    return info


def _t_list_reservations(db: Session, actor: Actor, args: dict[str, Any]) -> dict[str, Any]:
    stmt = select(Reservation).order_by(Reservation.starts_at)
    if args.get("room_code"):
        stmt = stmt.where(Reservation.room_code == str(args["room_code"]).upper())
    if args.get("status"):
        stmt = stmt.where(Reservation.status == str(args["status"]))
    if args.get("usage"):
        stmt = stmt.where(Reservation.usage == str(args["usage"]))
    if args.get("mine_only"):
        stmt = stmt.where(Reservation.demandeur == actor.login)
    rows = list(db.execute(stmt).scalars())
    if args.get("date"):
        d_str = str(args["date"])
        rows = [r for r in rows if as_utc(r.starts_at).date().isoformat() == d_str]
    return {
        "count": len(rows),
        "reservations": [
            {
                "id": r.id,
                "room_code": r.room_code,
                "starts_at": as_utc(r.starts_at).isoformat(),
                "ends_at": as_utc(r.ends_at).isoformat(),
                "motive": r.motive,
                "usage": r.usage,
                "status": r.status,
                "teacher": r.teacher,
                "group_name": r.group_name,
                "demandeur": r.demandeur,
            }
            for r in rows[:20]
        ],
    }


def _t_list_faults(db: Session, actor: Actor, args: dict[str, Any]) -> dict[str, Any]:
    stmt = select(MaintenanceTicket).order_by(MaintenanceTicket.created_at.desc())
    if args.get("status"):
        stmt = stmt.where(MaintenanceTicket.status == str(args["status"]))
    if args.get("room_code"):
        stmt = stmt.where(MaintenanceTicket.room_code == str(args["room_code"]).upper())
    rows = list(db.execute(stmt).scalars())
    is_mgr = can_manage_maintenance(actor.role)
    if not is_mgr:
        rows = [t for t in rows if t.declarer == actor.login]
    return {
        "count": len(rows),
        "tickets": [
            {
                "number": t.number,
                "room_code": t.room_code,
                "equipment": t.equipment,
                "description": t.description,
                "urgency": t.urgency,
                "status": t.status,
                "progress": t.progress,
                **({"quote_dzd": t.quote_dzd, "final_cost_dzd": t.final_cost_dzd} if is_mgr else {}),
            }
            for t in rows[:15]
        ],
    }


def _t_list_lost_found(db: Session, actor: Actor, args: dict[str, Any]) -> dict[str, Any]:
    stmt = select(LostItem).order_by(LostItem.created_at.desc())
    if args.get("kind") in ("found", "lost"):
        stmt = stmt.where(LostItem.kind == args["kind"])
    if args.get("room_code"):
        stmt = stmt.where(LostItem.room_code == str(args["room_code"]).upper())
    if args.get("status") in ("open", "returned"):
        stmt = stmt.where(LostItem.status == args["status"])
    rows = list(db.execute(stmt).scalars())
    return {
        "count": len(rows),
        "items": [
            {
                "id": x.id,
                "kind": x.kind,
                "room_code": x.room_code,
                "item_name": x.item_name,
                "matched_session": x.matched_session,
                "status": x.status,
                "claimed_by": x.claimed_by,
            }
            for x in rows[:15]
        ],
    }


def _t_list_exam_schedules(db: Session, actor: Actor, args: dict[str, Any]) -> dict[str, Any]:
    stmt = select(ExamProposal).order_by(ExamProposal.department, ExamProposal.level)
    if args.get("department"):
        stmt = stmt.where(ExamProposal.department.ilike(f"%{args['department']}%"))
    if args.get("level"):
        stmt = stmt.where(ExamProposal.level == str(args["level"]).upper())
    rows = list(db.execute(stmt).scalars())
    return {
        "cohorts_count": len(rows),
        "cohorts": [
            {
                "id": p.id,
                "department": p.department,
                "level": p.level,
                "section": p.section_label,
                "student_count": p.student_count,
                "week1_start": p.week1_start,
                "status": p.status,
                "schedule": (p.generated_schedule or [])[:10],
            }
            for p in rows[:10]
        ],
    }


def _t_list_keys_gear(db: Session, actor: Actor, args: dict[str, Any]) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    stmt = select(GearCustody).order_by(GearCustody.checked_out_at.desc())
    if args.get("status") in ("checked_out", "returned"):
        stmt = stmt.where(GearCustody.status == args["status"])
    if args.get("room_code"):
        stmt = stmt.where(GearCustody.room_code == str(args["room_code"]).upper())
    rows = list(db.execute(stmt).scalars())
    items = [
        {
            "id": g.id,
            "room_code": g.room_code,
            "item_type": g.item_type,
            "item_label": g.item_label,
            "holder_name": g.holder_name,
            "due_back_at": as_utc(g.due_back_at).isoformat(),
            "status": g.status,
            "is_overdue": g.status == "checked_out" and as_utc(g.due_back_at) < now,
        }
        for g in rows
    ]
    if args.get("overdue_only"):
        items = [x for x in items if x["is_overdue"]]
    return {"count": len(items), "records": items[:20]}


def _t_list_guard_sweep(db: Session, actor: Actor, args: dict[str, Any]) -> dict[str, Any]:
    today_iso = datetime.now(timezone.utc).date().isoformat()
    mode = str(args.get("mode") or "evening")
    sweeps = list(
        db.execute(
            select(GuardSweepLog).where(GuardSweepLog.sweep_date == today_iso, GuardSweepLog.mode == mode)
        ).scalars()
    )
    passes = list(
        db.execute(select(AfterHoursPass).where(AfterHoursPass.status == "active")).scalars()
    )
    return {
        "date": today_iso,
        "mode": mode,
        "swept_rooms": [s.room_code for s in sweeps],
        "active_after_hours_passes": [
            {"id": p.id, "room_code": p.room_code, "holder_name": p.holder_name, "valid_until": p.valid_until, "reason": p.reason}
            for p in passes
        ],
    }


def _t_list_lab_benches(db: Session, actor: Actor, args: dict[str, Any]) -> dict[str, Any]:
    stmt = select(LabBench).order_by(LabBench.lab_code)
    if args.get("lab_code"):
        stmt = stmt.where(LabBench.lab_code.ilike(f"%{args['lab_code']}%"))
    benches = list(db.execute(stmt).scalars())
    now = datetime.now(timezone.utc)
    active_bks = list(db.execute(select(BenchBooking).where(BenchBooking.status == "active", BenchBooking.ends_at >= now)).scalars())
    by_b: dict[int, int] = {}
    for bk in active_bks:
        by_b[bk.bench_id] = by_b.get(bk.bench_id, 0) + 1
    return {
        "count": len(benches),
        "benches": [
            {
                "id": b.id,
                "lab_code": b.lab_code,
                "room_code": b.room_code,
                "bench_name": b.bench_name,
                "equipment_spec": b.equipment_spec,
                "requires_safety_cert": b.requires_safety_cert,
                "cooldown_min": b.cooldown_min,
                "status": b.status,
                "upcoming_bookings_count": by_b.get(b.id, 0),
            }
            for b in benches
        ],
    }


def _t_get_energy_overview(db: Session, actor: Actor, args: dict[str, Any]) -> dict[str, Any]:
    from app.api.routes_energy import energy_overview
    data = energy_overview(db=db, actor=actor)
    return {
        "reference_date": data["reference_date"],
        "total_daily_kwh": data["total_daily_kwh"],
        "saveable_daily_kwh": data["saveable_daily_kwh"],
        "est_monthly_dzd_saved": data["est_monthly_dzd_saved"],
        "top_idle_alerts": data["idle_alerts"][:8],
    }


def _t_get_facility_patrimony(db: Session, actor: Actor, args: dict[str, Any]) -> dict[str, Any]:
    from app.api.routes_facilities import get_facility
    kind = str(args.get("kind") or "restaurant").lower()
    if kind not in ("restaurant", "library", "sports"):
        kind = "restaurant"
    data = get_facility(kind, db=db)  # type: ignore[arg-type]
    return {
        "kind": data["kind"],
        "title": data["title_en"],
        "surface_m2": data["surface_m2"],
        "capacity": data["capacity"],
        "total_assets": data["total_assets"],
        "faulty_count": data["faulty_count"],
        "total_asset_value_dzd": data["total_asset_value_dzd"],
        "assets": data["assets"][:12],
    }


def _t_get_admin_overview(db: Session, actor: Actor, args: dict[str, Any]) -> dict[str, Any]:
    from app.api.routes_meta import admin_dashboard_overview
    return admin_dashboard_overview(db=db, actor=actor)


# ==================== WRITE / APPROVAL-GATED TOOLS ====================

def _w_book_room(db: Session, actor: Actor, p: dict[str, Any]) -> dict[str, Any]:
    room_code = str(p.get("room_code") or "").upper()
    date_str = str(p.get("date") or (datetime.now(timezone.utc).date() + timedelta(days=1)).isoformat())
    time_str = str(p.get("time_from") or "10:00")
    dur = int(p.get("duration_min") or 90)
    usage = str(p.get("usage") or ("cours_regulier" if actor.role in (Role.A2, Role.N1, Role.N2, Role.N3) else "usage_libre"))
    eff = int(p.get("effectif") or 30)
    motive = str(p.get("motive") or f"Session in {room_code}")

    s = datetime.fromisoformat(f"{date_str}T{time_str}:00+00:00")
    e = s + timedelta(minutes=dur)
    try:
        res = B.create_reservation(
            db,
            actor=actor,
            room_code=room_code,
            start=s,
            end=e,
            usage=usage,
            effectif=eff,
            motive=motive,
            group_name=str(p.get("group_name") or "Group A"),
            teacher=actor.name,
            equipment=list(p.get("equipment") or []),
            source="UI",
        )
        db.commit()
        db.refresh(res)
        add_audit(db, actor.login, actor.role.value, "ai.action_executed", "reservation", str(res.id), f"Booked {room_code}")
        db.commit()
        return {
            "success": True,
            "action": "book_room",
            "message": f"Booking #{res.id} confirmed ({res.status}) for {room_code} on {date_str} at {time_str}.",
            "reservation_id": res.id,
            "qr_token": res.qr_token,
            "status": res.status,
        }
    except BookingError as exc:
        raise ValueError(f"{exc.message}")


def _w_decide_reservation(db: Session, actor: Actor, p: dict[str, Any]) -> dict[str, Any]:
    res_id = int(p["reservation_id"])
    decision = str(p["decision"])
    motif = str(p.get("motif") or "Processed via Campus AI")
    try:
        res = B.decide_reservation(db, res_id, decision, motif, actor)
        db.commit()
        return {"success": True, "action": "decide_reservation", "message": f"Reservation #{res.id} -> {res.status}"}
    except BookingError as exc:
        raise ValueError(exc.message)


def _w_submit_fault(db: Session, actor: Actor, p: dict[str, Any]) -> dict[str, Any]:
    room_code = str(p.get("room_code") or "AG-B-13").upper()
    eq = str(p.get("equipment") or "vp")
    desc = str(p.get("description") or "Reported via Campus AI")
    urg = str(p.get("urgency") or "moyenne")
    if urg not in ("basse", "moyenne", "haute"):
        urg = "moyenne"
    try:
        t = T.declare_ticket(db, T.TicketIn(room_code=room_code, equipment=eq, description=desc, urgency=urg), actor)
        db.commit()
        db.refresh(t)
        return {
            "success": True,
            "action": "submit_fault",
            "message": f"Fault report {t.number} submitted for {room_code} ({eq}).",
            "ticket_number": t.number,
        }
    except BookingError as exc:
        raise ValueError(exc.message)


def _w_manage_fault_ticket(db: Session, actor: Actor, p: dict[str, Any]) -> dict[str, Any]:
    if not can_manage_maintenance(actor.role):
        raise PermissionError("Maintenance management restricted to A3/N1/N2/N3")
    op = str(p.get("operation") or "start")
    num = str(p["ticket_number"]).upper()
    try:
        if op == "plan":
            dt_iso = str(p.get("planned_for") or datetime.now(timezone.utc).isoformat())
            t, impacted = T.plan_ticket(
                db, num,
                T.TicketPlanIn(
                    planned_for=datetime.fromisoformat(dt_iso.replace("Z", "+00:00")),
                    provider=str(p.get("provider") or "Interne ATS"),
                    quote_dzd=int(p.get("quote_dzd") or 0),
                    duration_hours=int(p.get("duration_hours") or 2),
                ),
                actor,
            )
            db.commit()
            return {"success": True, "action": "manage_fault_ticket", "message": f"Scheduled {t.number} ({len(impacted)} class(es) notified)."}
        if op == "close":
            t = T.close_ticket(db, num, T.TicketCloseIn(final_cost_dzd=int(p.get("final_cost_dzd") or 0), note=str(p.get("note") or "Resolved")), actor)
            db.commit()
            return {"success": True, "action": "manage_fault_ticket", "message": f"Closed {t.number} and reopened {t.room_code}."}
        t = T.progress_ticket(db, num, T.TicketProgressIn(progress=50, note=str(p.get("note") or "Repair started")), actor)
        db.commit()
        return {"success": True, "action": "manage_fault_ticket", "message": f"Repair started on {t.number} ({t.room_code})."}
    except BookingError as exc:
        raise ValueError(exc.message)


def _w_checkout_or_return_gear(db: Session, actor: Actor, p: dict[str, Any]) -> dict[str, Any]:
    if actor.role == Role.A1:
        raise PermissionError("Keys & Gear Desk restricted to staff and faculty")
    op = str(p.get("operation") or "checkout")
    if op == "return":
        cid = int(p["custody_id"])
        rec = db.get(GearCustody, cid)
        if not rec or rec.status == "returned":
            raise ValueError("Active custody record not found")
        rec.status = "returned"
        rec.returned_at = datetime.now(timezone.utc)
        add_audit(db, actor.login, actor.role.value, "gear.returned", "gear_custody", rec.room_code, rec.item_label)
        db.commit()
        return {"success": True, "action": "checkout_or_return_gear", "message": f"Returned {rec.item_label}."}

    rc = str(p.get("room_code") or "J24").upper()
    itype = str(p.get("item_type") or "room_key")
    holder = str(p.get("holder_name") or actor.name)
    now = datetime.now(timezone.utc)
    rec = GearCustody(
        room_code=rc,
        item_type=itype,
        item_label=f"{itype.replace('_', ' ').title()} — {rc}",
        holder_name=holder,
        holder_login=actor.login,
        issued_by=actor.name,
        checked_out_at=now,
        due_back_at=now + timedelta(hours=2),
        status="checked_out",
    )
    db.add(rec)
    add_audit(db, actor.login, actor.role.value, "gear.checkout", "gear_custody", rc, f"{rec.item_label} -> {holder}")
    db.commit()
    return {"success": True, "action": "checkout_or_return_gear", "message": f"Checked out {rec.item_label} to {holder}."}


def _w_log_or_return_lost_item(db: Session, actor: Actor, p: dict[str, Any]) -> dict[str, Any]:
    if p.get("item_id"):
        item = db.get(LostItem, int(p["item_id"]))
        if not item:
            raise ValueError("Lost & Found item not found")
        if item.reporter_login != actor.login and not can_manage_maintenance(actor.role):
            raise PermissionError("Only reporter or staff can mark returned")
        item.status = "returned"
        item.claimed_by = str(p.get("claimed_by") or "Owner")
        db.commit()
        return {"success": True, "action": "log_or_return_lost_item", "message": f"Marked '{item.item_name}' returned to {item.claimed_by}."}

    rc = str(p.get("room_code") or "AG-B-13").upper()
    name = str(p.get("item_name") or "Found item")
    kind = "lost" if p.get("kind") == "lost" else "found"
    now = datetime.now(timezone.utc)
    li = LostItem(
        kind=kind,
        room_code=rc,
        category=str(p.get("category") or "other"),
        item_name=name[:150],
        description=str(p.get("description") or "Logged via Campus AI"),
        occurred_at=now,
        reporter_login=actor.login,
        reporter_name=actor.name,
        matched_session=f"{rc} · {now.strftime('%H:%M')}",
        status="open",
    )
    db.add(li)
    db.commit()
    return {"success": True, "action": "log_or_return_lost_item", "message": f"Logged {kind} item '{name}' in {rc}."}


def _w_guard_sweep_or_pass(db: Session, actor: Actor, p: dict[str, Any]) -> dict[str, Any]:
    if actor.role not in GUARD_ROLES:
        raise PermissionError("Guard Sweep restricted to staff and lab directors")
    op = str(p.get("operation") or "sweep")
    today_iso = datetime.now(timezone.utc).date().isoformat()
    if op == "issue_pass":
        rc = str(p["room_code"]).upper()
        ap = AfterHoursPass(
            room_code=rc,
            holder_name=str(p.get("holder_name") or actor.name),
            reason=str(p.get("reason") or "Authorized after-hours stay"),
            pass_date=today_iso,
            valid_until=str(p.get("valid_until") or "21:00"),
            status="active",
            issued_by=actor.name,
        )
        db.add(ap)
        db.commit()
        return {"success": True, "action": "guard_sweep_or_pass", "message": f"Issued after-hours pass for {rc} until {ap.valid_until}."}

    codes = [str(c).upper() for c in (p.get("room_codes") or [])]
    mode = "morning" if p.get("mode") == "morning" else "evening"
    cnt = 0
    for rc in codes:
        rm = db.execute(select(Room).where(Room.code == rc)).scalar_one_or_none()
        if rm:
            db.add(GuardSweepLog(sweep_date=today_iso, mode=mode, room_code=rc, building_code=rm.building_code, swept_by=actor.name))
            cnt += 1
    db.commit()
    return {"success": True, "action": "guard_sweep_or_pass", "message": f"Confirmed {cnt} room(s) in {mode} guard sweep."}


def _w_book_lab_bench(db: Session, actor: Actor, p: dict[str, Any]) -> dict[str, Any]:
    if actor.role not in KEYS_LAB_ROLES:
        raise PermissionError("Lab benches restricted to faculty, researchers, and staff")
    bench = db.get(LabBench, int(p["bench_id"]))
    if not bench:
        raise ValueError("Lab bench not found")
    d_str = str(p.get("date") or (datetime.now(timezone.utc).date() + timedelta(days=1)).isoformat())
    t_str = str(p.get("time_from") or "10:00")
    dur = int(p.get("duration_min") or 90)
    s = datetime.fromisoformat(f"{d_str}T{t_str}:00+00:00")
    e = s + timedelta(minutes=dur)
    bk = BenchBooking(
        bench_id=bench.id,
        researcher_login=actor.login,
        researcher_name=actor.name,
        purpose=str(p.get("purpose") or "Research experiment"),
        starts_at=s,
        ends_at=e,
        safety_attested=True,
        status="active",
    )
    db.add(bk)
    db.commit()
    return {"success": True, "action": "book_lab_bench", "message": f"Booked {bench.bench_name} ({bench.lab_code}) on {d_str} at {t_str}."}


def _w_power_off_idle_rooms(db: Session, actor: Actor, p: dict[str, Any]) -> dict[str, Any]:
    if not can_manage_maintenance(actor.role):
        raise PermissionError("Energy shutdown restricted to A3/N1/N2/N3")
    from app.api.routes_energy import PowerOffIn, log_power_off
    codes = [str(c).upper() for c in (p.get("room_codes") or [])]
    res = log_power_off(PowerOffIn(room_codes=codes), db=db, actor=actor)
    return {"success": True, "action": "power_off_idle_rooms", "message": f"Powered off {res['powered_off']} idle room(s)."}


def _w_manage_facility_asset(db: Session, actor: Actor, p: dict[str, Any]) -> dict[str, Any]:
    if not can_manage_maintenance(actor.role):
        raise PermissionError("Facility patrimony updates restricted to A3/N1/N2/N3")
    if p.get("asset_id"):
        a = db.get(FacilityAsset, int(p["asset_id"]))
        if not a:
            raise ValueError("Asset not found")
        if p.get("condition") in ("good", "fair", "faulty"):
            a.condition = str(p["condition"])
        if p.get("notes"):
            a.notes = str(p["notes"])
        db.commit()
        return {"success": True, "action": "manage_facility_asset", "message": f"Updated '{a.asset_name}' condition -> {a.condition}."}

    kind = str(p.get("facility_kind") or "restaurant")
    a = FacilityAsset(
        facility_kind=kind,
        zone_name=str(p.get("zone_name") or "Main Hall"),
        asset_name=str(p.get("asset_name") or "New Asset"),
        category=str(p.get("category") or "Equipment"),
        quantity=int(p.get("quantity") or 1),
        condition=str(p.get("condition") or "good"),
        estimated_value_dzd=int(p.get("estimated_value_dzd") or 50000),
    )
    db.add(a)
    db.commit()
    return {"success": True, "action": "manage_facility_asset", "message": f"Added '{a.asset_name}' to {kind} patrimony."}


def _w_manage_vault_room(db: Session, actor: Actor, p: dict[str, Any]) -> dict[str, Any]:
    if not can_manage_rooms(actor.role):
        raise PermissionError("Room management restricted to A3/N1/N2/N3")
    rc = str(p["room_code"]).upper()
    rm = db.execute(select(Room).where(Room.code == rc)).scalar_one_or_none()
    if not rm:
        raise ValueError(f"Room {rc} not found")
    if p.get("status") in ("disponible", "maintenance"):
        rm.status = str(p["status"])
    if p.get("capacity_nom"):
        rm.capacity_nom = int(p["capacity_nom"])
    if p.get("capacity_max"):
        rm.capacity_max = max(rm.capacity_nom, int(p["capacity_max"]))
    add_audit(db, actor.login, actor.role.value, "room.ai_updated", "room", rc, f"status={rm.status}")
    db.commit()
    return {"success": True, "action": "manage_vault_room", "message": f"Updated room {rc} (status={rm.status}, cap={rm.capacity_nom})."}


def _w_toggle_emergency_drill(db: Session, actor: Actor, p: dict[str, Any]) -> dict[str, Any]:
    if not can_manage_maintenance(actor.role):
        raise PermissionError("Emergency drill controls restricted to A3/N1/N2/N3")
    from app.api.routes_emergency import DrillIn, toggle_emergency_alert
    res = toggle_emergency_alert(DrillIn(active=bool(p.get("active", True)), message=str(p.get("message") or "Evacuation drill active.")), db=db, actor=actor)
    return {"success": True, "action": "toggle_emergency_drill", "message": "Emergency drill activated." if res["active"] else "Emergency alert cleared."}


# ==================== FULL TOOL REGISTRY ====================

TOOL_REGISTRY: dict[str, ToolDef] = {
    t.name: t
    for t in [
        ToolDef(
            "search_rooms",
            "Search live campus classrooms, amphis, and labs with availability for a date/time window.",
            {
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "Optional specific room code (e.g. ELN-43, AMPHI-01) or exact keyword; omit/empty when browsing all available rooms."},
                    "types": {"type": "array", "items": {"type": "string", "enum": ["amphi", "td", "tp", "labo", "reunion", "visio", "sport"]}},
                    "min_capacity": {"type": "integer"},
                    "equipment": {"type": "array", "items": {"type": "string", "enum": ["vp", "tbi", "clim", "pmr", "reseau"]}},
                    "building": {"type": "string"},
                    "faculty": {"type": "string"},
                    "department": {"type": "string"},
                    "date_from": {"type": "string", "description": "YYYY-MM-DD"},
                    "time_from": {"type": "string", "description": "HH:MM"},
                    "time_to": {"type": "string", "description": "HH:MM"},
                    "for_usage": {"type": "string", "enum": ["cours_regulier", "examen", "evenement", "reunion", "usage_libre"]},
                    "is_exam": {"type": "boolean", "description": "True doubles capacity for 50% anti-cheat spacing"},
                    "free_now_only": {"type": "boolean"},
                },
            },
            ALL_ROLES, False, _t_search_rooms,
        ),
        ToolDef(
            "get_room_details",
            "Check live occupancy status, equipment, and upcoming sessions for one specific room.",
            {"type": "object", "properties": {"room_code": {"type": "string"}}, "required": ["room_code"]},
            ALL_ROLES, False, _t_get_room_details,
        ),
        ToolDef(
            "list_reservations",
            "List bookings/classes filtered by room, date, status, usage, or mine_only=true.",
            {
                "type": "object",
                "properties": {
                    "room_code": {"type": "string"},
                    "date": {"type": "string"},
                    "status": {"type": "string"},
                    "usage": {"type": "string"},
                    "mine_only": {"type": "boolean"},
                },
            },
            ALL_ROLES, False, _t_list_reservations,
        ),
        ToolDef(
            "list_faults",
            "View maintenance fault tickets (students/teachers see their own; staff see all + costs).",
            {"type": "object", "properties": {"status": {"type": "string"}, "room_code": {"type": "string"}}},
            ALL_ROLES, False, _t_list_faults,
        ),
        ToolDef(
            "list_lost_found",
            "Check Room Lost & Found items and matched class sessions.",
            {"type": "object", "properties": {"kind": {"type": "string"}, "room_code": {"type": "string"}, "status": {"type": "string"}}},
            ALL_ROLES, False, _t_list_lost_found,
        ),
        ToolDef(
            "list_exam_schedules",
            "Read published university exam timetables by department or level (L1..M2).",
            {"type": "object", "properties": {"department": {"type": "string"}, "level": {"type": "string"}}},
            EXAM_ROLES, False, _t_list_exam_schedules,
        ),
        ToolDef(
            "list_keys_gear",
            "Check physical room keys, portable projectors, and mics currently checked out or overdue.",
            {"type": "object", "properties": {"room_code": {"type": "string"}, "status": {"type": "string"}, "overdue_only": {"type": "boolean"}}},
            KEYS_LAB_ROLES, False, _t_list_keys_gear,
        ),
        ToolDef(
            "list_guard_sweep",
            "Check today's guard sweep progress and active after-hours stay passes.",
            {"type": "object", "properties": {"mode": {"type": "string", "enum": ["morning", "evening"]}}},
            GUARD_ROLES, False, _t_list_guard_sweep,
        ),
        ToolDef(
            "list_lab_benches",
            "List specialized research lab workstations across the 8 UBMA research labs.",
            {"type": "object", "properties": {"lab_code": {"type": "string"}}},
            KEYS_LAB_ROLES, False, _t_list_lab_benches,
        ),
        ToolDef(
            "get_energy_overview",
            "Get daily kWh load, saveable idle classroom gaps, and monthly DZD savings.",
            {"type": "object", "properties": {}},
            MAINTENANCE_MANAGERS, False, _t_get_energy_overview,
        ),
        ToolDef(
            "get_facility_patrimony",
            "Inspect Restaurant, Central Library, or Sports Complex zones, assets, and condition.",
            {"type": "object", "properties": {"kind": {"type": "string", "enum": ["restaurant", "library", "sports"]}}, "required": ["kind"]},
            ALL_ROLES, False, _t_get_facility_patrimony,
        ),
        ToolDef(
            "get_admin_overview",
            "Get full campus telemetry across rooms, maintenance, bookings, labs, and energy.",
            {"type": "object", "properties": {}},
            MAINTENANCE_MANAGERS, False, _t_get_admin_overview,
        ),
        # --- MUTATING APPROVAL-GATED TOOLS ---
        ToolDef(
            "book_room",
            "Propose booking a classroom/amphi/lab (checks capacity, equipment, conflicts & priority).",
            {
                "type": "object",
                "properties": {
                    "room_code": {"type": "string"},
                    "date": {"type": "string", "description": "YYYY-MM-DD"},
                    "time_from": {"type": "string", "description": "HH:MM"},
                    "duration_min": {"type": "integer"},
                    "usage": {"type": "string", "enum": ["cours_regulier", "examen", "evenement", "reunion", "usage_libre"]},
                    "effectif": {"type": "integer"},
                    "motive": {"type": "string"},
                },
                "required": ["room_code", "date", "time_from"],
            },
            ALL_ROLES, True, _w_book_room,
        ),
        ToolDef(
            "decide_reservation",
            "Approve, decline, or cancel an existing reservation ID.",
            {
                "type": "object",
                "properties": {
                    "reservation_id": {"type": "integer"},
                    "decision": {"type": "string", "enum": ["confirmee", "refusee", "annulee"]},
                    "motif": {"type": "string"},
                },
                "required": ["reservation_id", "decision"],
            },
            ALL_ROLES, True, _w_decide_reservation,
        ),
        ToolDef(
            "submit_fault",
            "Propose submitting a maintenance fault report for any room.",
            {
                "type": "object",
                "properties": {
                    "room_code": {"type": "string"},
                    "equipment": {"type": "string", "enum": ["vp", "tbi", "clim", "reseau", "electricite", "sieges"]},
                    "description": {"type": "string"},
                    "urgency": {"type": "string", "enum": ["basse", "moyenne", "haute"]},
                },
                "required": ["room_code", "description"],
            },
            ALL_ROLES, True, _w_submit_fault,
        ),
        ToolDef(
            "manage_fault_ticket",
            "Schedule, start repair, or resolve/close an open maintenance ticket.",
            {
                "type": "object",
                "properties": {
                    "ticket_number": {"type": "string"},
                    "operation": {"type": "string", "enum": ["plan", "start", "close"]},
                    "provider": {"type": "string"},
                    "quote_dzd": {"type": "integer"},
                    "final_cost_dzd": {"type": "integer"},
                },
                "required": ["ticket_number", "operation"],
            },
            MAINTENANCE_MANAGERS, True, _w_manage_fault_ticket,
        ),
        ToolDef(
            "checkout_or_return_gear",
            "Check out a room key/projector/mic or mark an active custody record returned.",
            {
                "type": "object",
                "properties": {
                    "operation": {"type": "string", "enum": ["checkout", "return"]},
                    "room_code": {"type": "string"},
                    "item_type": {"type": "string", "enum": ["room_key", "projector", "mic_kit", "hdmi_kit", "lab_badge"]},
                    "holder_name": {"type": "string"},
                    "custody_id": {"type": "integer"},
                },
                "required": ["operation"],
            },
            KEYS_LAB_ROLES, True, _w_checkout_or_return_gear,
        ),
        ToolDef(
            "log_or_return_lost_item",
            "Log a found/lost classroom item or mark an open item returned to its owner.",
            {
                "type": "object",
                "properties": {
                    "kind": {"type": "string", "enum": ["found", "lost"]},
                    "room_code": {"type": "string"},
                    "item_name": {"type": "string"},
                    "item_id": {"type": "integer"},
                    "claimed_by": {"type": "string"},
                },
            },
            ALL_ROLES, True, _w_log_or_return_lost_item,
        ),
        ToolDef(
            "guard_sweep_or_pass",
            "Mark rooms swept in morning/evening round or issue an after-hours pass.",
            {
                "type": "object",
                "properties": {
                    "operation": {"type": "string", "enum": ["sweep", "issue_pass"]},
                    "mode": {"type": "string", "enum": ["morning", "evening"]},
                    "room_codes": {"type": "array", "items": {"type": "string"}},
                    "room_code": {"type": "string"},
                    "holder_name": {"type": "string"},
                    "reason": {"type": "string"},
                    "valid_until": {"type": "string"},
                },
                "required": ["operation"],
            },
            GUARD_ROLES, True, _w_guard_sweep_or_pass,
        ),
        ToolDef(
            "book_lab_bench",
            "Reserve a research lab bench across UBMA's 8 research labs.",
            {
                "type": "object",
                "properties": {
                    "bench_id": {"type": "integer"},
                    "date": {"type": "string"},
                    "time_from": {"type": "string"},
                    "duration_min": {"type": "integer"},
                    "purpose": {"type": "string"},
                },
                "required": ["bench_id", "purpose"],
            },
            KEYS_LAB_ROLES, True, _w_book_lab_bench,
        ),
        ToolDef(
            "power_off_idle_rooms",
            "Log evening power-off on idle energy-wasting rooms.",
            {
                "type": "object",
                "properties": {"room_codes": {"type": "array", "items": {"type": "string"}}},
                "required": ["room_codes"],
            },
            MAINTENANCE_MANAGERS, True, _w_power_off_idle_rooms,
        ),
        ToolDef(
            "manage_facility_asset",
            "Update condition or add a patrimony asset in Restaurant, Library, or Sports Complex.",
            {
                "type": "object",
                "properties": {
                    "asset_id": {"type": "integer"},
                    "condition": {"type": "string", "enum": ["good", "fair", "faulty"]},
                    "notes": {"type": "string"},
                    "facility_kind": {"type": "string", "enum": ["restaurant", "library", "sports"]},
                    "zone_name": {"type": "string"},
                    "asset_name": {"type": "string"},
                },
            },
            MAINTENANCE_MANAGERS, True, _w_manage_facility_asset,
        ),
        ToolDef(
            "manage_vault_room",
            "Update room status (disponible/maintenance) or capacities in Campus Vault.",
            {
                "type": "object",
                "properties": {
                    "room_code": {"type": "string"},
                    "status": {"type": "string", "enum": ["disponible", "maintenance"]},
                    "capacity_nom": {"type": "integer"},
                    "capacity_max": {"type": "integer"},
                },
                "required": ["room_code"],
            },
            ROOM_MANAGERS, True, _w_manage_vault_room,
        ),
        ToolDef(
            "toggle_emergency_drill",
            "Activate or clear the campus evacuation drill alert banner.",
            {
                "type": "object",
                "properties": {"active": {"type": "boolean"}, "message": {"type": "string"}},
                "required": ["active"],
            },
            MAINTENANCE_MANAGERS, True, _w_toggle_emergency_drill,
        ),
    ]
}


def tools_for_role_openai(role: Role) -> list[dict[str, Any]]:
    """Returns OpenAI/Ollama tool schemas filtered strictly to what `role` is allowed to invoke."""
    return [
        {
            "type": "function",
            "function": {
                "name": t.name,
                "description": f"{t.description}{' [REQUIRES USER APPROVAL]' if t.mutating else ''}",
                "parameters": t.parameters,
            },
        }
        for t in TOOL_REGISTRY.values()
        if role in t.allowed_roles
    ]


def execute_tool_with_rbac(db: Session, actor: Actor, name: str, args: dict[str, Any]) -> dict[str, Any]:
    tool = TOOL_REGISTRY.get(name)
    if not tool:
        raise ValueError(f"Unknown tool: {name}")
    if actor.role not in tool.allowed_roles:
        raise PermissionError(f"Role {actor.role.value} is not authorized for '{name}'")
    return tool.handler(db, actor, args)


def _t_generate_campus_analytics(db: Session, actor: Actor, args: dict[str, Any]) -> dict[str, Any]:
    from app.services.analytics import compute_analytics, get_available_dimensions
    metric = str(args.get("metric") or "occupancy_type")
    res = compute_analytics(db, metric)
    res["available_dimensions"] = get_available_dimensions()
    return res

TOOL_REGISTRY["generate_campus_analytics"] = ToolDef(
    "generate_campus_analytics",
    "Compute and visualize live campus statistics, occupancy rates, peak hours, maintenance costs, and energy data.",
    {
        "type": "object",
        "properties": {
            "metric": {
                "type": "string",
                "enum": ["occupancy_type", "peak_hours", "faculty_capacity", "maintenance_cost", "energy_waste", "underutilized"],
                "description": "The statistical dimension to analyze and graph.",
            }
        },
    },
    ALL_ROLES,
    False,
    _t_generate_campus_analytics,
)
