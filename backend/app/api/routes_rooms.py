"""M1 SA-02: Rooms Catalog & CRUD (Read: All; Create/Edit: A3/N1-N3 only)."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.auth import Actor, require_actor
from app.core.security import can_manage_rooms
from app.db.session import get_db
from app.models import BuildingUnit, MaintenanceTicket, Room
from app.schemas.room import RoomCreate, RoomOut, RoomPatch
from app.services.booking import add_audit
from app.services.search import EQ_KEYS, TYPE_LABELS, find_adjacent_pairs, floor_label, parse_slot

router = APIRouter(prefix="/rooms", tags=["rooms"])


def _room_out(db: Session, r: Room) -> RoomOut:
    open_tk = db.scalar(
        select(func.count())
        .select_from(MaintenanceTicket)
        .where(MaintenanceTicket.room_code == r.code, MaintenanceTicket.status != "closed")
    ) or 0
    total_cost = db.scalar(
        select(func.coalesce(func.sum(MaintenanceTicket.final_cost_dzd), 0))
        .where(MaintenanceTicket.room_code == r.code)
    ) or 0

    return RoomOut(
        code=r.code,
        name=r.name,
        space_type=r.space_type,
        type_label=TYPE_LABELS.get(r.space_type, r.space_type),
        faculty=r.faculty,
        bloc=r.bloc,
        building_code=r.building_code,
        building_name=r.building_name,
        floor=r.floor,
        floor_label=floor_label(r.floor),
        capacity_nom=r.capacity_nom,
        capacity_max=r.capacity_max,
        equipment={k: getattr(r, f"equip_{k}") for k in EQ_KEYS},
        department=r.department,
        manager=r.manager,
        status=r.status,
        surface_m2=r.surface_m2,
        built_year=r.built_year,
        active_tickets_count=open_tk,
        total_maintenance_cost_dzd=int(total_cost),
        software_tags=r.software_tags or "",
        updated_at=r.updated_at,
    )


@router.get("", response_model=list[RoomOut])
def list_rooms(db: Session = Depends(get_db)):
    rooms = list(db.execute(select(Room).order_by(Room.code)).scalars())
    if not rooms:
        return []

    # Single aggregated query for all rooms (Kills the 792 N+1 SQL queries!)
    tk_rows = db.execute(
        select(
            MaintenanceTicket.room_code,
            func.count().filter(MaintenanceTicket.status != "closed").label("open_count"),
            func.coalesce(func.sum(MaintenanceTicket.final_cost_dzd), 0).label("total_cost"),
        )
        .group_by(MaintenanceTicket.room_code)
    ).all()
    tk_map = {row.room_code: (row.open_count, int(row.total_cost)) for row in tk_rows}

    out = []
    for r in rooms:
        open_tk, total_cost = tk_map.get(r.code, (0, 0))
        out.append(
            RoomOut(
                code=r.code,
                name=r.name,
                space_type=r.space_type,
                type_label=TYPE_LABELS.get(r.space_type, r.space_type),
                faculty=r.faculty,
                bloc=r.bloc,
                building_code=r.building_code,
                building_name=r.building_name,
                floor=r.floor,
                floor_label=floor_label(r.floor),
                capacity_nom=r.capacity_nom,
                capacity_max=r.capacity_max,
                equipment={k: getattr(r, f"equip_{k}", False) for k in EQ_KEYS},
                department=r.department,
                manager=r.manager,
                status=r.status,
                surface_m2=r.surface_m2,
                built_year=r.built_year,
                active_tickets_count=open_tk,
                total_maintenance_cost_dzd=total_cost,
                software_tags=r.software_tags or "",
        updated_at=r.updated_at,
            )
        )
    return out


@router.get("/pairing")
def room_pairing(
    capacity: int = 80,
    date_from: str = "",
    time_from: str = "",
    building: str = "",
    db: Session = Depends(get_db),
):
    slot = parse_slot(date_from, time_from)
    return {"pairs": find_adjacent_pairs(db, min_capacity=capacity, building=building, slot=slot)}


@router.get("/{code}", response_model=RoomOut)
def room_detail(code: str, db: Session = Depends(get_db)):
    r = db.execute(select(Room).where(Room.code == code)).scalar_one_or_none()
    if not r:
        raise HTTPException(404, f"Salle {code} introuvable")
    return _room_out(db, r)


@router.post("", response_model=RoomOut, status_code=201)
def create_room(
    payload: RoomCreate,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_rooms(actor.role):
        raise HTTPException(403, f"Le rôle {actor.role.value} ne peut pas créer de salle (A3/N* requis)")
    if db.execute(select(Room).where(Room.code == payload.code)).scalar_one_or_none():
        raise HTTPException(409, f"La salle {payload.code} existe déjà")

    bld = db.execute(
        select(BuildingUnit).where(BuildingUnit.code == payload.building_code, BuildingUnit.unit_type == "batiment")
    ).scalar_one_or_none()
    if not bld:
        raise HTTPException(422, f"Bâtiment {payload.building_code} introuvable")

    r = Room(
        code=payload.code.strip().upper(),
        name=payload.name.strip(),
        space_type=payload.space_type,
        faculty=payload.faculty,
        bloc=payload.bloc or bld.name,
        building_code=bld.code,
        building_name=bld.name,
        floor=payload.floor,
        capacity_nom=payload.capacity_nom,
        capacity_max=payload.capacity_max,
        equip_vp=bool(payload.equipment.get("vp", False)),
        equip_whiteboard=bool(payload.equipment.get("whiteboard", True)),
        equip_chalkboard=bool(payload.equipment.get("chalkboard", False)),
        equip_tbi=bool(payload.equipment.get("tbi", False)),
        equip_clim=bool(payload.equipment.get("clim", False)),
        equip_pmr=bool(payload.equipment.get("pmr", False)),
        equip_reseau=bool(payload.equipment.get("reseau", True)),
        department=payload.department,
        manager=payload.manager,
        status=payload.status,
        surface_m2=payload.surface_m2,
        built_year=payload.built_year,
        software_tags=payload.software_tags or "",
    )
    db.add(r)
    add_audit(db, actor.login, actor.role.value, "room.created", "room", r.code, r.name)
    db.commit()
    db.refresh(r)
    return _room_out(db, r)


@router.patch("/{code}", response_model=RoomOut)
def patch_room(
    code: str,
    payload: RoomPatch,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_rooms(actor.role):
        raise HTTPException(403, f"Le rôle {actor.role.value} ne peut pas modifier les salles (A3/N* requis)")
    r = db.execute(select(Room).where(Room.code == code)).scalar_one_or_none()
    if not r:
        raise HTTPException(404, f"Salle {code} introuvable")

    data = payload.model_dump(exclude_unset=True)
    new_nom = data.get("capacity_nom", r.capacity_nom)
    new_max = data.get("capacity_max", r.capacity_max)
    if new_max < new_nom:
        raise HTTPException(422, "capacity_max doit être >= capacity_nom")

    if "building_code" in data:
        bld = db.execute(
            select(BuildingUnit).where(BuildingUnit.code == data["building_code"], BuildingUnit.unit_type == "batiment")
        ).scalar_one_or_none()
        if not bld:
            raise HTTPException(422, f"Bâtiment {data['building_code']} introuvable")
        r.building_code = bld.code
        r.building_name = bld.name
        data.pop("building_code")

    if "equipment" in data and data["equipment"] is not None:
        eq = data.pop("equipment")
        for k in EQ_KEYS:
            if k in eq:
                setattr(r, f"equip_{k}", bool(eq[k]))

    for k, v in data.items():
        setattr(r, k, v)

    add_audit(db, actor.login, actor.role.value, "room.updated", "room", r.code, f"status={r.status}")
    db.commit()
    db.refresh(r)
    return _room_out(db, r)


@router.delete("/{code}", status_code=200)
def delete_room(
    code: str,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if not can_manage_rooms(actor.role):
        raise HTTPException(403, "Room deletion restricted to A3/N1/N2/N3")
    r = db.execute(select(Room).where(Room.code == code)).scalar_one_or_none()
    if not r:
        raise HTTPException(404, f"Room {code} not found")
    db.delete(r)
    add_audit(db, actor.login, actor.role.value, "room.deleted", "room", code, r.name)
    db.commit()
    return {"deleted": True, "code": code}
