import enum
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


class HoldStatus(str, enum.Enum):
    ACTIVE = "ACTIVE"
    CONFIRMED = "CONFIRMED"
    EXPIRED = "EXPIRED"
    CANCELLED = "CANCELLED"


class Hold(Base):
    """A temporary reservation of one or more seats by one user."""

    __tablename__ = "holds"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[str] = mapped_column(String(64))
    show_id: Mapped[int] = mapped_column(ForeignKey("shows.id", ondelete="CASCADE"))
    status: Mapped[str] = mapped_column(
        String(16), default=HoldStatus.ACTIVE.value, server_default="ACTIVE"
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    # Idempotency key of the payment request that confirmed this hold.
    # UNIQUE: the same key can never confirm two different holds.
    payment_idempotency_key: Mapped[str | None] = mapped_column(
        String(128), nullable=True, unique=True
    )

    __table_args__ = (
        CheckConstraint(
            "status IN ('ACTIVE', 'CONFIRMED', 'EXPIRED', 'CANCELLED')",
            name="ck_holds_status",
        ),
        # Used by the expiration sweep: ACTIVE holds ordered by expiry.
        Index("ix_holds_status_expires_at", "status", "expires_at"),
        Index("ix_holds_user_id", "user_id"),
    )


class HoldSeat(Base):
    """Which seats belong to which hold. Immutable once created."""

    __tablename__ = "hold_seats"

    id: Mapped[int] = mapped_column(primary_key=True)
    hold_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("holds.id", ondelete="CASCADE")
    )
    seat_id: Mapped[int] = mapped_column(ForeignKey("seats.id", ondelete="CASCADE"))

    __table_args__ = (
        UniqueConstraint("hold_id", "seat_id", name="uq_hold_seats_hold_seat"),
        Index("ix_hold_seats_seat_id", "seat_id"),
    )
