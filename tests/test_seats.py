from tests.conftest import expire_hold_in_db, make_hold


def test_list_available_seats(client, show):
    r = client.get(f"/shows/{show.id}/seats")
    assert r.status_code == 200
    body = r.json()
    assert body["total"] == 20
    assert len(body["seats"]) == 20
    assert all(s["status"] == "AVAILABLE" for s in body["seats"])


def test_filter_by_section(client, show):
    r = client.get(f"/shows/{show.id}/seats", params={"section": "vip"})
    body = r.json()
    assert body["total"] == 10
    assert {s["section"] for s in body["seats"]} == {"VIP"}


def test_pagination(client, show):
    r = client.get(f"/shows/{show.id}/seats", params={"limit": 5, "offset": 18})
    body = r.json()
    assert body["total"] == 20
    assert len(body["seats"]) == 2


def test_held_seats_are_reported_held(client, show, seat_ids):
    assert make_hold(client, show.id, "u1", seat_ids[:2]).status_code == 201
    body = client.get(f"/shows/{show.id}/seats").json()
    statuses = {s["id"]: s["status"] for s in body["seats"]}
    assert statuses[seat_ids[0]] == "HELD" and statuses[seat_ids[1]] == "HELD"
    assert statuses[seat_ids[2]] == "AVAILABLE"
    only = client.get(f"/shows/{show.id}/seats", params={"available_only": True}).json()
    assert only["total"] == 18


def test_expired_hold_is_reported_available(client, db, show, seat_ids):
    hold_id = make_hold(client, show.id, "u1", seat_ids[:1]).json()["hold_id"]
    expire_hold_in_db(db, hold_id)
    body = client.get(f"/shows/{show.id}/seats", params={"available_only": True}).json()
    assert body["total"] == 20


def test_unknown_show_404(client):
    assert client.get("/shows/999/seats").status_code == 404
