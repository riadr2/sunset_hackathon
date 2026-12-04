import os
os.environ["SUNSET_DATABASE_URL"] = "sqlite:///:memory:"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.db.session import SessionLocal, engine, get_db
from app.main import app
from app.models import Base
from app.seed.loader import seed_all


@pytest.fixture(scope="session", autouse=True)
def _db_setup():
    Base.metadata.create_all(engine)
    db = SessionLocal()
    try:
        stats = seed_all(db)
        assert stats["rooms"] >= 200
        assert stats["reservations"] == 150
        assert stats["tickets"] == 10
        yield db
    finally:
        db.close()
        Base.metadata.drop_all(engine)


@pytest.fixture()
def client(_db_setup):
    app.dependency_overrides[get_db] = lambda: _db_setup
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture()
def db(_db_setup) -> Session:
    return _db_setup
