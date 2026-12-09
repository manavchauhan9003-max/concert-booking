import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Header, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.booking import BookingOut
from app.schemas.hold import HoldCreateIn, HoldOut, PaymentOut, UserActionIn
from app.schemas.seat import SeatRef
from app.services import booking_service
from app.services.booking_service import HoldDetail

router = APIRouter(tags=["holds"])


def _hold_out(detail: HoldDetail) -> HoldOut:
    hold = detail.hold
    remaining = 0
    if hold.status == "ACTIVE":
        remaining = max(
            0, int((hold.expires_at - datetime.now(timezone.utc)).total_seconds())
        )
    return HoldOut(
        hold_id=hold.id,
        user_id=hold.user_id,
        show_id=hold.show_id,
        status=hold.status,
        expires_at=hold.expires_at,
        created_at=hold.created_at,
        seconds_remaining=remaining,
        seats=[SeatRef.model_validate(s) for s in detail.seats],
    )


@router.post(
    "/shows/{show_id}/holds", response_model=HoldOut, status_code=status.HTTP_201_CREATED
)
def create_hold(show_id: int, body: HoldCreateIn, db: Session = Depends(get_db)):
    """Hold all requested seats for 5 minutes, or none (409 if any is taken)."""
    return _hold_out(
        booking_service.create_hold(db, show_id, body.user_id, body.seat_ids)
    )


@router.get("/holds/{hold_id}", response_model=HoldOut)
def get_hold(hold_id: uuid.UUID, db: Session = Depends(get_db)):
    return _hold_out(booking_service.get_hold(db, hold_id))


@router.post("/holds/{hold_id}/pay", response_model=PaymentOut)
def pay_hold(
    hold_id: uuid.UUID,
    body: UserActionIn,
    idempotency_key: str = Header(
        ...,
        alias="Idempotency-Key",
        min_length=1,
        max_length=128,
        description="Unique per payment attempt. Retrying with the same key is safe.",
    ),
    db: Session = Depends(get_db),
):
    """SIMULATED payment. Confirms the hold and creates one booking per seat."""
    result = booking_service.pay_hold(db, hold_id, body.user_id, idempotency_key)
    return PaymentOut(
        hold_id=result.hold.id,
        status=result.hold.status,
        payment={"simulated": True, "status": "SUCCEEDED"},
        idempotent_replay=result.idempotent_replay,
        bookings=[BookingOut.build(b, s) for b, s in result.bookings],
    )


@router.post("/holds/{hold_id}/cancel", response_model=HoldOut)
def cancel_hold(hold_id: uuid.UUID, body: UserActionIn, db: Session = Depends(get_db)):
    return _hold_out(booking_service.cancel_hold(db, hold_id, body.user_id))
