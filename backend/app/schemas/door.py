from pydantic import BaseModel


class DoorSession(BaseModel):
    title: str
    group_name: str
    teacher: str
    starts_at: str
    ends_at: str


class DoorInfo(BaseModel):
    code: str
    name: str
    type_label: str
    floor_label: str
    building_name: str
    capacity_nom: int
    equipment: dict[str, bool]
    status: str
    now_state: str
    current: DoorSession | None
    next_free_from: str
    next_free_until: str | None
    next_sessions: list[DoorSession] = []
    manager: str
