# Concert Seat Booking System

A modular-monolith backend for selling 50,000 concert seats to a flash crowd.
Users view seats, **hold** several at once for 5 minutes, **pay** (simulated) and
receive a confirmed **booking**. PostgreSQL row-level locking guarantees a seat is
never sold twice.

> **Local development uses PostgreSQL installed directly on your machine.**
> No Docker, no containers.

## Features

- View seats with live availability, optional section filter and pagination.
- Hold multiple seats atomically for 5 minutes: **all seats or none**.
- Simulated payment with **idempotency keys**: retries never create duplicate bookings.
- Cancel a hold to release its seats immediately.
- Expired holds are released by a background worker **and** lazily on reads/holds.
- Database constraints as a safety net: `UNIQUE(bookings.seat_id)`, status checks, FK integrity.
- Bulk seed script (50,000 seats in ~2 s) and a pytest suite that includes a 25-way concurrent race on one seat.

## Technology stack

Python 3.11+, FastAPI (sync endpoints), SQLAlchemy 2.0 (sync sessions), PostgreSQL via
`psycopg` v3, Pydantic v2 / pydantic-settings, Uvicorn, Pytest, deployment in render.

## Project structure

```
concert-booking/
├── app/
│   ├── main.py                  FastAPI app, error mapping, worker lifespan
│   ├── config.py                Settings from env / .env
│   ├── database.py              Engine, session factory, Base
│   ├── init_db.py               Create database/tables  (python -m app.init_db)
│   ├── seed.py                  Bulk seed 50,000 seats  (python -m app.seed)
│   ├── models/                  show.py, seat.py, hold.py (Hold+HoldSeat), booking.py
│   ├── schemas/                 Pydantic request/response models
│   ├── routers/                 seats.py, holds.py, bookings.py  (HTTP only)
│   └── services/
│       ├── booking_service.py   hold / pay / cancel / reads (business logic)
│       ├── expiration_service.py  release expired holds + background worker
│       ├── db_utils.py          transaction(), DB clock, FOR UPDATE helpers
│       └── errors.py            domain errors -> HTTP status codes
├── tests/                       conftest + seats / holds / payments / concurrency
├── scripts/demo_concurrent.py   race N users against a running server
├── requirements.txt  .env.example  pytest.ini  README.md
```

## Architecture

Routers only parse HTTP and call services. Services own transactions and locking.
Models/constraints live in the database layer. Domain errors (`errors.py`) are
mapped to HTTP responses centrally in `main.py`.

### Database design

| Table | Purpose | Key constraints |
|---|---|---|
| `shows` | The concert | PK `id` |
| `seats` | 50,000 rows. `status` AVAILABLE/HELD/BOOKED, `current_hold_id`, `held_until` | UNIQUE(show_id, section, row, seat_number); CHECK status; CHECK HELD ⇒ hold id & expiry set; indexes (show_id, status), (show_id, section), (current_hold_id) |
| `holds` | UUID PK, `user_id`, `status` ACTIVE/CONFIRMED/EXPIRED/CANCELLED, `expires_at`, `created_at`, `payment_idempotency_key` (UNIQUE) | CHECK status; index (status, expires_at) for the expiry sweep |
| `hold_seats` | Seats of a hold (immutable) | UNIQUE(hold_id, seat_id); index (seat_id) |
| `bookings` | One row per paid seat, UUID PK, `payment_status` | **UNIQUE(seat_id)**; FKs to holds and seats |

### Concurrency design

**Hold creation** (`booking_service.create_hold`), in one transaction:

