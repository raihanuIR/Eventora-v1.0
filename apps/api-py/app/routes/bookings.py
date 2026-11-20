from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from .. import db
from ..auth import AuthUser, require_auth
from ..constants import MAX_SEATS_PER_BOOKING
from ..services.booking import SeatUnavailableError, create_hold, release_booking

router = APIRouter(prefix="/api/bookings", tags=["bookings"])


class HoldBody(BaseModel):
    event_id: int
    event_seat_ids: list[int] = Field(min_length=1, max_length=MAX_SEATS_PER_BOOKING)


# FR5-FR7: select seats and lock them
@router.post("", status_code=201)
async def hold(body: HoldBody, user: AuthUser = Depends(require_auth("CUSTOMER"))):
    try:
        return await create_hold(user.user_id, body.event_id, list(dict.fromkeys(body.event_seat_ids)))
    except SeatUnavailableError as e:
        return JSONResponse(status_code=409, content={"error": str(e), "taken": e.taken})


# FR12: order history (must be declared before "/{booking_id}")
@router.get("/mine")
async def mine(user: AuthUser = Depends(require_auth())):
    return await db.fetch(
        """SELECT b.*, e.title AS event_title, e.event_date, e.start_time, e.category, e.image_url,
                  v.name AS venue_name,
                  (SELECT COUNT(*) FROM booking_items bi WHERE bi.booking_id=b.booking_id)::int AS seat_count
             FROM bookings b JOIN events e USING (event_id) JOIN venues v USING (venue_id)
            WHERE b.user_id=$1 ORDER BY b.created_at DESC""",
        user.user_id,
    )


# Order details for the checkout and confirmation pages
@router.get("/{booking_id}")
async def get_booking(booking_id: int, user: AuthUser = Depends(require_auth())):
    b = await db.fetchrow(
        """SELECT b.*, e.title AS event_title, e.event_date, e.start_time, e.category, e.image_url,
                  v.name AS venue_name, v.city AS venue_city
             FROM bookings b JOIN events e USING (event_id) JOIN venues v USING (venue_id)
            WHERE b.booking_id=$1 AND b.user_id=$2""",
        booking_id, user.user_id,
    )
    if not b:
        raise HTTPException(404, "Not found")
    b["seats"] = await db.fetch(
        """SELECT es.event_seat_id, s.section, s.row_label, s.seat_number, s.seat_type, bi.price
             FROM booking_items bi JOIN event_seats es USING (event_seat_id) JOIN seats s USING (seat_id)
            WHERE bi.booking_id=$1 ORDER BY s.section, s.row_label, s.seat_number""",
        booking_id,
    )
    return b


# Only the owner (or an admin) may cancel a booking.
@router.post("/{booking_id}/cancel")
async def cancel(booking_id: int, user: AuthUser = Depends(require_auth())):
    b = await db.fetchrow("SELECT user_id FROM bookings WHERE booking_id=$1", booking_id)
    if not b:
        raise HTTPException(404, "Not found")
    if b["user_id"] != user.user_id and user.role != "ADMIN":
        raise HTTPException(403, "Forbidden")
    await release_booking(booking_id, "CANCELLED")
    return {"ok": True}
