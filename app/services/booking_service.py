"""Booking workflow: list seats, hold, pay, cancel, read bookings.

Concurrency model
-----------------
PostgreSQL is the single source of truth. Every state change on seats happens in
a transaction that first locks the affected seat rows with SELECT ... FOR UPDATE
(ascending id order, see db_utils for the global lock order), then re-validates
the state it just read. Nothing relies on Python-level locks or caches.
"""

import logging
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from sqlalchemy import and_, case, func, insert, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.models import Booking, Hold, HoldSeat, HoldStatus, Seat, SeatStatus, Show
from app.services.db_utils import (
    db_now,
    hold_seat_ids,
    lock_hold,
    lock_seats,
    transaction,
)
from app.services.errors import (
    BookingNotFoundError,
    DuplicateBookingError,
    HoldExpiredError,
    HoldNotActiveError,
    HoldNotFoundError,
    HoldOwnershipError,
    IdempotencyConflictError,
    PaymentDeclinedError,
    SeatNotFoundError,
    SeatsNoLongerHeldError,
    SeatsUnavailableError,
    ShowNotFoundError,
)
from app.services.expiration_service import (
    expire_due_holds,
    expire_hold,
    release_hold_seats,
)

logger = logging.getLogger(__name__)


# --------------------------------------------------------------------------- #
# Result containers
# --------------------------------------------------------------------------- #
@dataclass
class HoldDetail:
    hold: Hold
    seats: list[Seat]


@dataclass
class PaymentResult:
    hold: Hold
    bookings: list[tuple[Booking, Seat]] = field(default_factory=list)
    idempotent_replay: bool = False


@dataclass
class SeatPage:
    total: int
    seats: list[tuple[Seat, str]]  # (seat, effective status)


# --------------------------------------------------------------------------- #
# Simulated payment
# --------------------------------------------------------------------------- #
def simulate_payment(hold: Hold) -> bool:
    """SIMULATED payment. Always succeeds; tests monkeypatch it to force failures.

    A real provider needs: (1) authorize the card BEFORE confirming, (2) capture
    only after the seats are durably booked, and (3) compensation (void/refund)
    plus a reconciliation job for the case where the charge succeeded but the
    booking transaction failed. See the README.
    """
    return True


# --------------------------------------------------------------------------- #
# Reads
# --------------------------------------------------------------------------- #
def list_seats(
    db: Session,
    show_id: int,
    *,
    section: str | None = None,
    available_only: bool = False,
    limit: int = 1000,
    offset: int = 0,
) -> SeatPage:
    """Seats of a show with their *effective* availability.

    A seat whose hold has already expired is reported AVAILABLE even if the
    background worker has not released it yet (lazy expiration). A small bounded
    cleanup runs too, so the stored state converges quickly.
    """
    if db.get(Show, show_id) is None:
        raise ShowNotFoundError(f"Show {show_id} not found")

    expire_due_holds(db, show_id=show_id, limit=50)

    now = func.clock_timestamp()
    expired_hold = and_(Seat.status == SeatStatus.HELD.value, Seat.held_until <= now)
    effective = case(
        (expired_hold, SeatStatus.AVAILABLE.value), else_=Seat.status
    ).label("effective_status")

    base = select(Seat, effective).where(Seat.show_id == show_id)
    count_stmt = select(func.count()).select_from(Seat).where(Seat.show_id == show_id)
    if section:
        base = base.where(Seat.section == section.upper())
        count_stmt = count_stmt.where(Seat.section == section.upper())
    if available_only:
        cond = or_(Seat.status == SeatStatus.AVAILABLE.value, expired_hold)
        base = base.where(cond)
        count_stmt = count_stmt.where(cond)

    total = db.execute(count_stmt).scalar_one()
    rows = db.execute(base.order_by(Seat.id).limit(limit).offset(offset)).all()
    return SeatPage(total=total, seats=[(r[0], r[1]) for r in rows])


def _load_hold(db: Session, hold_id: uuid.UUID) -> Hold:
    stmt = (
        select(Hold).where(Hold.id == hold_id).execution_options(populate_existing=True)
    )
    hold = db.execute(stmt).scalar_one_or_none()
    if hold is None:
        raise HoldNotFoundError(f"Hold {hold_id} not found")
    return hold


