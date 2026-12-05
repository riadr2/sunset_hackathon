"""M4 + M9 Maintenance Service — W2 lifecycle, MA-01..06, R7 MGx mock."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.core.auth import Actor
from app.models import MaintenanceTicket, Room
from app.schemas.booking import TicketCloseIn, TicketIn, TicketPlanIn, TicketProgressIn
from app.services.booking import (
    BookingError,
    add_audit,
    notify_all_channels,
    notify_impacted_by_maintenance,
)
from app.services.search import as_utc


def declare_ticket(db: Session, payload: TicketIn, actor: Actor) -> MaintenanceTicket:
    room = db.execute(select(Room).where(Room.code == payload.room_code)).scalar_one_or_none()
    if not room:
        raise BookingError(404, f"Salle {payload.room_code} inconnue")

    existing = list(db.execute(select(MaintenanceTicket.number)).scalars())
    max_num = max((int(n.split("-")[1]) for n in existing if "-" in n), default=100)
    num = f"TCK-{max_num + 1}"
    now_iso = datetime.now(timezone.utc).isoformat()

    tl = [
        {"step": "Déclaration", "at": now_iso, "done": True, "actor": actor.login},
        {"step": "Planification", "at": None, "done": False, "actor": ""},
        {"step": "Intervention", "at": None, "done": False, "actor": ""},
        {"step": "Réception", "at": None, "done": False, "actor": ""},
    ]

    t = MaintenanceTicket(
        number=num,
        room_code=payload.room_code,
        equipment=payload.equipment,
        description=payload.description,
        urgency=payload.urgency,
        declarer=actor.login,
        photo_data=payload.photo_data,
        status="declared",
        progress=0,
        workflow_timeline=tl,
    )
    db.add(t)
    db.flush()

    notify_all_channels(
        db, actor.login,
        f"Accusé de réception — {t.number}",
        f"Votre signalement pour {payload.room_code} ({payload.urgency}) a été enregistré sous le numéro {t.number}.",
        f"/maintenance/{t.number}",
    )
    notify_all_channels(
        db, "benali@univ-annaba.dz",
        f"Nouvelle panne {t.urgency} — {payload.room_code}",
        f"{t.number} déclaré par {actor.name} : {payload.description}",
        "/maintenance",
    )
    add_audit(db, actor.login, actor.role.value, "ticket.declared", "ticket", t.number, f"{payload.room_code} ({payload.urgency})")
    return t


def mock_r7_mgx_budget(quote_dzd: int) -> str:
    """MA-06: Simulated R7 MGx budget validation (auto-accord <= 200,000 DA, else review/refus)."""
    return "accord" if quote_dzd <= 200_000 else "refus"


def plan_ticket(db: Session, number: str, payload: TicketPlanIn, actor: Actor) -> tuple[MaintenanceTicket, list[dict]]:
    t = db.execute(select(MaintenanceTicket).where(MaintenanceTicket.number == number)).scalar_one_or_none()
    if not t:
        raise BookingError(404, f"Ticket {number} introuvable")
    if t.status == "closed":
        raise BookingError(422, f"Le ticket {number} est déjà clôturé")

    start_u = as_utc(payload.planned_for)
    end_u = start_u + timedelta(hours=payload.duration_hours)
    now_iso = datetime.now(timezone.utc).isoformat()

    t.provider = payload.provider
    t.quote_dzd = payload.quote_dzd
    t.planned_start = start_u
    t.planned_end = end_u
    if payload.validate_r7_mgx:
        t.r7_mgx_status = mock_r7_mgx_budget(payload.quote_dzd)
        if t.r7_mgx_status == "refus":
            t.status = "declared"
            notify_all_channels(
                db,
                actor.login,
                f"R7 MGx : devis refuse ({t.number})",
                f"Devis de {payload.quote_dzd} DA refuse par R7 MGx (plafond 200 000 DA depasse). Revision requise.",
                "/faults",
            )
            add_audit(
                db, actor.login, actor.role.value, "ticket.r7_mgx_refused", "ticket", t.number,
                f"provider={payload.provider} quote={payload.quote_dzd} r7=refus",
            )
            return t, []
    t.status = "planned"

    room = db.execute(select(Room).where(Room.code == t.room_code)).scalar_one()
    room.status = "maintenance"  # MA-04 auto lock

    impacted_list = notify_impacted_by_maintenance(
        db, room, start_u, end_u, f"intervention {number} ({t.equipment or 'local'})"
    )
    t.impacted_count = len(impacted_list)

    tl = [dict(s) for s in (t.workflow_timeline or [])]
    for step in tl:
        if step["step"] == "Planification":
            step["at"] = now_iso
            step["done"] = True
            step["actor"] = actor.login
    t.workflow_timeline = tl
    flag_modified(t, 'workflow_timeline')

    notify_all_channels(
        db, t.declarer,
        f"Ticket {t.number} planifié",
        f"Intervention prévue le {start_u:%d/%m %H:%M} ({payload.provider}). La salle {t.room_code} est passée en maintenance.",
        "/maintenance",
    )
    add_audit(
        db, actor.login, actor.role.value, "ticket.planned", "ticket", t.number,
        f"provider={payload.provider} quote={payload.quote_dzd} impacted={len(impacted_list)} r7={t.r7_mgx_status}",
    )
    return t, impacted_list


def progress_ticket(db: Session, number: str, payload: TicketProgressIn, actor: Actor) -> MaintenanceTicket:
    t = db.execute(select(MaintenanceTicket).where(MaintenanceTicket.number == number)).scalar_one_or_none()
    if not t:
        raise BookingError(404, f"Ticket {number} introuvable")
    if t.status == "closed":
        raise BookingError(422, f"Le ticket {number} est déjà clôturé")

    now_iso = datetime.now(timezone.utc).isoformat()
    t.progress = payload.progress
    if payload.progress > 0:
        t.status = "in_progress"

    tl = [dict(s) for s in (t.workflow_timeline or [])]
    for step in tl:
        if step["step"] == "Intervention":
            step["at"] = now_iso
            step["done"] = True
            step["actor"] = actor.login
    t.workflow_timeline = tl
    flag_modified(t, 'workflow_timeline')

    notify_all_channels(
        db, t.declarer,
        f"Ticket {t.number} — Avancement {t.progress}%",
        f"Travaux à {t.progress}%. Note : {payload.note or 'En cours'}.",
        "/maintenance",
    )
    add_audit(db, actor.login, actor.role.value, "ticket.progress", "ticket", t.number, f"{t.progress}%")
    return t


def close_ticket(db: Session, number: str, payload: TicketCloseIn, actor: Actor) -> MaintenanceTicket:
    t = db.execute(select(MaintenanceTicket).where(MaintenanceTicket.number == number)).scalar_one_or_none()
    if not t:
        raise BookingError(404, f"Ticket {number} introuvable")

    now = datetime.now(timezone.utc)
    t.status = "closed"
    t.progress = 100
    t.final_cost_dzd = payload.final_cost_dzd
    t.closed_at = now

    tl = [dict(s) for s in (t.workflow_timeline or [])]
    for step in tl:
        if step["step"] in ("Planification", "Intervention", "Réception") and not step["done"]:
            step["at"] = now.isoformat()
            step["done"] = True
            step["actor"] = actor.login
    t.workflow_timeline = tl
    flag_modified(t, 'workflow_timeline')

    # Reopen room only if no other active planned/in_progress ticket keeps it locked
    other_active = db.execute(
        select(MaintenanceTicket).where(
            MaintenanceTicket.room_code == t.room_code,
            MaintenanceTicket.number != t.number,
            MaintenanceTicket.status.in_(("planned", "in_progress")),
        )
    ).scalars().first()
    if not other_active:
        room = db.execute(select(Room).where(Room.code == t.room_code)).scalar_one()
        room.status = "disponible"

    notify_all_channels(
        db, t.declarer,
        f"Ticket {t.number} clôturé",
        f"Travaux réceptionnés sur {t.room_code}. La salle est de nouveau disponible.",
        "/maintenance",
    )
    add_audit(db, actor.login, actor.role.value, "ticket.closed", "ticket", t.number, f"cost={payload.final_cost_dzd}")
    return t
