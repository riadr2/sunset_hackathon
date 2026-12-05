"""Complete CDC v6 Data Model — M1..M9 + FIDO2 Passkeys + TOTP 2FA + QR SSE Auth."""
from datetime import datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    JSON,
    SmallInteger,
    String,
    Text,
    event,
    func,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


SPACE_TYPES = ("amphi", "td", "tp", "td_tp", "labo", "reunion", "visio", "sport")
ROOM_STATUSES = ("disponible", "maintenance")
RES_STATUSES = ("demandee", "confirmee", "refusee", "annulee")
BLOCKING_STATUSES = ("demandee", "confirmee")
URGENCY_LEVELS = ("basse", "moyenne", "haute")


class BuildingUnit(Base):
    """M8 (PA-01..03): universite -> faculte -> batiment -> bloc -> etage -> local."""
    __tablename__ = "building_units"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(24), unique=True)
    name: Mapped[str] = mapped_column(String(120))
    unit_type: Mapped[str] = mapped_column(String(20))
    parent_code: Mapped[str | None] = mapped_column(String(24), nullable=True, default=None)
    floors: Mapped[int] = mapped_column(SmallInteger, default=1)
    surface_m2: Mapped[int] = mapped_column(Integer, default=0)
    built_year: Mapped[int] = mapped_column(SmallInteger, default=2005)
    condition_state: Mapped[str] = mapped_column(String(30), default="Bon état")
    estimated_value_dzd: Mapped[int] = mapped_column(Integer, default=0)
    affectation: Mapped[str] = mapped_column(String(120), default="")
    plan_filename: Mapped[str] = mapped_column(String(160), default="")
    plan_url: Mapped[str] = mapped_column(Text, default="")


class Room(Base):
    """M1 (SA-01..03) + M8 (PA-02/03): Fiche salle."""
    __tablename__ = "rooms"
    __table_args__ = (
        CheckConstraint("capacity_max >= capacity_nom", name="ck_rooms_cap"),
        Index("ix_rooms_search", "space_type", "faculty", "building_code", "capacity_nom", "status"),
    )

    code: Mapped[str] = mapped_column(String(16), primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    space_type: Mapped[str] = mapped_column(String(16))
    faculty: Mapped[str] = mapped_column(String(120), default="Faculté de Technologie")
    bloc: Mapped[str] = mapped_column(String(64), default="")
    building_code: Mapped[str] = mapped_column(String(16))
    building_name: Mapped[str] = mapped_column(String(120))
    floor: Mapped[int] = mapped_column(SmallInteger, default=0)
    capacity_nom: Mapped[int] = mapped_column(Integer)
    capacity_max: Mapped[int] = mapped_column(Integer)

    equip_vp: Mapped[bool] = mapped_column(Boolean, default=False)
    equip_whiteboard: Mapped[bool] = mapped_column(Boolean, default=True)
    equip_chalkboard: Mapped[bool] = mapped_column(Boolean, default=False)
    equip_tbi: Mapped[bool] = mapped_column(Boolean, default=False)
    equip_clim: Mapped[bool] = mapped_column(Boolean, default=False)
    equip_pmr: Mapped[bool] = mapped_column(Boolean, default=False)
    equip_reseau: Mapped[bool] = mapped_column(Boolean, default=True)
    equip_securite: Mapped[bool] = mapped_column(Boolean, default=True)
    software_tags: Mapped[str] = mapped_column(String(255), default="")

    department: Mapped[str] = mapped_column(String(120))
    manager: Mapped[str] = mapped_column(String(120))
    status: Mapped[str] = mapped_column(String(20), default="disponible")
    surface_m2: Mapped[int] = mapped_column(Integer, default=50)
    built_year: Mapped[int] = mapped_column(SmallInteger, default=2006)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class PriorityRule(Base):
    """RE-04 / N3 configurable priority ranks."""
    __tablename__ = "priority_rules"

    usage_type: Mapped[str] = mapped_column(String(24), primary_key=True)
    label: Mapped[str] = mapped_column(String(60))
    rank: Mapped[int] = mapped_column(SmallInteger)
    auto_confirm: Mapped[bool] = mapped_column(Boolean, default=False)


class Reservation(Base):
    """M2 (RE-01..08) + W1 + W3."""
    __tablename__ = "reservations"
    __table_args__ = (
        Index("ix_res_room_window", "room_code", "starts_at", "ends_at"),
        Index("ix_res_status", "status"),
        Index("ix_res_idem", "idempotency_key"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    room_code: Mapped[str] = mapped_column(ForeignKey("rooms.code", ondelete="CASCADE"))
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    motive: Mapped[str] = mapped_column(String(200))
    group_name: Mapped[str] = mapped_column(String(120), default="")
    teacher: Mapped[str] = mapped_column(String(120), default="")
    usage: Mapped[str] = mapped_column(String(24))
    effectif: Mapped[int] = mapped_column(Integer)
    required_equipment: Mapped[list[str]] = mapped_column(JSON, default=list)
    demandeur: Mapped[str] = mapped_column(String(120))
    department: Mapped[str] = mapped_column(String(120), default="Département Informatique")
    status: Mapped[str] = mapped_column(String(20), default="demandee")
    arbitrage_required: Mapped[bool] = mapped_column(Boolean, default=False)
    arbitrage_level: Mapped[str] = mapped_column(String(16), default="")
    displaced_reservation_id: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)
    refus_motif: Mapped[str] = mapped_column(String(240), default="")
    series_id: Mapped[str | None] = mapped_column(String(32), nullable=True, default=None)
    source: Mapped[str] = mapped_column(String(8), default="UI")
    idempotency_key: Mapped[str | None] = mapped_column(String(64), nullable=True, default=None)
    qr_token: Mapped[str] = mapped_column(String(40), default="")
    workflow_timeline: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class MaintenanceTicket(Base):
    """M4 (MA-01..04) + M9 (MA-05..06) + W2."""
    __tablename__ = "tickets"
    __table_args__ = (Index("ix_ticket_room_status", "room_code", "status"),)

    number: Mapped[str] = mapped_column(String(16), primary_key=True)
    room_code: Mapped[str] = mapped_column(ForeignKey("rooms.code", ondelete="CASCADE"))
    equipment: Mapped[str] = mapped_column(String(24), default="")
    description: Mapped[str] = mapped_column(Text)
    urgency: Mapped[str] = mapped_column(String(12))
    declarer: Mapped[str] = mapped_column(String(120))
    photo_data: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(16), default="declared")
    progress: Mapped[int] = mapped_column(Integer, default=0)
    provider: Mapped[str] = mapped_column(String(120), default="")
    quote_dzd: Mapped[int] = mapped_column(Integer, default=0)
    final_cost_dzd: Mapped[int] = mapped_column(Integer, default=0)
    r7_mgx_status: Mapped[str] = mapped_column(String(16), default="none")
    planned_start: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
    planned_end: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
    impacted_count: Mapped[int] = mapped_column(Integer, default=0)
    workflow_timeline: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)