def _hold_detail(db: Session, hold_id: uuid.UUID) -> HoldDetail:
    hold = _load_hold(db, hold_id)
    seats = list(
        db.execute(
            select(Seat)
            .join(HoldSeat, HoldSeat.seat_id == Seat.id)
            .where(HoldSeat.hold_id == hold_id)
            .order_by(Seat.id)
            .execution_options(populate_existing=True)
        ).scalars()
    )
    return HoldDetail(hold=hold, seats=seats)


def get_hold(db: Session, hold_id: uuid.UUID) -> HoldDetail:
    """Hold details. An ACTIVE hold past its expiry is expired on the spot."""
    hold = _load_hold(db, hold_id)
    if hold.status == HoldStatus.ACTIVE.value and hold.expires_at <= db_now(db):
        expire_hold(db, hold_id)
    return _hold_detail(db, hold_id)


def get_booking(db: Session, booking_id: uuid.UUID) -> tuple[Booking, Seat]:
    row = db.execute(
        select(Booking, Seat)
        .join(Seat, Seat.id == Booking.seat_id)
        .where(Booking.id == booking_id)
    ).first()
    if row is None:
        raise BookingNotFoundError(f"Booking {booking_id} not found")
    return row[0], row[1]


# --------------------------------------------------------------------------- #
# Create hold
# --------------------------------------------------------------------------- #
def _is_available(seat: Seat, now: datetime) -> bool:
    if seat.status == SeatStatus.AVAILABLE.value:
        return True
    # HELD but overdue: treated as free. The old hold is cleaned up later by
    # expire_hold(), which only frees seats still owned by that old hold.
    return (
        seat.status == SeatStatus.HELD.value
        and seat.held_until is not None
        and seat.held_until <= now
    )


def create_hold(
    db: Session, show_id: int, user_id: str, seat_ids: list[int]
) -> HoldDetail:
    """Atomically hold ALL requested seats for the user, or none of them."""
    ids = sorted(set(seat_ids))

    # Lazy expiration: free overdue holds touching these seats first (separate
    # short transactions, so we never hold seat locks across them).
    expire_due_holds(db, seat_ids=ids)

    with transaction(db):
        # 1-3. Lock requested seats, ascending id order.
        seats = lock_seats(db, ids)

        # 4. Every seat must exist and belong to this show.
        found = {s.id for s in seats}
        missing = [i for i in ids if i not in found]
        wrong_show = [s.id for s in seats if s.show_id != show_id]
        if missing or wrong_show:
            bad = sorted(missing + wrong_show)
            raise SeatNotFoundError(
                f"Seats not found for show {show_id}: {bad}", seat_ids=bad
            )

        # 5-6. All-or-nothing availability check (DB clock, after locks acquired).
        now = db_now(db)
        unavailable = [s.id for s in seats if not _is_available(s, now)]
        if unavailable:
            raise SeatsUnavailableError(
                f"Seats unavailable: {unavailable}", seat_ids=unavailable
            )

        # 7-8. One hold, expiry = DB now + hold duration.
        expires_at = now + timedelta(seconds=settings.hold_duration_seconds)
        hold = Hold(
            user_id=user_id,
            show_id=show_id,
            status=HoldStatus.ACTIVE.value,
            expires_at=expires_at,
        )
        db.add(hold)
        db.flush()  # assigns hold.id
        db.execute(
            insert(HoldSeat), [{"hold_id": hold.id, "seat_id": sid} for sid in ids]
        )
        db.execute(
            update(Seat)
            .where(Seat.id.in_(ids))
            .values(
                status=SeatStatus.HELD.value,
                current_hold_id=hold.id,
                held_until=expires_at,
            )
            .execution_options(synchronize_session=False)
        )
        hold_id = hold.id
    # 9. committed by transaction(); any exception above rolled back.
    return _hold_detail(db, hold_id)


# --------------------------------------------------------------------------- #
# Pay
# --------------------------------------------------------------------------- #
def _translate_integrity_error(exc: IntegrityError):
    constraint = getattr(getattr(exc.orig, "diag", None), "constraint_name", "") or ""
    if "uq_bookings_seat_id" in constraint:
        return DuplicateBookingError("A requested seat is already booked")
    if "payment_idempotency_key" in constraint:
        return IdempotencyConflictError(
            "This idempotency key was already used for a different hold"
        )
    return None


def _load_bookings(db: Session, hold_id: uuid.UUID) -> list[tuple[Booking, Seat]]:
    rows = db.execute(
        select(Booking, Seat)
        .join(Seat, Seat.id == Booking.seat_id)
        .where(Booking.hold_id == hold_id)
        .order_by(Seat.id)
        .execution_options(populate_existing=True)
    ).all()
    return [(r[0], r[1]) for r in rows]


