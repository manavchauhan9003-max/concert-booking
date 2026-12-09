"""Hold expiration: releasing seats whose hold ran out.

Two triggers share the same code:
  * lazy  - called from the request path (hold creation, availability and hold
            queries) so a seat is never reported unavailable just because the
            background worker has not run yet;
  * eager - a background thread sweeps every few seconds.

Everything here is idempotent: running it twice, or from several processes at
once, is safe because each hold is re-checked under a row lock.
"""

import logging
import threading
import uuid

from sqlalchemy import func, select, update
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.config import settings
from app.database import SessionLocal
from app.models import Hold, HoldSeat, HoldStatus, Seat, SeatStatus
from app.services.db_utils import (
    db_now,
    hold_seat_ids,
    lock_hold,
    lock_seats,
    transaction,
)

logger = logging.getLogger(__name__)


def release_hold_seats(db: Session, hold: Hold, new_status: HoldStatus) -> None:
    """Move `hold` to a terminal status and free the seats it still owns.

    Only seats that are HELD *by this hold* are touched. If a newer hold has
    already taken over an expired seat, that seat is left alone.
    Caller must already hold the seat and hold locks.
    """
    hold.status = new_status.value
    db.execute(
        update(Seat)
        .where(Seat.current_hold_id == hold.id, Seat.status == SeatStatus.HELD.value)
        .values(
            status=SeatStatus.AVAILABLE.value, current_hold_id=None, held_until=None
        )
        .execution_options(synchronize_session=False)
    )


def expire_hold(db: Session, hold_id: uuid.UUID) -> bool:
    """Expire one hold if (and only if) it is ACTIVE and past its expiry.

    Returns True if it was expired by this call. Safe to call repeatedly.
    """
    with transaction(db):
        seat_ids = hold_seat_ids(db, hold_id)
        lock_seats(db, seat_ids)  # 1. seats (sorted)
        hold = lock_hold(db, hold_id)  # 2. hold
        if hold is None or hold.status != HoldStatus.ACTIVE.value:
            return False  # already expired / cancelled / confirmed
        if hold.expires_at > db_now(db):
            return False  # not due yet (or extended): nothing to do
        release_hold_seats(db, hold, HoldStatus.EXPIRED)
        return True


def expire_due_holds(
    db: Session,
    *,
    seat_ids: list[int] | None = None,
    show_id: int | None = None,
    limit: int = 500,
) -> int:
    """Expire up to `limit` overdue holds, optionally only those touching
    `seat_ids` or belonging to `show_id`. Returns how many were expired.

    Each hold is expired in its own short transaction, so one failure (for
    example a lock timeout) cannot block the others.
    """
    stmt = select(Hold.id).where(
        Hold.status == HoldStatus.ACTIVE.value,
        Hold.expires_at <= func.clock_timestamp(),
    )
    if seat_ids:
        stmt = stmt.where(
            Hold.id.in_(select(HoldSeat.hold_id).where(HoldSeat.seat_id.in_(seat_ids)))
        )
    if show_id is not None:
        stmt = stmt.where(Hold.show_id == show_id)
    due_ids = list(db.execute(stmt.order_by(Hold.expires_at).limit(limit)).scalars())
    db.commit()  # end the read-only transaction before the per-hold ones

    expired = 0
    for hold_id in due_ids:
        try:
            if expire_hold(db, hold_id):
                expired += 1
        except SQLAlchemyError:
            # Never let cleanup break the caller; the next sweep retries.
            logger.exception("Failed to expire hold %s", hold_id)
    return expired


class ExpirationWorker:
    """Background thread that periodically releases expired holds."""

    def __init__(self, interval_seconds: float | None = None):
        self.interval = interval_seconds or settings.expiration_interval_seconds
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(
            target=self._run, name="hold-expiration-worker", daemon=True
        )
        self._thread.start()
        logger.info("Expiration worker started (every %ss)", self.interval)

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=5)

    def _run(self) -> None:
        # Event.wait doubles as an interruptible sleep.
        while not self._stop.wait(self.interval):
            try:
                with SessionLocal() as db:
                    count = expire_due_holds(db)
                    if count:
                        logger.info("Expired %d hold(s)", count)
            except Exception:  # keep the thread alive no matter what
                logger.exception("Expiration sweep failed")
