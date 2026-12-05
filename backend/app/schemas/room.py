from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, model_validator

SpaceType = Literal["amphi", "td", "tp", "td_tp", "labo", "reunion", "visio", "sport"]
RoomStatus = Literal["disponible", "maintenance"]


class RoomOut(BaseModel):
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
    software_tags: str = ""
    active_tickets_count: int = 0
    total_maintenance_cost_dzd: int = 0
    updated_at: datetime | None = None


class RoomCreate(BaseModel):
    code: str = Field(min_length=2, max_length=16)
    name: str = Field(min_length=3, max_length=120)
    space_type: SpaceType
    faculty: str = "Faculté de Technologie"
    bloc: str = ""
    building_code: str = Field(min_length=1, max_length=16)
    floor: int = Field(ge=0, le=10)
    capacity_nom: int = Field(gt=0)
    capacity_max: int = Field(gt=0)
    equipment: dict[str, bool] = {}
    department: str = Field(min_length=2, max_length=120)
    manager: str = Field(min_length=2, max_length=120)
    status: RoomStatus = "disponible"
    surface_m2: int = Field(default=50, ge=0)
    built_year: int = Field(default=2010, ge=1950, le=2030)
    software_tags: str = ""

    @model_validator(mode="after")
    def _check_caps(self):
        if self.capacity_max < self.capacity_nom:
            raise ValueError("capacity_max doit être >= capacity_nom")
        return self


class RoomPatch(BaseModel):
    name: str | None = Field(default=None, min_length=3, max_length=120)
    space_type: SpaceType | None = None
    faculty: str | None = None
    bloc: str | None = None
    building_code: str | None = None
    floor: int | None = Field(default=None, ge=0, le=10)
    capacity_nom: int | None = Field(default=None, gt=0)
    capacity_max: int | None = Field(default=None, gt=0)
    equipment: dict[str, bool] | None = None
    department: str | None = None
    manager: str | None = None
    status: RoomStatus | None = None
    surface_m2: int | None = Field(default=None, ge=0)
    built_year: int | None = Field(default=None, ge=1950, le=2030)
    software_tags: str | None = None


class BuildingUnitOut(BaseModel):
    id: int
    code: str
    name: str
    unit_type: str
    parent_code: str | None
    floors: int
    surface_m2: int
    built_year: int
    software_tags: str = ""
    condition_state: str
    estimated_value_dzd: int
    affectation: str
    plan_filename: str
    plan_url: str

    model_config = {"from_attributes": True}


class BuildingUnitCreate(BaseModel):
    code: str = Field(min_length=2, max_length=24)
    name: str = Field(min_length=2, max_length=120)
    unit_type: Literal["universite", "faculte", "batiment", "bloc", "etage", "local"]
    parent_code: str | None = None
    floors: int = Field(default=1, ge=1, le=20)
    surface_m2: int = Field(default=0, ge=0)
    built_year: int = Field(default=2006, ge=1950, le=2030)
    condition_state: str = "Bon état"
    estimated_value_dzd: int = Field(default=0, ge=0)
    affectation: str = ""