1. `SELECT ... FROM seats WHERE id IN (...) ORDER BY id FOR UPDATE` locks every requested seat, ascending id.
2. Verify all seats exist and belong to the show (404 otherwise).
3. Each seat must be `AVAILABLE`, or `HELD` with `held_until` already past (checked with PostgreSQL's `clock_timestamp()`, after the locks are acquired).
4. If any seat is unavailable → `409`, whole transaction rolls back, nothing is held.
5. Otherwise insert one `Hold`, its `hold_seats`, mark seats `HELD`, set `expires_at = DB now + 5 min`, commit.

A second request for the same seat blocks on the row lock, then re-reads the seat *after* the first commits and sees `HELD` → `409`.

**Global lock order** (deadlock avoidance): seats in ascending id first, then the hold row.
Every path (create, pay, cancel, expire) follows it. Hold creation never locks a hold row.

**Payment** (`pay_hold`): lock seats → lock hold → check status, expiry, and that every seat is still `HELD` by this hold → simulate payment → insert one booking per seat → seats `BOOKED` → hold `CONFIRMED` → one commit. If the hold is expired, the release of its seats is **committed** and then `409` is returned.

**Idempotency**: `POST /holds/{id}/pay` requires an `Idempotency-Key` header. The key is stored on the hold when it is confirmed (UNIQUE). Replaying the same key returns the original bookings (`idempotent_replay: true`). A different key on an already-confirmed hold → `409`; a key already used for another hold → `409`. Concurrent duplicates serialise on the row locks, so only one performs the work.

**Expiration**: `expire_hold` re-checks under locks and is a no-op unless the hold is ACTIVE and overdue, so it is safe to run repeatedly and from several processes. It only frees seats still owned by *that* hold, so a seat a newer hold has already taken over is never stolen back.

### Simulated payment

`simulate_payment()` always succeeds; it is **not** a real gateway. A real provider
needs: **authorization** (reserve funds) before confirming; **capture** only once the
booking is durably committed; and **compensation** (void/refund + a reconciliation
job) for the case where the charge succeeded but the booking transaction failed.
In this project the "charge" happens only after every validation passed, inside the
booking transaction, so a failed or declined payment books nothing (test included).

## Setup (Windows, PowerShell)

Prerequisites: Python 3.11+, PostgreSQL already installed and running locally
(service `postgresql-x64-16` or similar), and the password of the `postgres` user.

### 1. Install dependencies

```powershell
cd concert-booking
python -m venv .venv
# If activation is blocked:  Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
```

### 2. Configure environment

```powershell
Copy-Item .env.example .env
notepad .env        # replace YOUR_PASSWORD in DATABASE_URL
```

`DATABASE_URL=postgresql+psycopg://postgres:YOUR_PASSWORD@localhost:5432/concert_booking`
(if the password contains special characters such as `@` or `#`, URL-encode them: `@` → `%40`, `#` → `%23`).

### 3. Create the database (choose one)

**Option A: let the app do it** (uses the credentials in `.env`):

```powershell
python -m app.init_db --create-db
```

**Option B: psql** (adjust the version folder to your installation):

```powershell
& "C:\Program Files\PostgreSQL\16\bin\psql.exe" -U postgres -h localhost -c "CREATE DATABASE concert_booking;"
python -m app.init_db
```

**Option C: pgAdmin**: right-click *Databases* → *Create* → *Database…*, name it `concert_booking`, Save. Then run `python -m app.init_db`.

### 4. Seed 50,000 seats

```powershell
python -m app.seed            # skipped if a show already exists
python -m app.seed --reset    # wipe all data and re-seed
```

Creates one show (id 1) with VIP (2,000), GOLD (8,000), SILVER (15,000) and GENERAL (25,000) seats using chunked bulk inserts.

### 5. Run the API

```powershell
uvicorn app.main:app --reload
```

- Swagger UI: **http://localhost:8000/docs**
- Health check: http://localhost:8000/health

For more throughput run several processes: `uvicorn app.main:app --workers 4` (without `--reload`).
Each process runs the (idempotent) expiration worker.

### 6. Run the tests

```powershell
pytest -v
```

Tests run against real PostgreSQL in a separate database, `concert_booking_test`, created automatically
and **wiped before each test** (override with `TEST_DATABASE_URL`; it must differ from `DATABASE_URL`).

## Environment variables

| Variable | Default | Meaning |
|---|---|---|
| `DATABASE_URL` | `postgresql+psycopg://postgres:postgres@localhost:5432/concert_booking` | SQLAlchemy URL |
| `TEST_DATABASE_URL` | `<db>_test` on same server | Database used by pytest (wiped!) |
| `HOLD_DURATION_SECONDS` | `300` | Hold lifetime |
| `MAX_SEATS_PER_HOLD` | `10` | Seats per request |
| `ENABLE_EXPIRATION_WORKER` | `true` | Run the background sweeper |
| `EXPIRATION_INTERVAL_SECONDS` | `15` | Sweep period |
| `DB_POOL_SIZE` / `DB_MAX_OVERFLOW` / `DB_POOL_TIMEOUT` | `20` / `20` / `30` | Connection pool per process |
| `SQL_ECHO` | `false` | Log SQL |

## API reference

Errors are JSON: `{"detail": "...", "code": "..."}` (plus `seat_ids` where relevant).

| Endpoint | Success | Errors |
|---|---|---|
| `GET /shows/{show_id}/seats?section=VIP&available_only=true&limit=1000&offset=0` | 200 | 404 unknown show |
| `POST /shows/{show_id}/holds` body `{"user_id","seat_ids":[…]}` | 201 | 404 seat missing/other show, **409 seats unavailable**, 422 validation |
| `GET /holds/{hold_id}` | 200 | 404 |
| `POST /holds/{hold_id}/pay` header `Idempotency-Key`, body `{"user_id"}` | 200 | 402 declined, 403 not owner, 404, **409 expired / not active / key conflict**, 422 missing key |
| `POST /holds/{hold_id}/cancel` body `{"user_id"}` | 200 (also when already cancelled) | 403, 404, 409 expired/confirmed |
| `GET /bookings/{booking_id}` | 200 | 404 |

Examples (PowerShell):

```powershell
$base = "http://localhost:8000"

# availability
Invoke-RestMethod "$base/shows/1/seats?section=VIP&limit=3"

# hold two seats
$hold = Invoke-RestMethod -Method Post "$base/shows/1/holds" -ContentType "application/json" `
        -Body '{"user_id":"alice","seat_ids":[1,2]}'
$hold

# pay (safe to retry with the same key)
$headers = @{ "Idempotency-Key" = "order-123" }
Invoke-RestMethod -Method Post "$base/holds/$($hold.hold_id)/pay" -Headers $headers `
        -ContentType "application/json" -Body '{"user_id":"alice"}'

# cancel instead
Invoke-RestMethod -Method Post "$base/holds/$($hold.hold_id)/cancel" -ContentType "application/json" -Body '{"user_id":"alice"}'
```

## Example concurrent booking test

Automated (the most important test): `tests/test_concurrency.py` sends 25 simultaneous hold
requests for the same seat and asserts exactly one `201` and 24 `409`. It also covers
opposite-order multi-seat requests (no deadlock), random overlapping requests, and pay-vs-cancel races.

```powershell
pytest tests/test_concurrency.py -v
```

Against your running server:

```powershell
python scripts/demo_concurrent.py --show-id 1 --seat-id 100 --users 50
# 50 concurrent requests for seat 100: {201: 1, 409: 49}
# PASS: exactly one winner
```

## Design decisions and trade-offs

- **Postgres is the source of truth**; no in-memory locks or caches decide ownership.
- **Sync SQLAlchemy + sync endpoints**: simple and reliable; FastAPI runs them in a thread pool.
- **Lazy expiry in a separate transaction** before the booking transaction, so seat locks are never held while cleaning up other holds.
- **Reads don't lock**: availability is computed from `held_until` vs the DB clock, so overdue holds show as available immediately.
- **Payment inside the booking transaction** keeps the demo atomic; a real gateway cannot be rolled back, hence authorization/capture/compensation in production.
- **Short transactions, small seat sets** (max 10 per hold) keep lock hold times in milliseconds.
- `current_hold_id` is kept on `BOOKED` seats for traceability.
- The idempotency key is global (UNIQUE across holds); production would scope it per user and store the full response with a TTL.

## Design note: 50,000 seats, 500,000 attempts in 10 minutes

500,000 users in 10 minutes is ~830 requests/s on average, with a much higher peak at the start. Only 50,000 seats exist, so most requests are rejected quickly.

- **Stateless, horizontally scalable API servers.** *Implemented:* no server-side session state; every request is decided by PostgreSQL, so several Uvicorn workers/hosts can run side by side. *Production:* run N instances behind a load balancer with autoscaling.
- **Waiting room / admission control.** *Production:* a virtual queue (e.g. at the CDN/edge) admits users in batches and rate-limits per user/IP, so the database never sees 500k simultaneous users. *Not implemented here.*
- **PostgreSQL transactions and row-level locking for ownership.** *Implemented:* `SELECT … FOR UPDATE` in ascending id order, all-or-nothing holds, plus `UNIQUE(bookings.seat_id)`. Contention is per seat, so different seats proceed in parallel; losers fail fast with `409`.
- **Indexes and connection pooling.** *Implemented:* indexes on `(show_id, status)`, `(show_id, section)`, `(status, expires_at)`, `hold_seats(seat_id)`; pooled connections per process. *Production:* PgBouncer in transaction mode, a tuned pool × worker count below `max_connections`, and a read replica for availability queries.
- **Caching for reads, never as the source of truth.** *Production:* the seat map is the hottest read; serve it from a short-TTL cache/CDN (1-2 s, or a seat-section summary) and let `POST /holds` always re-check the database. A stale cache can only cause a harmless `409`. *Not implemented here.*
- **Expiration, idempotency, reliable payments.** *Implemented:* background sweeper plus lazy expiry (idempotent, multi-process safe), idempotency keys on payment, DB-clock expiry. *Production:* real provider with authorize → capture, webhooks, an outbox/reconciliation job for charge-without-booking, and monitoring of lock waits and expiry lag.

## Limitations

- Payment is simulated; there is no pricing, no real user authentication (`user_id` is trusted input), and no rate limiting.
- No waiting room, cache, read replica or migrations tool (tables are created with `create_all`; use Alembic for real deployments).
- The expiration worker runs in every Uvicorn process (harmless but redundant).
- Seat listing is paginated; a full 50,000-seat map should come from a cached summary in production.
- Tests need a reachable local PostgreSQL and a role allowed to `CREATE DATABASE`.
