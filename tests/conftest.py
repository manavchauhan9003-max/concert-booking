"""Test fixtures. Tests run against a REAL PostgreSQL database.

The test database ("<name>_test" by default, or TEST_DATABASE_URL) is created
automatically and wiped before every test. It must never be your real database.
"""

import os

os.environ["ENABLE_EXPIRATION_WORKER"] = "false"  # tests drive expiry explicitly

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import sessionmaker

from app.config import settings
from app.database import Base, get_db
from app.init_db import ensure_database
from app.main import app as fastapi_app
from app.models import Seat, Show  # importing app.models registers all tables


def _test_url() -> str:
    if settings.test_database_url:
        url = make_url(settings.test_database_url)
    else:
        main = make_url(settings.database_url)
        url = main.set(database=f"{main.database}_test")
    if url.database == make_url(settings.database_url).database:
        raise RuntimeError("Test database must differ from DATABASE_URL (it gets wiped)")
    return url.render_as_string(hide_password=False)


@pytest.fixture(scope="session")
def engine():
    url = _test_url()
    try:
        ensure_database(url)
        eng = create_engine(url, pool_size=40, max_overflow=20, pool_pre_ping=True)
        with eng.connect():
            pass
    except OperationalError as exc:
        pytest.exit(
            "Cannot connect to PostgreSQL for tests. Is the server running and are "
            f"DATABASE_URL / TEST_DATABASE_URL correct?\n{exc}",
            returncode=2,
        )
    Base.metadata.drop_all(eng)
    Base.metadata.create_all(eng)
    yield eng
    eng.dispose()


@pytest.fixture(scope="session")
def SessionTesting(engine):
    return sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


@pytest.fixture(autouse=True)
def clean_db(engine):
    """Empty every table before each test."""
    with engine.begin() as conn:
        conn.execute(
            text(
                "TRUNCATE bookings, hold_seats, seats, holds, shows RESTART IDENTITY CASCADE"
            )
        )
    yield


@pytest.fixture()
def db(SessionTesting):
    with SessionTesting() as session:
        yield session


@pytest.fixture()
def show(db):
    """One show with 20 seats: VIP rows 1-2 x 5 seats, GENERAL row 1 x 10 seats."""
    s = Show(name="Test Concert")
    db.add(s)
    db.flush()
    layout = [("VIP", 1, 5), ("VIP", 2, 5), ("GENERAL", 1, 10)]
    for section, row, count in layout:
        for n in range(1, count + 1):
            db.add(Seat(show_id=s.id, section=section, row=row, seat_number=n))
    db.commit()
    return s


@pytest.fixture()
def seat_ids(db, show):
    """All seat ids of the test show, ascending."""
    from sqlalchemy import select

    return list(db.execute(select(Seat.id).where(Seat.show_id == show.id).order_by(Seat.id)).scalars())


@pytest.fixture()
def client(SessionTesting):
    def override_get_db():
        session = SessionTesting()
        try:
            yield session
        finally:
            session.close()

    fastapi_app.dependency_overrides[get_db] = override_get_db
    # Not used as a context manager: lifespan (and the worker) never starts.
    yield TestClient(fastapi_app)
    fastapi_app.dependency_overrides.clear()


# ---- helpers used by several test modules -------------------------------- #
def make_hold(client, show_id, user_id, seats):
    return client.post(f"/shows/{show_id}/holds", json={"user_id": user_id, "seat_ids": seats})


def expire_hold_in_db(db, hold_id):
    """Pretend the hold's 5 minutes have passed (using Postgres' own clock)."""
    db.execute(
        text("UPDATE holds SET expires_at = clock_timestamp() - interval '1 second' WHERE id = :h"),
        {"h": str(hold_id)},
    )
    db.execute(
        text("UPDATE seats SET held_until = clock_timestamp() - interval '1 second' WHERE current_hold_id = :h AND status = 'HELD'"),
        {"h": str(hold_id)},
    )
    db.commit()
