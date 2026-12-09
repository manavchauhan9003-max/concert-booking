"""FastAPI application entry point."""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import OperationalError

from app.config import settings
from app.database import SessionLocal
from app.routers import bookings, holds, seats
from app.services.errors import BookingError
from app.services.expiration_service import ExpirationWorker

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker = None
    if settings.enable_expiration_worker:
        worker = ExpirationWorker()
        worker.start()
    yield
    if worker:
        worker.stop()


app = FastAPI(
    title="Concert Seat Booking System",
    description=(
        "Hold seats for 5 minutes, pay (simulated), get a confirmed booking. "
        "PostgreSQL row-level locking guarantees a seat is never sold twice."
    ),
    version="1.0.0",
    lifespan=lifespan,
)


@app.exception_handler(BookingError)
async def booking_error_handler(request: Request, exc: BookingError):
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.message, "code": exc.code, **exc.extra},
    )


@app.exception_handler(OperationalError)
async def db_operational_error_handler(request: Request, exc: OperationalError):
    # Deadlock victim, lost connection, pool exhausted ... safe for the client to retry.
    logger.error("Database operational error: %s", exc)
    return JSONResponse(
        status_code=503,
        content={"detail": "Database temporarily unavailable, please retry", "code": "db_unavailable"},
        headers={"Retry-After": "1"},
    )


app.include_router(seats.router)
app.include_router(holds.router)
app.include_router(bookings.router)


@app.get("/health", tags=["health"])
def health():
    with SessionLocal() as db:
        db.execute(text("SELECT 1"))
    return {"status": "ok"}
