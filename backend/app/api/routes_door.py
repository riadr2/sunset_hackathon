"""Public Classroom Door Page + M6 RE-08 QR Code Reservation Verification."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import Reservation
from app.schemas.door import DoorInfo
from app.services.door import door_info

router = APIRouter(tags=["door-qr"])


@router.get("/salles/{code}/porte", response_model=DoorInfo)
def get_door_page(code: str, db: Session = Depends(get_db)):
    info = door_info(db, code)
    if not info:
        raise HTTPException(404, f"Salle {code} introuvable")
    return DoorInfo(**info)


@router.get("/verify/{qr_token}")
def verify_qr_pass(qr_token: str, db: Session = Depends(get_db)):
    """RE-08: Scanning the booking QR code validates the access pass."""
    res = db.execute(select(Reservation).where(Reservation.qr_token == qr_token)).scalar_one_or_none()
    if not res:
        raise HTTPException(404, "Pass QR invalide ou introuvable")
    return {
        "valid": res.status in ("confirmee", "demandee"),
        "qr_token": res.qr_token,
        "reservation_id": res.id,
        "room_code": res.room_code,
        "status": res.status,
        "usage": res.usage,
        "motive": res.motive,
        "demandeur": res.demandeur,
        "starts_at": res.starts_at.isoformat(),
        "ends_at": res.ends_at.isoformat(),
    }
