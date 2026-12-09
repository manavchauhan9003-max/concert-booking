import uuid
from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Booking(Base):
    """A confirmed, paid seat. One row per seat.

    UNIQUE(seat_id) is the last line of defence: even if application logic had
    a bug, PostgreSQL itself refuses to sell the same seat twice.
    """

    __tablename__ = "bookings"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[str] = mapped_column(String(64))
    hold_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("holds.id"))
    seat_id: Mapped[int] = mapped_column(ForeignKey("seats.id"))
    payment_status: Mapped[str] = mapped_column(String(16), default="PAID")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    __table_args__ = (
        UniqueConstraint("seat_id", name="uq_bookings_seat_id"),
        CheckConstraint("payment_status IN ('PAID')", name="ck_bookings_payment_status"),
        Index("ix_bookings_hold_id", "hold_id"),
        Index("ix_bookings_user_id", "user_id"),
    )
