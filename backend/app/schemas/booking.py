from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

UsageType = Literal["cours_regulier", "examen", "evenement", "reunion", "usage_libre"]


class LoginIn(BaseModel):
    login: str
    password: str


class TokenOut(BaseModel):
    token: str
    role: str
    name: str
    login: str
    department: str


class PriorityRuleOut(BaseModel):
    usage_type: str
    label: str
    rank: int
    auto_confirm: bool

    model_config = {"from_attributes": True}


class PriorityRuleUpdateIn(BaseModel):
    rank: int = Field(ge=1, le=10)
    auto_confirm: bool


class ReservationIn(BaseModel):
    room_code: str
    starts_at: datetime
    ends_at: datetime
    usage: UsageType
    effectif: int = Field(gt=0)
    motive: str = Field(min_length=3, max_length=200)
    group_name: str = ""
    teacher: str = ""
    equipment: list[str] = []
    source: Literal["UI", "R2", "R6"] = "UI"


class SeriesIn(ReservationIn):
    weeks: int = Field(default=12, ge=1, le=26)
    source: Literal["UI", "R2", "R6"] = "R2"


class DecisionIn(BaseModel):
    decision: Literal["confirmee", "refusee", "annulee"]
    motif: str = ""


class ReservationOut(BaseModel):
    id: int
    room_code: str
    starts_at: datetime
    ends_at: datetime
    usage: str
    effectif: int
    motive: str
    group_name: str
    teacher: str
    demandeur: str
    department: str
    status: str
    arbitrage_required: bool
    arbitrage_level: str
    displaced_reservation_id: int | None
    refus_motif: str
    series_id: str | None
    source: str
    qr_token: str
    workflow_timeline: list[dict[str, Any]]
    created_at: datetime

    model_config = {"from_attributes": True}


class AlternativesOut(BaseModel):
    alternatives: list[dict[str, Any]]


class TicketIn(BaseModel):
    room_code: str
    equipment: str = ""
    description: str = Field(min_length=4, max_length=600)
    urgency: Literal["basse", "moyenne", "haute"] = "moyenne"
    photo_data: str = ""


class TicketPlanIn(BaseModel):
    planned_for: datetime
    provider: str = Field(min_length=2, max_length=120)
    quote_dzd: int = Field(default=0, ge=0)
    duration_hours: int = Field(default=2, ge=1, le=72)
    validate_r7_mgx: bool = False


class TicketProgressIn(BaseModel):
    progress: int = Field(ge=0, le=100)
    note: str = ""


class TicketCloseIn(BaseModel):
    final_cost_dzd: int = Field(default=0, ge=0)
    note: str = ""


class TicketOut(BaseModel):
    number: str
    room_code: str
    equipment: str
    description: str
    urgency: str
    declarer: str
    photo_data: str
    status: str
    progress: int
    provider: str
    quote_dzd: int
    final_cost_dzd: int
    r7_mgx_status: str
    planned_start: datetime | None
    planned_end: datetime | None
    impacted_count: int
    workflow_timeline: list[dict[str, Any]]
    created_at: datetime
    closed_at: datetime | None

    model_config = {"from_attributes": True}


class ContractIn(BaseModel):
    provider: str = Field(min_length=2, max_length=120)
    subject: str = Field(min_length=3, max_length=200)
    frequency_days: int = Field(default=90, ge=7, le=365)
    covered_rooms: list[str]
    last_check_at: datetime


class ContractOut(BaseModel):
    id: int
    provider: str
    subject: str
    frequency_days: int
    covered_rooms: list[str]
    last_check_at: datetime
    next_due_at: datetime
    is_due_soon: bool = False


class NotificationOut(BaseModel):
    id: int
    login: str
    channel: str
    subject: str
    body: str
    link: str
    is_read: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class AuditLogOut(BaseModel):
    id: int
    actor: str
    actor_role: str
    action: str
    entity: str
    entity_id: str
    detail: str
    created_at: datetime

    model_config = {"from_attributes": True}
