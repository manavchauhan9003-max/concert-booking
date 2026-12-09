"""Create the database (optional) and all tables.

    python -m app.init_db                 # create tables
    python -m app.init_db --create-db     # also CREATE DATABASE if it is missing
    python -m app.init_db --reset         # DROP all tables first (destroys data!)
"""

import argparse

from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

from app.config import settings
from app.database import Base, engine
import app.models  # noqa: F401  (registers tables on Base.metadata)


def ensure_database(database_url: str) -> None:
    """CREATE DATABASE if it does not exist, using the server's 'postgres' db."""
    url = make_url(database_url)
    admin = create_engine(url.set(database="postgres"), isolation_level="AUTOCOMMIT")
    try:
        with admin.connect() as conn:
            exists = conn.execute(
                text("SELECT 1 FROM pg_database WHERE datname = :n"),
                {"n": url.database},
            ).scalar()
            if not exists:
                # Identifier cannot be a bind parameter; quote it manually.
                safe = url.database.replace('"', '""')
                conn.execute(text(f'CREATE DATABASE "{safe}"'))
                print(f"Created database {url.database!r}")
    finally:
        admin.dispose()


def init_db(reset: bool = False) -> None:
    if reset:
        Base.metadata.drop_all(engine)
        print("Dropped all tables")
    Base.metadata.create_all(engine)
    print("Tables ready:", ", ".join(sorted(Base.metadata.tables)))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--create-db", action="store_true")
    parser.add_argument("--reset", action="store_true")
    args = parser.parse_args()
    if args.create_db:
        ensure_database(settings.database_url)
    init_db(reset=args.reset)
