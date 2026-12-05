"""M1 SA-03: Multi-criteria search with < 300ms SLA."""
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.schemas.search import SearchResult
from app.services.search import find_adjacent_pairs, parse_slot, search_rooms

router = APIRouter(tags=["search"])


@router.get("/rooms/search", response_model=SearchResult)
def search(
    types: str = Query("", description="Comma-separated: amphi,td_tp,labo,reunion,visio,sport"),
    min_capacity: int = Query(0, ge=0),
    equipment: str = Query("", description="Comma-separated: vp,tbi,clim,pmr,reseau"),
    building: str = Query(""),
    faculty: str = Query(""),
    department: str = Query(""),
    bloc: str = Query(""),
    for_usage: str = Query(""),
    date_from: str = Query(""),
    time_from: str = Query(""),
    date_to: str = Query(""),
    time_to: str = Query(""),
    q: str = Query(""),
    free_now_only: bool = Query(False),
    include_all: bool = Query(False, description="Keep occupied/maintenance rooms with computed slot_state (for Floorplan)"),
    db: Session = Depends(get_db),
):
    slot = parse_slot(date_from, time_from, date_to, time_to)
    rooms, ms = search_rooms(
        db,
        types=[t.strip() for t in types.split(",") if t.strip()],
        min_capacity=min_capacity,
        equipment=[e.strip() for e in equipment.split(",") if e.strip()],
        building=building.strip(),
        faculty=faculty.strip(),
        department=department.strip(),
        bloc=bloc.strip(),
        for_usage=for_usage.strip(),
        slot=slot,
        query=q.strip(),
        free_now_only=free_now_only,
        include_all=include_all,
    )
    pairs = []
    if min_capacity >= 40 and len(rooms) < 3:
        pairs = find_adjacent_pairs(
            db,
            min_capacity=min_capacity,
            types=[t.strip() for t in types.split(",") if t.strip()],
            equipment=[e.strip() for e in equipment.split(",") if e.strip()],
            building=building.strip(),
            faculty=faculty.strip(),
            department=department.strip(),
            for_usage=for_usage.strip(),
            slot=slot,
        )
    return SearchResult(
        rooms=rooms,
        total=len(rooms),
        query_ms=round(ms, 2),
        budget_ms=settings.search_budget_ms,
        within_budget=ms < settings.search_budget_ms,
        pairs=pairs,
    )
