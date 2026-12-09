import threading
import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.models import Booking, Hold, Seat
from app.services import booking_service
from tests.conftest import expire_hold_in_db, make_hold


def pay(client, hold_id, user_id="alice", key="key-1"):
    headers = {"Idempotency-Key": key} if key is not None else {}
    return client.post(f"/holds/{hold_id}/pay", json={"user_id": user_id}, headers=headers)


def count_bookings(db):
    return db.execute(select(func.count()).select_from(Booking)).scalar_one()


def test_successful_payment(client, db, show, seat_ids):
    hold_id = make_hold(client, show.id, "alice", seat_ids[:2]).json()["hold_id"]
    r = pay(client, hold_id)
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "CONFIRMED"
    assert body["payment"]["simulated"] is True
    assert body["idempotent_replay"] is False
    assert [b["seat"]["id"] for b in body["bookings"]] == seat_ids[:2]

    assert count_bookings(db) == 2
    statuses = db.execute(select(Seat.status).where(Seat.id.in_(seat_ids[:2]))).scalars().all()
    assert statuses == ["BOOKED", "BOOKED"]
    assert client.get(f"/holds/{hold_id}").json()["status"] == "CONFIRMED"

    booking_id = body["bookings"][0]["id"]
    got = client.get(f"/bookings/{booking_id}")
    assert got.status_code == 200
    assert got.json()["payment_status"] == "PAID"
    assert client.get(f"/bookings/{uuid.uuid4()}").status_code == 404


def test_repeated_payment_with_same_key_is_idempotent(client, db, show, seat_ids):
    hold_id = make_hold(client, show.id, "alice", seat_ids[:3]).json()["hold_id"]
    first = pay(client, hold_id, key="abc").json()
    second = pay(client, hold_id, key="abc")
    assert second.status_code == 200
    assert second.json()["idempotent_replay"] is True
    assert {b["id"] for b in second.json()["bookings"]} == {b["id"] for b in first["bookings"]}
    assert count_bookings(db) == 3  # no duplicates


def test_payment_with_different_key_after_confirmation_is_rejected(client, db, show, seat_ids):
    hold_id = make_hold(client, show.id, "alice", seat_ids[:1]).json()["hold_id"]
    assert pay(client, hold_id, key="k1").status_code == 200
    r = pay(client, hold_id, key="k2")
    assert r.status_code == 409
    assert count_bookings(db) == 1


def test_idempotency_key_cannot_be_reused_for_another_hold(client, db, show, seat_ids):
    h1 = make_hold(client, show.id, "alice", seat_ids[:1]).json()["hold_id"]
    h2 = make_hold(client, show.id, "alice", seat_ids[1:2]).json()["hold_id"]
    assert pay(client, h1, key="same").status_code == 200
    r = pay(client, h2, key="same")
    assert r.status_code == 409
    assert r.json()["code"] == "idempotency_conflict"
    assert count_bookings(db) == 1
    assert client.get(f"/holds/{h2}").json()["status"] == "ACTIVE"  # still payable with a fresh key
    assert pay(client, h2, key="other").status_code == 200


def test_payment_after_expiry_is_rejected_and_seats_released(client, db, show, seat_ids):
    hold_id = make_hold(client, show.id, "alice", seat_ids[:2]).json()["hold_id"]
    expire_hold_in_db(db, hold_id)
    r = pay(client, hold_id)
    assert r.status_code == 409
    assert r.json()["code"] == "hold_expired"
    assert count_bookings(db) == 0
    statuses = db.execute(select(Seat.status).where(Seat.id.in_(seat_ids[:2]))).scalars().all()
    assert statuses == ["AVAILABLE", "AVAILABLE"]
    assert client.get(f"/holds/{hold_id}").json()["status"] == "EXPIRED"


def test_payment_for_cancelled_hold_is_rejected(client, db, show, seat_ids):
    hold_id = make_hold(client, show.id, "alice", seat_ids[:1]).json()["hold_id"]
    client.post(f"/holds/{hold_id}/cancel", json={"user_id": "alice"})
    assert pay(client, hold_id).status_code == 409
    assert count_bookings(db) == 0


def test_payment_by_wrong_user_is_forbidden(client, db, show, seat_ids):
    hold_id = make_hold(client, show.id, "alice", seat_ids[:1]).json()["hold_id"]
    assert pay(client, hold_id, user_id="mallory").status_code == 403
    assert count_bookings(db) == 0


def test_payment_unknown_hold_404_and_missing_key_422(client, show, seat_ids):
    assert pay(client, uuid.uuid4()).status_code == 404
    hold_id = make_hold(client, show.id, "alice", seat_ids[:1]).json()["hold_id"]
    assert pay(client, hold_id, key=None).status_code == 422


def test_declined_payment_books_nothing(client, db, show, seat_ids, monkeypatch):
    hold_id = make_hold(client, show.id, "alice", seat_ids[:2]).json()["hold_id"]
    monkeypatch.setattr(booking_service, "simulate_payment", lambda hold: False)
    r = pay(client, hold_id)
    assert r.status_code == 402
    assert count_bookings(db) == 0
    assert client.get(f"/holds/{hold_id}").json()["status"] == "ACTIVE"
    statuses = db.execute(select(Seat.status).where(Seat.id.in_(seat_ids[:2]))).scalars().all()
    assert statuses == ["HELD", "HELD"]  # nothing charged, nothing booked, still held


def test_booked_seat_cannot_be_held_again(client, show, seat_ids):
    hold_id = make_hold(client, show.id, "alice", seat_ids[:1]).json()["hold_id"]
    assert pay(client, hold_id).status_code == 200
    r = make_hold(client, show.id, "bob", seat_ids[:1])
    assert r.status_code == 409


def test_database_refuses_duplicate_booking_for_a_seat(client, db, show, seat_ids):
    """Last line of defence: UNIQUE(bookings.seat_id) works even if app logic is bypassed."""
    hold_id = make_hold(client, show.id, "alice", seat_ids[:1]).json()["hold_id"]
    pay(client, hold_id)
    with pytest.raises(IntegrityError):
        db.add(Booking(user_id="mallory", hold_id=uuid.UUID(hold_id), seat_id=seat_ids[0], payment_status="PAID"))
        db.commit()
    db.rollback()
    assert count_bookings(db) == 1


def test_concurrent_identical_payments_create_bookings_once(client, db, show, seat_ids):
    hold_id = make_hold(client, show.id, "alice", seat_ids[:2]).json()["hold_id"]
    barrier = threading.Barrier(10)

    def worker(_):
        barrier.wait()
        return pay(client, hold_id, key="same-key").status_code

    with ThreadPoolExecutor(max_workers=10) as pool:
        codes = list(pool.map(worker, range(10)))
    assert codes == [200] * 10
    assert count_bookings(db) == 2
    hold = db.execute(select(Hold).where(Hold.id == uuid.UUID(hold_id))).scalar_one()
    assert hold.status == "CONFIRMED"
