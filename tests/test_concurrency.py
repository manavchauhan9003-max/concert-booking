"""Concurrency integration tests. They need real PostgreSQL row locks (not SQLite)."""

import random
import threading
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

from sqlalchemy import func, select, text

from app.models import Hold, HoldSeat, Seat
from tests.conftest import make_hold

N = 25  # concurrent requests


def run_concurrently(fn, args_list):
    """Run fn(*args) for every entry at (nearly) the same instant."""
    barrier = threading.Barrier(len(args_list))

    def wrapped(args):
        barrier.wait()
        return fn(*args)

    with ThreadPoolExecutor(max_workers=len(args_list)) as pool:
        return list(pool.map(wrapped, args_list))


def test_25_concurrent_requests_for_same_seat_exactly_one_wins(client, db, show, seat_ids):
    target = seat_ids[0]
    responses = run_concurrently(
        lambda user: make_hold(client, show.id, user, [target]),
        [(f"user-{i}",) for i in range(N)],
    )
    codes = Counter(r.status_code for r in responses)
    assert codes == {201: 1, 409: N - 1}, codes
    for r in responses:
        if r.status_code == 409:
            assert r.json()["code"] == "seats_unavailable"

    winner = next(r for r in responses if r.status_code == 201).json()
    seat = db.execute(select(Seat).where(Seat.id == target)).scalar_one()
    assert seat.status == "HELD" and str(seat.current_hold_id) == winner["hold_id"]
    assert db.execute(select(func.count()).select_from(Hold)).scalar_one() == 1
    assert db.execute(select(func.count()).select_from(HoldSeat)).scalar_one() == 1


def test_opposite_lock_orders_do_not_deadlock(client, db, show, seat_ids):
    """Overlapping multi-seat requests listed in opposite order: sorted locking
    means no deadlock, and exactly one request wins."""
    a, b, c = seat_ids[0], seat_ids[1], seat_ids[2]
    requests = [
        (f"user-{i}", [a, b, c] if i % 2 == 0 else [c, b, a]) for i in range(N)
    ]
    responses = run_concurrently(lambda user, seats: make_hold(client, show.id, user, seats), requests)
    codes = Counter(r.status_code for r in responses)
    assert codes == {201: 1, 409: N - 1}, codes


def test_random_overlapping_requests_never_double_hold(client, db, show, seat_ids):
    """Many users grab random overlapping seat sets from a small pool.
    Invariant: no seat belongs to more than one ACTIVE hold, and every
    successful hold got ALL of its seats."""
    pool = seat_ids[:6]
    rng = random.Random(42)
    requests = [(f"user-{i}", rng.sample(pool, rng.randint(1, 3))) for i in range(40)]
    responses = run_concurrently(lambda user, seats: make_hold(client, show.id, user, seats), requests)

    assert all(r.status_code in (201, 409) for r in responses), [r.text for r in responses if r.status_code not in (201, 409)]
    assert any(r.status_code == 201 for r in responses)

    dupes = db.execute(
        text(
            """
            SELECT hs.seat_id, count(*) FROM hold_seats hs
            JOIN holds h ON h.id = hs.hold_id
            WHERE h.status = 'ACTIVE'
            GROUP BY hs.seat_id HAVING count(*) > 1
            """
        )
    ).all()
    assert dupes == []

    for (user, wanted), r in zip(requests, responses):
        if r.status_code == 201:
            assert sorted(s["id"] for s in r.json()["seats"]) == sorted(wanted)
    held = db.execute(select(func.count()).select_from(Seat).where(Seat.status == "HELD")).scalar_one()
    active_seat_rows = db.execute(
        text("SELECT count(*) FROM hold_seats hs JOIN holds h ON h.id = hs.hold_id WHERE h.status='ACTIVE'")
    ).scalar_one()
    assert held == active_seat_rows


def test_concurrent_pay_and_cancel_end_in_one_consistent_state(client, db, show, seat_ids):
    hold_id = make_hold(client, show.id, "alice", seat_ids[:2]).json()["hold_id"]

    def pay():
        return client.post(
            f"/holds/{hold_id}/pay", json={"user_id": "alice"}, headers={"Idempotency-Key": "k"}
        )

    def cancel():
        return client.post(f"/holds/{hold_id}/cancel", json={"user_id": "alice"})

    barrier = threading.Barrier(2)

    def go(fn):
        barrier.wait()
        return fn()

    with ThreadPoolExecutor(max_workers=2) as ex:
        pay_r, cancel_r = ex.map(go, [pay, cancel])

    bookings = db.execute(text("SELECT count(*) FROM bookings")).scalar_one()
    statuses = db.execute(select(Seat.status).where(Seat.id.in_(seat_ids[:2]))).scalars().all()
    if pay_r.status_code == 200:  # pay won: cancel must have been refused
        assert cancel_r.status_code == 409
        assert bookings == 2 and statuses == ["BOOKED", "BOOKED"]
    else:  # cancel won: pay must have been refused, nothing booked
        assert cancel_r.status_code == 200 and pay_r.status_code == 409
        assert bookings == 0 and statuses == ["AVAILABLE", "AVAILABLE"]
