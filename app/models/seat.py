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
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class SeatStatus(str, enum.Enum):
    AVAILABLE = "AVAILABLE"
    HELD = "HELD"
    BOOKED = "BOOKED"


class Seat(Base):
    """One physical seat for one show.

    `status`, `current_hold_id` and `held_until` are the authoritative
    "who owns this seat right now" state. Every change to them happens while the
    row is locked with SELECT ... FOR UPDATE.
    """

    __tablename__ = "seats"

    id: Mapped[int] = mapped_column(primary_key=True)
    show_id: Mapped[int] = mapped_column(ForeignKey("shows.id", ondelete="CASCADE"))
    section: Mapped[str] = mapped_column(String(32))
    row: Mapped[int]
    seat_number: Mapped[int]
    status: Mapped[str] = mapped_column(
        String(16), default=SeatStatus.AVAILABLE.value, server_default="AVAILABLE"
    )
    current_hold_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("holds.id", ondelete="SET NULL"), nullable=True
    )
    held_until: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    __table_args__ = (
        UniqueConstraint(
            "show_id", "section", "row", "seat_number", name="uq_seats_location"
        ),
        CheckConstraint(
            "status IN ('AVAILABLE', 'HELD', 'BOOKED')", name="ck_seats_status"
        ),
        # A HELD seat must always say who holds it and until when.
        CheckConstraint(
            "status <> 'HELD' OR (current_hold_id IS NOT NULL AND held_until IS NOT NULL)",
            name="ck_seats_held_fields",
        ),
        Index("ix_seats_show_status", "show_id", "status"),
        Index("ix_seats_show_section", "show_id", "section"),
        Index("ix_seats_current_hold_id", "current_hold_id"),
    )
