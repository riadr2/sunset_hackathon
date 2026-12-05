from pydantic import BaseModel


class RankedRoom(BaseModel):
    code: str
    name: str
    space_type: str
    type_label: str
    faculty: str = ""
    bloc: str = ""
    building_code: str
    building_name: str
    floor: int
    floor_label: str
    capacity_nom: int
    capacity_max: int
    equipment: dict[str, bool]
    department: str
    manager: str
    status: str
    surface_m2: int
    built_year: int
    free_now: bool
    next_busy_at: str | None = None
    free_until: str | None = None
    slot_state: str = ""
    reclaimable: bool = False
    occupant_usage: str = ""
    occupant_motive: str = ""
    active_tickets_count: int = 0
    fit_pct: int | None = None
    software_tags: str = ""


class RoomPair(BaseModel):
    building_code: str
    floor: int
    floor_label: str
    combined_capacity: int
    room_a: RankedRoom
    room_b: RankedRoom


class SearchResult(BaseModel):
    rooms: list[RankedRoom]
    total: int
    query_ms: float
    budget_ms: float = 300.0
    within_budget: bool
    pairs: list[RoomPair] = []
