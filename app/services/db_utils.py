"""Low-level database helpers shared by the booking and expiration services.

GLOBAL LOCK ORDER (prevents deadlocks):
    1. seat rows, always in ascending seat id
    2. then the hold row

Every code path that locks more than one thing follows this order. The hold's
seat list is immutable (hold_seats rows are never updated), so a path that
starts from a hold id can read the seat ids without a lock, lock the seats, and
only then lock the hold row.
"""

import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Hold, HoldSeat, Seat


@contextmanager
def transaction(db: Session) -> Iterator[None]:
    """Commit if the block succeeds, roll back on ANY exception, then re-raise."""
    try:
        yield
        db.commit()
    except BaseException:
        db.rollback()
        raise


def db_now(db: Session) -> datetime:
    """Current time from PostgreSQL's clock (timezone-aware).

    clock_timestamp() is used rather than now() because now() is frozen at the
    start of the transaction, which could be stale after waiting for row locks.
    """
    return db.execute(select(func.clock_timestamp())).scalar_one()


def lock_seats(db: Session, seat_ids: list[int]) -> list[Seat]:
    """SELECT ... FOR UPDATE the given seats, in ascending id order.

    Postgres applies ORDER BY before taking the row locks, so concurrent
    transactions always acquire overlapping seats in the same order.
    populate_existing makes sure we see the freshly locked row values.
    """
    if not seat_ids:
        return []
    stmt = (
        select(Seat)
        .where(Seat.id.in_(seat_ids))
        .order_by(Seat.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    return list(db.execute(stmt).scalars())


def lock_hold(db: Session, hold_id: uuid.UUID) -> Hold | None:
    """SELECT ... FOR UPDATE a single hold row (call AFTER locking its seats)."""
    stmt = (
        select(Hold)
        .where(Hold.id == hold_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    return db.execute(stmt).scalar_one_or_none()


def hold_seat_ids(db: Session, hold_id: uuid.UUID) -> list[int]:
    """Seat ids belonging to a hold, sorted ascending. No lock needed (immutable)."""
    stmt = (
        select(HoldSeat.seat_id)
        .where(HoldSeat.hold_id == hold_id)
        .order_by(HoldSeat.seat_id)
    )
    return list(db.execute(stmt).scalars())