class PreventiveContract(Base):
    """M9 (MA-07): Preventive maintenance contracts."""
    __tablename__ = "preventive_contracts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    provider: Mapped[str] = mapped_column(String(120))
    subject: Mapped[str] = mapped_column(String(200))
    frequency_days: Mapped[int] = mapped_column(Integer, default=90)
    covered_rooms: Mapped[list[str]] = mapped_column(JSON, default=list)
    last_check_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    next_due_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class DemoUser(Base):
    """7 CDC Accounts with Argon2id password + TOTP 2FA + Recovery Codes + Email OTP."""
    __tablename__ = "demo_users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    role: Mapped[str] = mapped_column(String(4))
    name: Mapped[str] = mapped_column(String(120))
    login: Mapped[str] = mapped_column(String(120), unique=True)
    department: Mapped[str] = mapped_column(String(120), default="Faculté de Technologie")
    powers: Mapped[str] = mapped_column(String(255))
    matricule: Mapped[str] = mapped_column(String(32), default="")
    title: Mapped[str] = mapped_column(String(120), default="")
    phone: Mapped[str] = mapped_column(String(32), default="")
    office: Mapped[str] = mapped_column(String(120), default="")
    bio: Mapped[str] = mapped_column(String(255), default="")
    specialty_modules: Mapped[list[str]] = mapped_column(JSON, default=list)
    password_hash: Mapped[str] = mapped_column(String(255), default="")
    totp_secret: Mapped[str] = mapped_column(String(64), default="")
    totp_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    recovery_codes_hashes: Mapped[list[str]] = mapped_column(JSON, default=list)
    email_otp_hash: Mapped[str] = mapped_column(String(128), default="")
    email_otp_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)


