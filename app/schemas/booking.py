import uuid
from datetime import datetime

from pydantic import BaseModel

from app.models import Booking, Seat
from app.schemas.seat import SeatRef


class BookingOut(BaseModel):
    id: uuid.UUID
    user_id: str
    hold_id: uuid.UUID
    seat: SeatRef
    payment_status: str
    created_at: datetime

    @classmethod
    def build(cls, booking: Booking, seat: Seat) -> "BookingOut":
        return cls(
            id=booking.id,
            user_id=booking.user_id,
            hold_id=booking.hold_id,
            seat=SeatRef.model_validate(seat),
            payment_status=booking.payment_status,
            created_at=booking.created_at,
        )