def pay_hold(
    db: Session, hold_id: uuid.UUID, user_id: str, idempotency_key: str
) -> PaymentResult:
    """Simulated payment: confirm the hold and create one booking per seat.

    Idempotent: replaying the same (hold, idempotency key) returns the original
    bookings instead of creating new ones.
    """
    hold0 = _load_hold(db, hold_id)  # unlocked read: user_id is immutable
    if hold0.user_id != user_id:
        raise HoldOwnershipError("This hold belongs to a different user")
    seat_ids = hold_seat_ids(db, hold_id)

    try:
        with transaction(db):
            # Lock order: seats (sorted) -> hold. Serialises payment against
            # expiry, cancellation and competing payments for the same hold.
            seats = lock_seats(db, seat_ids)
            hold = lock_hold(db, hold_id)
            if hold is None:
                raise HoldNotFoundError(f"Hold {hold_id} not found")

            # Idempotent replay of an already-confirmed hold.
            if hold.status == HoldStatus.CONFIRMED.value:
                if hold.payment_idempotency_key == idempotency_key:
                    return PaymentResult(
                        hold=hold,
                        bookings=_load_bookings(db, hold_id),
                        idempotent_replay=True,
                    )
                raise HoldNotActiveError(
                    "Hold is already confirmed (paid with a different idempotency key)"
                )
            if hold.status != HoldStatus.ACTIVE.value:
                raise HoldNotActiveError(f"Hold is {hold.status}, cannot pay")

            # Expired: release the seats, COMMIT that release, then reject.
            if hold.expires_at <= db_now(db):
                release_hold_seats(db, hold, HoldStatus.EXPIRED)
                db.commit()
                raise HoldExpiredError("Hold has expired; seats were released")

            # All seats must still be held by exactly this hold.
            if len(seats) != len(seat_ids) or any(
                s.status != SeatStatus.HELD.value or s.current_hold_id != hold.id
                for s in seats
            ):
                raise SeatsNoLongerHeldError("Seats are no longer held by this hold")

            # Simulated charge: only reached after every check passed, and still
            # inside the transaction. If it fails nothing is booked and nothing
            # was charged.
            if not simulate_payment(hold):
                raise PaymentDeclinedError("Payment was declined; no seats booked")

            bookings = [
                Booking(
                    user_id=user_id,
                    hold_id=hold.id,
                    seat_id=s.id,
                    payment_status="PAID",
                )
                for s in seats
            ]
            db.add_all(bookings)
            for s in seats:
                s.status = SeatStatus.BOOKED.value
                s.held_until = None  # current_hold_id kept for traceability
            hold.status = HoldStatus.CONFIRMED.value
            hold.payment_idempotency_key = idempotency_key
            db.flush()  # surfaces constraint violations inside the try block
    except IntegrityError as exc:
        translated = _translate_integrity_error(exc)
        if translated is not None:
            raise translated from exc
        raise

    return PaymentResult(hold=hold, bookings=_load_bookings(db, hold_id))


# --------------------------------------------------------------------------- #
# Cancel
# --------------------------------------------------------------------------- #
def cancel_hold(db: Session, hold_id: uuid.UUID, user_id: str) -> HoldDetail:
    """Cancel an ACTIVE hold and release its seats. Repeating it is harmless."""
    hold0 = _load_hold(db, hold_id)
    if hold0.user_id != user_id:
        raise HoldOwnershipError("This hold belongs to a different user")
    seat_ids = hold_seat_ids(db, hold_id)

    with transaction(db):
        lock_seats(db, seat_ids)
        hold = lock_hold(db, hold_id)
        if hold is None:
            raise HoldNotFoundError(f"Hold {hold_id} not found")

        if hold.status == HoldStatus.CANCELLED.value:
            pass  # already cancelled: idempotent success
        elif hold.status == HoldStatus.CONFIRMED.value:
            raise HoldNotActiveError("Hold is already confirmed and cannot be cancelled")
        elif hold.status == HoldStatus.EXPIRED.value:
            raise HoldExpiredError("Hold has already expired")
        elif hold.expires_at <= db_now(db):
            release_hold_seats(db, hold, HoldStatus.EXPIRED)
            db.commit()
            raise HoldExpiredError("Hold has expired; seats were released")
        else:
            release_hold_seats(db, hold, HoldStatus.CANCELLED)

    return _hold_detail(db, hold_id)