class WebAuthnCredential(Base):
    """FIDO2 / WebAuthn Passkey public key credential store."""
    __tablename__ = "webauthn_credentials"
    __table_args__ = (Index("ix_webauthn_user", "user_login"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_login: Mapped[str] = mapped_column(String(120))
    credential_id: Mapped[str] = mapped_column(Text, unique=True)
    public_key: Mapped[str] = mapped_column(Text)
    sign_count: Mapped[int] = mapped_column(Integer, default=0)
    aaguid: Mapped[str] = mapped_column(String(64), default="")
    device_name: Mapped[str] = mapped_column(String(120), default="Passkey appareil")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AuthChallenge(Base):
    """Single-use WebAuthn cryptographic challenge store."""
    __tablename__ = "auth_challenges"

    challenge_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    kind: Mapped[str] = mapped_column(String(24))  # webauthn_reg | webauthn_auth
    user_login: Mapped[str] = mapped_column(String(120), default="")
    challenge_b64: Mapped[str] = mapped_column(String(128))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    consumed: Mapped[bool] = mapped_column(Boolean, default=False)


class QrAuthSession(Base):
    """Cross-device QR SSE authentication bridge (120s TTL)."""
    __tablename__ = "qr_auth_sessions"

    session_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    status: Mapped[str] = mapped_column(String(16), default="pending")  # pending|scanned|approved|consumed
    approved_login: Mapped[str] = mapped_column(String(120), default="")
    jwt_token: Mapped[str] = mapped_column(Text, default="")
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Notification(Base):
    """RE-06 + Page 8: in_app (mandatory), email (test outbox), sms (simulated log)."""
    __tablename__ = "notifications"
    __table_args__ = (Index("ix_notif_login", "login", "is_read"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    login: Mapped[str] = mapped_column(String(120))
    channel: Mapped[str] = mapped_column(String(10), default="in_app")
    subject: Mapped[str] = mapped_column(String(200))
    body: Mapped[str] = mapped_column(Text, default="")
    link: Mapped[str] = mapped_column(String(120), default="")
    is_read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AuditEntry(Base):
    """Page 9 Security: immutable timestamped audit log."""
    __tablename__ = "audit_log"
    __table_args__ = (Index("ix_audit_created", "created_at"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    actor: Mapped[str] = mapped_column(String(120))
    actor_role: Mapped[str] = mapped_column(String(8), default="")
    action: Mapped[str] = mapped_column(String(64))
    entity: Mapped[str] = mapped_column(String(64))
    entity_id: Mapped[str] = mapped_column(String(64), default="")
    detail: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class LostItem(Base):
    """Room-linked Lost & Found with automatic class schedule matching."""
    __tablename__ = "lost_items"
    __table_args__ = (Index("ix_lost_room_status", "room_code", "status"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    kind: Mapped[str] = mapped_column(String(10))  # found | lost
    room_code: Mapped[str] = mapped_column(ForeignKey("rooms.code", ondelete="CASCADE"))
    category: Mapped[str] = mapped_column(String(24), default="other")
    item_name: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(Text, default="")
    photo_data: Mapped[str] = mapped_column(Text, default="")
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    reporter_login: Mapped[str] = mapped_column(String(120))
    reporter_name: Mapped[str] = mapped_column(String(120))
    matched_session: Mapped[str] = mapped_column(String(240), default="")
    status: Mapped[str] = mapped_column(String(16), default="open")  # open | returned
    claimed_by: Mapped[str] = mapped_column(String(120), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ExamProposal(Base):
    """Collaborative Student-Delegate + Teacher 2-Week Exam Timetable Plan."""
    __tablename__ = "exam_proposals"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    faculty: Mapped[str] = mapped_column(String(120))
    department: Mapped[str] = mapped_column(String(120))
    level: Mapped[str] = mapped_column(String(24))  # L1 | L2 | L3 | M1 | M2
    section_label: Mapped[str] = mapped_column(String(80), default="Section A")
    student_count: Mapped[int] = mapped_column(Integer, default=90)
    two_sections_merged: Mapped[bool] = mapped_column(Boolean, default=False)
    week1_start: Mapped[str] = mapped_column(String(16))  # YYYY-MM-DD (Sunday)
    modules: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    generated_schedule: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    delegate_login: Mapped[str] = mapped_column(String(120), default="")
    delegate_note: Mapped[str] = mapped_column(Text, default="")
    teacher_override_by: Mapped[str] = mapped_column(String(120), default="")
    teacher_note: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(20), default="delegate_draft")  # delegate_draft | teacher_reviewed | published
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class GearCustody(Base):
    """Digital custody log for physical room keys, portable projectors, and mics."""
    __tablename__ = "gear_custody"
    __table_args__ = (Index("ix_gear_room_status", "room_code", "status"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    room_code: Mapped[str] = mapped_column(ForeignKey("rooms.code", ondelete="CASCADE"))
    item_type: Mapped[str] = mapped_column(String(24))  # room_key | projector | mic_kit | hdmi_kit | lab_badge
    item_label: Mapped[str] = mapped_column(String(160))
    holder_name: Mapped[str] = mapped_column(String(120))
    holder_login: Mapped[str] = mapped_column(String(120), default="")
    issued_by: Mapped[str] = mapped_column(String(120), default="")
    checked_out_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    due_back_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    returned_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
    status: Mapped[str] = mapped_column(String(16), default="checked_out")  # checked_out | returned
    notes: Mapped[str] = mapped_column(String(240), default="")


class GuardSweepLog(Base):
    """Daily morning unlock & evening AC/lights shutdown guard checklist."""
    __tablename__ = "guard_sweep_logs"
    __table_args__ = (Index("ix_sweep_date_mode", "sweep_date", "mode"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    sweep_date: Mapped[str] = mapped_column(String(16))
    mode: Mapped[str] = mapped_column(String(12))  # morning | evening
    room_code: Mapped[str] = mapped_column(ForeignKey("rooms.code", ondelete="CASCADE"))
    building_code: Mapped[str] = mapped_column(String(16))
    swept_by: Mapped[str] = mapped_column(String(120))
    swept_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    note: Mapped[str] = mapped_column(String(200), default="")


class AfterHoursPass(Base):
    """Authorized after-hours stay clearance for labs, clubs & research teams."""
    __tablename__ = "after_hours_passes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    room_code: Mapped[str] = mapped_column(ForeignKey("rooms.code", ondelete="CASCADE"))
    holder_name: Mapped[str] = mapped_column(String(120))
    reason: Mapped[str] = mapped_column(String(200))
    pass_date: Mapped[str] = mapped_column(String(16))
    valid_until: Mapped[str] = mapped_column(String(8))  # HH:MM
    status: Mapped[str] = mapped_column(String(12), default="active")  # active | cleared
    issued_by: Mapped[str] = mapped_column(String(120))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class LabBench(Base):
    """Research lab workstation / instrument bench across UBMA's 8 verified labs."""
    __tablename__ = "lab_benches"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    lab_code: Mapped[str] = mapped_column(String(16))  # LRI, LABGED, LASE, LISCO, LRS, LR3MI, EcoSTAq, LASA
    lab_name: Mapped[str] = mapped_column(String(160))
    room_code: Mapped[str] = mapped_column(ForeignKey("rooms.code", ondelete="CASCADE"))
    bench_name: Mapped[str] = mapped_column(String(140))
    equipment_spec: Mapped[str] = mapped_column(String(200))
    requires_safety_cert: Mapped[bool] = mapped_column(Boolean, default=False)
    cooldown_min: Mapped[int] = mapped_column(Integer, default=30)
    status: Mapped[str] = mapped_column(String(16), default="ready")  # ready | calibrating
    last_calibrated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class BenchBooking(Base):
    """Granular bench reservations with instrument cooldown buffers."""
    __tablename__ = "bench_bookings"
    __table_args__ = (Index("ix_bench_window", "bench_id", "starts_at", "ends_at"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    bench_id: Mapped[int] = mapped_column(ForeignKey("lab_benches.id", ondelete="CASCADE"))
    researcher_login: Mapped[str] = mapped_column(String(120))
    researcher_name: Mapped[str] = mapped_column(String(120))
    purpose: Mapped[str] = mapped_column(String(200))
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    safety_attested: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(16), default="active")  # active | cancelled
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class FacilityAsset(Base):
    """Specialized physical patrimony & equipment inventory for Restaurant, Library, and Sports Complex."""
    __tablename__ = "facility_assets"
    __table_args__ = (Index("ix_facility_kind", "facility_kind"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    facility_kind: Mapped[str] = mapped_column(String(24))  # restaurant | library | sports
    zone_name: Mapped[str] = mapped_column(String(120))
    asset_name: Mapped[str] = mapped_column(String(160))
    category: Mapped[str] = mapped_column(String(40), default="Equipment")  # Infrastructure | Equipment | Furniture | Safety
    quantity: Mapped[int] = mapped_column(Integer, default=1)
    condition: Mapped[str] = mapped_column(String(16), default="good")  # good | fair | faulty
    estimated_value_dzd: Mapped[int] = mapped_column(Integer, default=0)
    notes: Mapped[str] = mapped_column(String(240), default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


@event.listens_for(Base.metadata, "after_create")
def _install_postgres_exclusion_constraint(target, connection, **kw):
    if connection.dialect.name != "postgresql":
        return
    connection.exec_driver_sql("CREATE EXTENSION IF NOT EXISTS btree_gist;")
    connection.exec_driver_sql(
        """
        DO $$
        BEGIN
          IF NOT EXISTS (
            SELECT 1 FROM pg_constraint WHERE conname = 'no_double_booking'
          ) THEN
            ALTER TABLE reservations
            ADD CONSTRAINT no_double_booking
            EXCLUDE USING gist (
              room_code WITH =,
              tstzrange(starts_at, ends_at) WITH &&
            ) WHERE (status IN ('demandee', 'confirmee'));
          END IF;
        END $$;
        """
    )

class RoomEquipmentState(Base):
    """Live Admin / ATS Override: real-time truth state per hardware item."""
    __tablename__ = "room_equipment_states"
    __table_args__ = (Index("ix_eq_state_room", "room_code", "equipment"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    room_code: Mapped[str] = mapped_column(ForeignKey("rooms.code", ondelete="CASCADE"))
    equipment: Mapped[str] = mapped_column(String(24))  # vp, whiteboard, chalkboard, clim, tbi, reseau
    state: Mapped[str] = mapped_column(String(16), default="operational")  # operational | degraded | broken
    detail: Mapped[str] = mapped_column(String(200), default="")
    verified_by: Mapped[str] = mapped_column(String(120), default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class StoredAsset(Base):
    """الممتلكات المنسية — Patrimoine oublié: Warehouse stored assets available for reuse."""
    __tablename__ = "stored_assets"
    __table_args__ = (Index("ix_stored_status_cat", "status", "category"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    asset_code: Mapped[str] = mapped_column(String(24), unique=True)
    name: Mapped[str] = mapped_column(String(160))
    category: Mapped[str] = mapped_column(String(40))  # Projector, Screen, Furniture, Audio, Lab Instrument, Workstation
    quantity: Mapped[int] = mapped_column(Integer, default=1)
    warehouse_location: Mapped[str] = mapped_column(String(140))
    condition: Mapped[str] = mapped_column(String(20), default="operational")  # operational | repairable | scrap
    donor_room: Mapped[str] = mapped_column(String(64), default="")
    notes: Mapped[str] = mapped_column(String(240), default="")
    status: Mapped[str] = mapped_column(String(20), default="in_storage")  # in_storage | reallocated
    reallocated_to_room: Mapped[str] = mapped_column(String(32), default="")
    estimated_value_dzd: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class BlockUtilityOutage(Base):
    """Block Utilities & Outages (Water cutoffs / Power grid / Heating plant)."""
    __tablename__ = "block_utility_outages"
    __table_args__ = (Index("ix_utility_bld_status", "building_code", "status"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    building_code: Mapped[str] = mapped_column(String(16))
    utility_type: Mapped[str] = mapped_column(String(20))  # water (no water in block), electricity, heating
    status: Mapped[str] = mapped_column(String(16), default="active")  # active | resolved
    severity: Mapped[str] = mapped_column(String(16), default="critical")  # critical | moderate
    reported_by: Mapped[str] = mapped_column(String(120))
    description: Mapped[str] = mapped_column(String(240))
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)


class CampusCamera(Base):
    """CCTV Surveillance Camera inventory and live video feed registry."""
    __tablename__ = "campus_cameras"
    __table_args__ = (Index("ix_cam_bld_status", "building_code", "status"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    camera_code: Mapped[str] = mapped_column(String(24), unique=True)
    building_code: Mapped[str] = mapped_column(String(16))
    floor: Mapped[int] = mapped_column(SmallInteger, default=0)
    location_desc: Mapped[str] = mapped_column(String(140))
    status: Mapped[str] = mapped_column(String(16), default="online")  # online | offline | maintenance
    has_recording: Mapped[bool] = mapped_column(Boolean, default=True)
    resolution: Mapped[str] = mapped_column(String(16), default="1080p")
    ip_address: Mapped[str] = mapped_column(String(32), default="10.13.4.10")
    last_motion_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)

