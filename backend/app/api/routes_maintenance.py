"""M4 Maintenance (MA-01..04) + M9 Contracts & R7 MGx Budget Mock (MA-05..07)."""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.routes_bookings import publish_event
from app.core.auth import Actor, require_actor
from app.core.security import can_manage_maintenance
from app.db.session import get_db
from app.models import MaintenanceTicket, PreventiveContract
from app.schemas.booking import (
    ContractIn,
    ContractOut,
    TicketCloseIn,
    TicketIn,
    TicketOut,
    TicketPlanIn,
    TicketProgressIn,
)
from app.services import tickets as T
from app.services.booking import BookingError, add_audit
from app.services.search import as_utc

router = APIRouter(tags=["maintenance"])


def _mask_costs(t: MaintenanceTicket, hide: bool) -> TicketOut:
    out = TicketOut.model_validate(t)
    if hide:
        out.quote_dzd = 0
        out.final_cost_dzd = 0
        out.r7_mgx_status = "none"
    return out


@router.post("/tickets", response_model=TicketOut, status_code=201)
def create_ticket(
    payload: TicketIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    """MA-01: Open to all logged-in roles (A1..N4)."""
    try:
        t = T.declare_ticket(db, payload, actor)
    except BookingError as exc:
        raise HTTPException(exc.code, exc.message)
    db.commit()
    db.refresh(t)
    publish_event({"type": "ticket", "action": "declared", "number": t.number, "room_code": t.room_code})
    return TicketOut.model_validate(t)


@router.get("/tickets", response_model=list[TicketOut])
def list_tickets(
    status: str = "",
    room_code: str = "",
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    stmt = select(MaintenanceTicket).order_by(MaintenanceTicket.created_at.desc())
    if room_code:
        stmt = stmt.where(MaintenanceTicket.room_code == room_code)
    if status:
        stmt = stmt.where(MaintenanceTicket.status == status)
    rows = list(db.execute(stmt).scalars())
    is_mgr = can_manage_maintenance(actor.role)
    if not is_mgr:
        return [_mask_costs(t, hide=True) for t in rows if t.declarer == actor.login]
    return [_mask_costs(t, hide=False) for t in rows]


@router.get("/tickets/{number}", response_model=TicketOut)
def get_ticket(
    number: str,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    t = db.execute(select(MaintenanceTicket).where(MaintenanceTicket.number == number)).scalar_one_or_none()
    if not t:
        raise HTTPException(404, f"Ticket {number} introuvable")
    hide = not can_manage_maintenance(actor.role)
    if hide and t.declarer != actor.login:
        raise HTTPException(403, "Accès refusé à ce ticket")
    return _mask_costs(t, hide=hide)


@router.post("/tickets/{number}/plan")
def plan_ticket(
    number: str,
    payload: TicketPlanIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_maintenance(actor.role):
        raise HTTPException(403, "Planification réservée à A3/N1/N2/N3 (RBAC)")
    try:
        t, impacted = T.plan_ticket(db, number, payload, actor)
    except BookingError as exc:
        raise HTTPException(exc.code, exc.message)
    db.commit()
    db.refresh(t)
    publish_event({"type": "ticket", "action": "planned", "number": t.number, "room_code": t.room_code})
    return {"ticket": TicketOut.model_validate(t), "impacted_reservations": impacted}


@router.post("/tickets/{number}/progress", response_model=TicketOut)
def progress_ticket(
    number: str,
    payload: TicketProgressIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_maintenance(actor.role):
        raise HTTPException(403, "Suivi d'avancement réservé à A3/N1/N2/N3")
    try:
        t = T.progress_ticket(db, number, payload, actor)
    except BookingError as exc:
        raise HTTPException(exc.code, exc.message)
    db.commit()
    db.refresh(t)
    publish_event({"type": "ticket", "action": "progress", "number": t.number, "room_code": t.room_code})
    return TicketOut.model_validate(t)


@router.post("/tickets/{number}/close", response_model=TicketOut)
def close_ticket(
    number: str,
    payload: TicketCloseIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_maintenance(actor.role):
        raise HTTPException(403, "Clôture réservée à A3/N1/N2/N3")
    try:
        t = T.close_ticket(db, number, payload, actor)
    except BookingError as exc:
        raise HTTPException(exc.code, exc.message)
    db.commit()
    db.refresh(t)
    publish_event({"type": "ticket", "action": "closed", "number": t.number, "room_code": t.room_code})
    return TicketOut.model_validate(t)


@router.post("/mocks/r7-mgx/validate")
def r7_mgx_validate_mock(quote_dzd: int):
    """MA-06: Simulated R7 MGx REST budget approval service."""
    decision = T.mock_r7_mgx_budget(quote_dzd)
    return {
        "system": "R7 MGx / SYGFIP (Mock)",
        "quote_dzd": quote_dzd,
        "decision": decision,
        "motif": "Budget conforme au plafond annuel" if decision == "accord" else "Dépassement plafond (200 000 DA) — validation rectorale requise",
    }


@router.get("/contracts", response_model=list[ContractOut])
def list_contracts(db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    rows = list(db.execute(select(PreventiveContract).order_by(PreventiveContract.next_due_at)).scalars())
    return [
        ContractOut(
            id=c.id,
            provider=c.provider,
            subject=c.subject,
            frequency_days=c.frequency_days,
            covered_rooms=c.covered_rooms,
            last_check_at=c.last_check_at,
            next_due_at=c.next_due_at,
            is_due_soon=(as_utc(c.next_due_at) - now).days <= 14,
        )
        for c in rows
    ]


@router.post("/contracts", response_model=ContractOut, status_code=201)
def create_contract(
    payload: ContractIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_maintenance(actor.role):
        raise HTTPException(403, "Création de contrat réservée à A3/N1/N2/N3")
    last_u = as_utc(payload.last_check_at)
    due = last_u + timedelta(days=payload.frequency_days)
    c = PreventiveContract(
        provider=payload.provider,
        subject=payload.subject,
        frequency_days=payload.frequency_days,
        covered_rooms=payload.covered_rooms,
        last_check_at=last_u,
        next_due_at=due,
    )
    db.add(c)
    add_audit(db, actor.login, actor.role.value, "contract.created", "contract", payload.provider, payload.subject)
    db.commit()
    db.refresh(c)
    now = datetime.now(timezone.utc)
    return ContractOut(
        id=c.id,
        provider=c.provider,
        subject=c.subject,
        frequency_days=c.frequency_days,
        covered_rooms=c.covered_rooms,
        last_check_at=c.last_check_at,
        next_due_at=c.next_due_at,
        is_due_soon=(as_utc(c.next_due_at) - now).days <= 14,
    )
