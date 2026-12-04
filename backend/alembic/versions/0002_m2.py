"""M2 — notifications, refus_motif, idempotency_key, password_hash, audit indexes

Revision ID: 0002_m2
Revises: 0001_initial
Create Date: 2026-12-03
"""
from alembic import op
import sqlalchemy as sa

revision = "0002_m2"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # RE-06 — notifications (in-app feed + e-mail outbox)
    op.create_table(
        "notifications",
        sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
        sa.Column("login", sa.String(120), nullable=False),
        sa.Column("channel", sa.String(8), nullable=False, server_default="in_app"),
        sa.Column("subject", sa.String(200), nullable=False),
        sa.Column("body", sa.Text, nullable=False, server_default=""),
        sa.Column("link", sa.String(120), nullable=False, server_default=""),
        sa.Column("is_read", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index("ix_notif_login_read", "notifications", ["login", "is_read"])

    # RE-05/W1 — refusal motif + AP-02 idempotence on reservations
    op.add_column("reservations", sa.Column("refus_motif", sa.String(200), server_default=""))
    op.add_column("reservations", sa.Column("idempotency_key", sa.String(64), nullable=True))
    op.create_index("ix_res_idem", "reservations", ["idempotency_key"])

    # M2 auth — Argon2 password hashes on demo users
    op.add_column("demo_users", sa.Column("password_hash", sa.String(255), server_default=""))


def downgrade() -> None:
    op.drop_column("demo_users", "password_hash")
    op.drop_index("ix_res_idem", table_name="reservations")
    op.drop_column("reservations", "idempotency_key")
    op.drop_column("reservations", "refus_motif")
    op.drop_index("ix_notif_login_read", table_name="notifications")
    op.drop_table("notifications")
