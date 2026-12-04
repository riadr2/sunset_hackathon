"""initial schema — CDC v6 (rooms, reservations, tickets, RE-02 exclusion)

Revision ID: 0001_initial
Revises:
Create Date: 2026-12-03
"""
from alembic import op
import sqlalchemy as sa

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute('CREATE EXTENSION IF NOT EXISTS btree_gist')  # for (room_code =, tstzrange &&) exclusion

    op.create_table(
        "buildings",
        sa.Column("code", sa.String(4), primary_key=True),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("purpose", sa.String(120), nullable=False),
        sa.Column("floors", sa.SmallInteger, nullable=False),
    )

    op.create_table(
        "rooms",
        sa.Column("code", sa.String(16), primary_key=True),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("space_type", sa.String(12), nullable=False),
        sa.Column("building_code", sa.String(4), sa.ForeignKey("buildings.code"), nullable=False),
        sa.Column("floor", sa.SmallInteger, nullable=False),
        sa.Column("capacity_nom", sa.Integer, nullable=False),
        sa.Column("capacity_max", sa.Integer, nullable=False),
        sa.Column("equip_vp", sa.Boolean, default=False),
        sa.Column("equip_tbi", sa.Boolean, default=False),
        sa.Column("equip_clim", sa.Boolean, default=False),
        sa.Column("equip_pmr", sa.Boolean, default=False),
        sa.Column("equip_reseau", sa.Boolean, default=True),
        sa.Column("software_tags", sa.String(255), default=""),
        sa.Column("department", sa.String(120), nullable=False),
        sa.Column("manager", sa.String(120), nullable=False),
        sa.Column("status", sa.String(20), default="disponible"),
        sa.Column("surface_m2", sa.Integer, default=0),
        sa.Column("built_year", sa.SmallInteger, default=0),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.CheckConstraint("capacity_max >= capacity_nom", name="ck_rooms_cap"),
    )
    op.create_index("ix_rooms_type_cap", "rooms", ["space_type", "capacity_nom"])

    op.create_table(
        "reservations",
        sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
        sa.Column("room_code", sa.String(16), sa.ForeignKey("rooms.code"), nullable=False),
        sa.Column("starts_at", sa.DateTime(), nullable=False),
        sa.Column("ends_at", sa.DateTime(), nullable=False),
        sa.Column("motive", sa.String(200), nullable=False),
        sa.Column("group_name", sa.String(120), default=""),
        sa.Column("teacher", sa.String(120), default=""),
        sa.Column("usage", sa.String(20), nullable=False),
        sa.Column("effectif", sa.Integer, nullable=False),
        sa.Column("demandeur", sa.String(120), nullable=False),
        sa.Column("status", sa.String(20), default="demandee"),
        sa.Column("series_id", sa.String(32), nullable=True),
        sa.Column("source", sa.String(4), default="UI"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index("ix_res_room_day", "reservations", ["room_code", "starts_at"])

    # ★ CDC RE-02 — the double-booking lock: one exclusion constraint, partial
    # (blocking statuses only). SQLite (tests) ignores it gracefully via the
    # guard in services/reservations (M2); PostgreSQL enforces it at DB level.
    op.execute(
        """
        DO $$
        BEGIN
          IF current_database() IS NOT NULL THEN
            EXECUTE 'ALTER TABLE reservations
                     ADD CONSTRAINT no_double_booking
                     EXCLUDE USING gist (
                       room_code WITH =,
                       tsrange(starts_at, ends_at) WITH &&
                     ) WHERE (status IN (''demandee'',''confirmee''))';
          END IF;
        EXCEPTION WHEN insufficient_privilege OR undefined_object THEN NULL;
        END $$;
        """
    )

    op.create_table(
        "equipment_states",
        sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
        sa.Column("room_code", sa.String(16), sa.ForeignKey("rooms.code"), nullable=False),
        sa.Column("equipment", sa.String(12), nullable=False),
        sa.Column("state", sa.String(12), default="verified"),
        sa.Column("detail", sa.String(200), default=""),
        sa.Column("ticket_id", sa.String(12), nullable=True),
        sa.Column("updated_by", sa.String(120), default=""),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.UniqueConstraint("room_code", "equipment", name="uq_eq_room_key"),
    )

    op.create_table(
        "tickets",
        sa.Column("number", sa.String(12), primary_key=True),
        sa.Column("room_code", sa.String(16), sa.ForeignKey("rooms.code"), nullable=False),
        sa.Column("equipment", sa.String(12), default=""),
        sa.Column("description", sa.Text, nullable=False),
        sa.Column("urgency", sa.String(10), nullable=False),
        sa.Column("declarer", sa.String(120), nullable=False),
        sa.Column("status", sa.String(14), default="declared"),
        sa.Column("progress", sa.Integer, default=0),
        sa.Column("provider", sa.String(120), default=""),
        sa.Column("quote_dzd", sa.Integer, default=0),
        sa.Column("final_cost_dzd", sa.Integer, default=0),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    op.create_table(
        "demo_users",
        sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
        sa.Column("role", sa.String(4), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("login", sa.String(120), nullable=False, unique=True),
        sa.Column("powers", sa.String(255), nullable=False),
    )

    op.create_table(
        "audit_log",
        sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
        sa.Column("actor", sa.String(120), nullable=False),
        sa.Column("action", sa.String(60), nullable=False),
        sa.Column("entity", sa.String(60), nullable=False),
        sa.Column("entity_id", sa.String(60), default=""),
        sa.Column("detail", sa.Text, default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )


def downgrade() -> None:
    op.drop_table("audit_log")
    op.drop_table("demo_users")
    op.drop_table("tickets")
    op.drop_table("equipment_states")
    op.drop_table("reservations")
    op.drop_table("rooms")
    op.drop_table("buildings")
