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
    equip_tbi: Mapped[bool] = mapped_column(Boolean, default=False)
    equip_clim: Mapped[bool] = mapped_column(Boolean, default=False)
    equip_pmr: Mapped[bool] = mapped_column(Boolean, default=False)
    equip_reseau: Mapped[bool] = mapped_column(Boolean, default=True)
    equip_securite: Mapped[bool] = mapped_column(Boolean, default=True)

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
