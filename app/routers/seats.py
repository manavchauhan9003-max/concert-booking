from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.seat import SeatListOut, SeatOut
from app.services import booking_service

router = APIRouter(tags=["seats"])


@router.get("/shows/{show_id}/seats", response_model=SeatListOut)
def list_seats(
    show_id: int,
    section: str | None = Query(None, description="Filter, e.g. VIP, GOLD, SILVER, GENERAL"),
    available_only: bool = Query(False, description="Only seats that can be held now"),
    limit: int = Query(1000, ge=1, le=10000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    page = booking_service.list_seats(
        db,
        show_id,
        section=section,
        available_only=available_only,
        limit=limit,
        offset=offset,
    )
    return SeatListOut(
        show_id=show_id,
        total=page.total,
        limit=limit,
        offset=offset,
        seats=[
            SeatOut(
                id=s.id,
                section=s.section,
                row=s.row,
                seat_number=s.seat_number,
                status=status,
            )
            for s, status in page.seats
        ],
    )
