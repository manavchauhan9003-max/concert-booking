import uuid
from datetime import datetime, timezone

from sqlalchemy import select, text

from app.models import Hold, Seat
from app.services.expiration_service import expire_due_holds
from tests.conftest import expire_hold_in_db, make_hold


def test_hold_seats_success(client, db, show, seat_ids):
    r = make_hold(client, show.id, "alice", seat_ids[:3])
    assert r.status_code == 201
    body = r.json()
    assert body["status"] == "ACTIVE"
    assert [s["id"] for s in body["seats"]] == seat_ids[:3]
    expires = datetime.fromisoformat(body["expires_at"])
    remaining = (expires - datetime.now(timezone.utc)).total_seconds()
    assert 290 < remaining <= 300  # 5 minutes

    seats = db.execute(select(Seat).where(Seat.id.in_(seat_ids[:3]))).scalars().all()
    assert all(s.status == "HELD" and str(s.current_hold_id) == body["hold_id"] for s in seats)


def test_reject_already_held_seat_and_no_partial_hold(client, db, show, seat_ids):
    assert make_hold(client, show.id, "alice", [seat_ids[1]]).status_code == 201
    r = make_hold(client, show.id, "bob", [seat_ids[0], seat_ids[1], seat_ids[2]])
    assert r.status_code == 409
    assert r.json()["code"] == "seats_unavailable"
    assert r.json()["seat_ids"] == [seat_ids[1]]
    # all-or-nothing: bob's other seats must still be free
    free = db.execute(select(Seat.status).where(Seat.id.in_([seat_ids[0], seat_ids[2]]))).scalars().all()
    assert free == ["AVAILABLE", "AVAILABLE"]
    assert db.execute(select(Hold).where(Hold.user_id == "bob")).first() is None


def test_unknown_seat_is_404(client, show, seat_ids):
    r = make_hold(client, show.id, "alice", [seat_ids[0], 999999])
    assert r.status_code == 404


def test_seat_from_other_show_is_rejected(client, db, show, seat_ids):
    from app.models import Show

    other = Show(name="Other")
    db.add(other)
    db.commit()
    r = make_hold(client, other.id, "alice", [seat_ids[0]])
    assert r.status_code == 404


def test_validation_errors(client, show, seat_ids):
    assert make_hold(client, show.id, "a", []).status_code == 422
    assert make_hold(client, show.id, "a", [seat_ids[0], seat_ids[0]]).status_code == 422
    assert make_hold(client, show.id, "a", list(range(1, 50))).status_code == 422


def test_get_hold(client, show, seat_ids):
    hold_id = make_hold(client, show.id, "alice", seat_ids[:2]).json()["hold_id"]
    r = client.get(f"/holds/{hold_id}")
    assert r.status_code == 200
    assert r.json()["status"] == "ACTIVE"
    assert r.json()["seconds_remaining"] > 0
    assert client.get(f"/holds/{uuid.uuid4()}").status_code == 404


def test_expired_holds_are_released(client, db, show, seat_ids):
    hold_id = make_hold(client, show.id, "alice", seat_ids[:2]).json()["hold_id"]
    expire_hold_in_db(db, hold_id)

    assert expire_due_holds(db) == 1
    hold = db.execute(select(Hold).where(Hold.id == uuid.UUID(hold_id))).scalar_one()
    assert hold.status == "EXPIRED"
    rows = db.execute(
        text("SELECT status, current_hold_id, held_until FROM seats WHERE id = ANY(:ids)"),
        {"ids": seat_ids[:2]},
    ).all()
    assert all(r.status == "AVAILABLE" and r.current_hold_id is None and r.held_until is None for r in rows)

    # idempotent: running again changes nothing
    assert expire_due_holds(db) == 0


def test_expired_hold_not_released_early(client, db, show, seat_ids):
    make_hold(client, show.id, "alice", seat_ids[:2])
    assert expire_due_holds(db) == 0


def test_lazy_expiration_lets_another_user_take_the_seat(client, db, show, seat_ids):
    hold_id = make_hold(client, show.id, "alice", seat_ids[:2]).json()["hold_id"]
    expire_hold_in_db(db, hold_id)
    # no worker has run; bob asks for the same seat
    r = make_hold(client, show.id, "bob", [seat_ids[0]])
    assert r.status_code == 201
    assert client.get(f"/holds/{hold_id}").json()["status"] == "EXPIRED"
    # the seat not requested by bob went back to the pool
    status = db.execute(select(Seat.status).where(Seat.id == seat_ids[1])).scalar_one()
    assert status == "AVAILABLE"


def test_get_expired_hold_reports_expired(client, db, show, seat_ids):
    hold_id = make_hold(client, show.id, "alice", seat_ids[:1]).json()["hold_id"]
    expire_hold_in_db(db, hold_id)
    body = client.get(f"/holds/{hold_id}").json()
    assert body["status"] == "EXPIRED"
    assert body["seconds_remaining"] == 0


def test_cancel_hold_releases_seats(client, db, show, seat_ids):
    hold_id = make_hold(client, show.id, "alice", seat_ids[:2]).json()["hold_id"]
    r = client.post(f"/holds/{hold_id}/cancel", json={"user_id": "alice"})
    assert r.status_code == 200
    assert r.json()["status"] == "CANCELLED"
    statuses = db.execute(select(Seat.status).where(Seat.id.in_(seat_ids[:2]))).scalars().all()
    assert statuses == ["AVAILABLE", "AVAILABLE"]
    # cancelling again is harmless; seats can be re-held by someone else
    assert client.post(f"/holds/{hold_id}/cancel", json={"user_id": "alice"}).status_code == 200
    assert make_hold(client, show.id, "bob", seat_ids[:2]).status_code == 201


def test_cancel_by_other_user_is_forbidden(client, show, seat_ids):
    hold_id = make_hold(client, show.id, "alice", seat_ids[:1]).json()["hold_id"]
    r = client.post(f"/holds/{hold_id}/cancel", json={"user_id": "mallory"})
    assert r.status_code == 403
    assert client.get(f"/holds/{hold_id}").json()["status"] == "ACTIVE"


def test_cancel_expired_hold_is_409(client, db, show, seat_ids):
    hold_id = make_hold(client, show.id, "alice", seat_ids[:1]).json()["hold_id"]
    expire_hold_in_db(db, hold_id)
    r = client.post(f"/holds/{hold_id}/cancel", json={"user_id": "alice"})
    assert r.status_code == 409
