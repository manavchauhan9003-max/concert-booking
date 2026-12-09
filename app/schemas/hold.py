import uuid
from datetime import datetime

from pydantic import BaseModel, Field, field_validator

from app.config import settings
from app.schemas.booking import BookingOut
from app.schemas.seat import SeatRef


class HoldCreateIn(BaseModel):
    user_id: str = Field(min_length=1, max_length=64)
    seat_ids: list[int] = Field(min_length=1)

    @field_validator("seat_ids")
    @classmethod
    def _validate_seat_ids(cls, v: list[int]) -> list[int]:
        if len(set(v)) != len(v):
            raise ValueError("seat_ids must not contain duplicates")
        if any(i <= 0 for i in v):
            raise ValueError("seat_ids must be positive integers")
        if len(v) > settings.max_seats_per_hold:
            raise ValueError(
                f"at most {settings.max_seats_per_hold} seats per hold"
            )
        return v


class UserActionIn(BaseModel):
    """Body for pay / cancel: identifies the caller."""

    user_id: str = Field(min_length=1, max_length=64)


class HoldOut(BaseModel):
    hold_id: uuid.UUID
    user_id: str
    show_id: int
    status: str
    expires_at: datetime
    created_at: datetime
    seconds_remaining: int
    seats: list[SeatRef]


class PaymentOut(BaseModel):
    hold_id: uuid.UUID
    status: str
    payment: dict
    idempotent_replay: bool
    bookings: list[BookingOut]
