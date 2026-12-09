"""Seed one show with 50,000 seats using chunked bulk inserts.

    python -m app.seed            # skip if a show already has seats
    python -m app.seed --reset    # delete existing data first, then seed
"""

import argparse

from sqlalchemy import insert, select, text

from app.database import SessionLocal
from app.models import Seat, Show

# (section, number of rows, seats per row) -> 2,000 + 8,000 + 15,000 + 25,000 = 50,000
SECTIONS = [
    ("VIP", 20, 100),
    ("GOLD", 80, 100),
    ("SILVER", 150, 100),
    ("GENERAL", 250, 100),
]
CHUNK = 10_000


def generate_seats(show_id: int) -> list[dict]:
    seats = []
    for section, rows, per_row in SECTIONS:
        for row in range(1, rows + 1):
            for number in range(1, per_row + 1):
                seats.append(
                    {
                        "show_id": show_id,
                        "section": section,
                        "row": row,
                        "seat_number": number,
                        "status": "AVAILABLE",
                    }
                )
    return seats


def seed(show_name: str = "Live in Concert 2027", reset: bool = False) -> int:
    with SessionLocal() as db:
        if reset:
            db.execute(
                text(
                    "TRUNCATE bookings, hold_seats, seats, holds, shows "
                    "RESTART IDENTITY CASCADE"
                )
            )
            db.commit()
            print("Existing data removed")

        existing = db.execute(select(Show.id).limit(1)).scalar()
        if existing is not None:
            print(f"Show {existing} already exists; nothing to do (use --reset to rebuild)")
            return existing

        show = Show(name=show_name)
        db.add(show)
        db.flush()
        rows = generate_seats(show.id)
        for i in range(0, len(rows), CHUNK):
            db.execute(insert(Seat), rows[i : i + CHUNK])  # one executemany per chunk
        db.commit()
        print(f"Seeded show id={show.id} ({show_name!r}) with {len(rows):,} seats")
        return show.id


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reset", action="store_true")
    parser.add_argument("--name", default="Live in Concert 2027")
    args = parser.parse_args()
    seed(args.name, reset=args.reset)
