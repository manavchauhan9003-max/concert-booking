import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.booking import BookingOut
from app.services import booking_service

router = APIRouter(tags=["bookings"])


@router.get("/bookings/{booking_id}", response_model=BookingOut)
def get_booking(booking_id: uuid.UUID, db: Session = Depends(get_db)):
    booking, seat = booking_service.get_booking(db, booking_id)
    return BookingOut.build(booking, seat)
