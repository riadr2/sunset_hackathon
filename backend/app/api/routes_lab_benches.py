"""Research & Lab Benches API (8 Verified UBMA Labs, Safety Gates & Cooldown Buffers)."""
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import Actor, require_actor
from app.core.security import Role
from app.db.session import get_db
from app.models import BenchBooking, LabBench
from app.services.booking import add_audit
from app.services.search import as_utc

router = APIRouter(prefix="/lab-benches", tags=["lab-benches"])
ALLOWED_ROLES = {Role.A2, Role.A3, Role.N1, Role.N2, Role.N3, Role.N4, Role.SUP}
CALIBRATION_ROLES = {Role.A3, Role.N1, Role.N2, Role.N3, Role.N4, Role.SUP}


class BenchBookIn(BaseModel):
    bench_id: int
    starts_at: datetime
    ends_at: datetime
    purpose: str = Field(min_length=3, max_length=200)
    safety_attested: bool = False


class BenchStatusIn(BaseModel):
    status: Literal["ready", "calibrating"]


def _check_access(actor: Actor) -> None:
    if actor.role not in ALLOWED_ROLES:
        raise HTTPException(403, "Research & Lab Benches is restricted to faculty, researchers, and staff")


@router.get("")
def list_benches(
    lab_code: str = "",
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    _check_access(actor)
    now = datetime.now(timezone.utc)
    stmt = select(LabBench).order_by(LabBench.lab_code, LabBench.id)
    if lab_code:
        stmt = stmt.where(LabBench.lab_code == lab_code)
    benches = list(db.execute(stmt).scalars())

    active_bookings = list(
        db.execute(
            select(BenchBooking)
            .where(BenchBooking.status == "active", BenchBooking.ends_at >= now)
            .order_by(BenchBooking.starts_at)
        ).scalars()
    )
    by_bench: dict[int, list[BenchBooking]] = {}
    for bk in active_bookings:
        by_bench.setdefault(bk.bench_id, []).append(bk)

    out = []
    for b in benches:
        bks = by_bench.get(b.id, [])
        current_bk = next((x for x in bks if as_utc(x.starts_at) <= now < as_utc(x.ends_at)), None)
        out.append(
            {
                "id": b.id,
                "lab_code": b.lab_code,
                "lab_name": b.lab_name,
                "room_code": b.room_code,
                "bench_name": b.bench_name,
                "equipment_spec": b.equipment_spec,
                "requires_safety_cert": b.requires_safety_cert,
                "cooldown_min": b.cooldown_min,
                "status": b.status,
                "in_use_now": current_bk is not None,
                "in_use_until": as_utc(current_bk.ends_at).isoformat() if current_bk else None,
                "last_calibrated_at": as_utc(b.last_calibrated_at).isoformat(),
                "upcoming_bookings": [
                    {
                        "id": x.id,
                        "researcher_name": x.researcher_name,
                        "purpose": x.purpose,
                        "starts_at": as_utc(x.starts_at).isoformat(),
                        "ends_at": as_utc(x.ends_at).isoformat(),
                    }
                    for x in bks[:4]
                ],
            }
        )
    return out


@router.get("/my-bookings")
def my_bench_bookings(
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    _check_access(actor)
    rows = list(
        db.execute(
            select(BenchBooking, LabBench)
            .join(LabBench, LabBench.id == BenchBooking.bench_id)
            .where(BenchBooking.researcher_login == actor.login)
            .order_by(BenchBooking.starts_at.desc())
        ).all()
    )
    return [
        {
            "id": bk.id,
            "bench_id": bk.bench_id,
            "lab_code": lb.lab_code,
            "room_code": lb.room_code,
            "bench_name": lb.bench_name,
            "purpose": bk.purpose,
            "starts_at": as_utc(bk.starts_at).isoformat(),
            "ends_at": as_utc(bk.ends_at).isoformat(),
            "status": bk.status,
        }
        for bk, lb in rows
    ]


@router.post("/book", status_code=201)
def book_bench(
    payload: BenchBookIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    _check_access(actor)
    bench = db.get(LabBench, payload.bench_id)
    if not bench:
        raise HTTPException(404, "Lab bench not found")
    if bench.status == "calibrating":
        raise HTTPException(409, f"{bench.bench_name} is currently undergoing calibration")
    if bench.requires_safety_cert and not payload.safety_attested:
        raise HTTPException(422, "Safety training confirmation is required for this bench")

    s = as_utc(payload.starts_at)
    e = as_utc(payload.ends_at)
    if e <= s:
        raise HTTPException(422, "End time must be after start time")

    buf = timedelta(minutes=bench.cooldown_min)
    existing = list(
        db.execute(
            select(BenchBooking).where(
                BenchBooking.bench_id == bench.id,
                BenchBooking.status == "active",
            )
        ).scalars()
    )
    for bk in existing:
        bs, be = as_utc(bk.starts_at), as_utc(bk.ends_at)
        if s < (be + buf) and (bs - buf) < e:
            free_after = (be + buf).strftime("%H:%M")
            raise HTTPException(
                409,
                f"Conflicts with booking or {bench.cooldown_min}m instrument cooldown (free after {free_after})",
            )

    rec = BenchBooking(
        bench_id=bench.id,
        researcher_login=actor.login,
        researcher_name=actor.name,
        purpose=payload.purpose.strip(),
        starts_at=s,
        ends_at=e,
        safety_attested=payload.safety_attested,
        status="active",
    )
    db.add(rec)
    add_audit(db, actor.login, actor.role.value, "lab_bench.booked", "lab_bench", bench.room_code, f"{bench.bench_name}: {rec.purpose}")
    db.commit()
    db.refresh(rec)
    return {"id": rec.id, "bench_name": bench.bench_name, "status": "active"}


@router.post("/bookings/{booking_id}/cancel")
def cancel_bench_booking(
    booking_id: int,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    _check_access(actor)
    bk = db.get(BenchBooking, booking_id)
    if not bk:
        raise HTTPException(404, "Booking not found")
    if bk.researcher_login != actor.login and actor.role not in CALIBRATION_ROLES:
        raise HTTPException(403, "Cannot cancel another researcher's booking")
    bk.status = "cancelled"
    db.commit()
    return {"id": bk.id, "status": "cancelled"}


@router.post("/{bench_id}/status")
def set_bench_status(
    bench_id: int,
    payload: BenchStatusIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if actor.role not in CALIBRATION_ROLES:
        raise HTTPException(403, "Calibration status reserved for Lab Director or Staff")
    bench = db.get(LabBench, bench_id)
    if not bench:
        raise HTTPException(404, "Lab bench not found")
    bench.status = payload.status
    if payload.status == "ready":
        bench.last_calibrated_at = datetime.now(timezone.utc)
    add_audit(db, actor.login, actor.role.value, f"lab_bench.{payload.status}", "lab_bench", bench.room_code, bench.bench_name)
    db.commit()
    return {"id": bench.id, "status": bench.status}
