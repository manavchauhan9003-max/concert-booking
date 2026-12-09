from pydantic import BaseModel, ConfigDict


class SeatRef(BaseModel):
    """Seat identity (used inside holds and bookings)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    section: str
    row: int
    seat_number: int


class SeatOut(SeatRef):
    status: str  # AVAILABLE | HELD | BOOKED (effective status)


class SeatListOut(BaseModel):
    show_id: int
    total: int
    limit: int
    offset: int
    seats: list[SeatOut]
