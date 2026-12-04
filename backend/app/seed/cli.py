"""Safe Seed CLI: recreates clean schema + Postgres EXCLUDE constraint, then seeds UBMA Sidi Amar."""
import sys
from sqlalchemy import text

from app.db.session import SessionLocal, engine
from app.models import Base
from app.seed.loader import seed_all


def main() -> int:
    if engine.dialect.name == "postgresql":
        with engine.begin() as conn:
            conn.execute(text("DROP TABLE IF EXISTS alembic_version, equipment_states, buildings CASCADE;"))
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    db = SessionLocal()
    try:
        stats = seed_all(db)
        print(
            f"[seed] units={stats['units']} rooms={stats['rooms']} "
            f"reservations={stats['reservations']} tickets={stats['tickets']} users={stats['users']}"
        )
        return 0 if stats["rooms"] >= 200 and stats["reservations"] >= 150 and stats["tickets"] == 10 else 1
    finally:
        db.close()


if __name__ == "__main__":
    sys.exit(main())
