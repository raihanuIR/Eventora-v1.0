from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from .. import db
from ..auth import AuthUser, require_auth

router = APIRouter(prefix="/api/tickets", tags=["tickets"])


# FR12: my tickets
@router.get("/mine")
async def my_tickets(user: AuthUser = Depends(require_auth())):
    return await db.fetch(
        """SELECT t.*, s.section, s.row_label, s.seat_number, s.seat_type, b.booking_id,
                  e.title AS event_title, e.event_date, e.start_time, e.category, v.name AS venue_name
             FROM tickets t
             JOIN booking_items bi USING (booking_item_id)
             JOIN bookings b USING (booking_id)
             JOIN event_seats es ON es.event_seat_id = bi.event_seat_id
             JOIN seats s ON s.seat_id = es.seat_id
             JOIN events e ON e.event_id = b.event_id
             JOIN venues v ON v.venue_id = e.venue_id
            WHERE b.user_id=$1 ORDER BY t.issued_at DESC""",
        user.user_id,
    )


class ValidateBody(BaseModel):
    qr_code: str = ""


# FR15: staff validates a ticket. Staff may only scan tickets of organizers they work for (admins: any).
@router.post("/validate")
async def validate(body: ValidateBody, user: AuthUser = Depends(require_auth("STAFF", "ADMIN"))):
    info = await db.fetchrow(
        """SELECT e.organizer_id, e.title
             FROM tickets t
             JOIN booking_items bi USING (booking_item_id)
             JOIN bookings b USING (booking_id)
             JOIN events e ON e.event_id = b.event_id
            WHERE t.qr_code=$1""",
        body.qr_code,
    )
    if not info:
        return JSONResponse(status_code=409, content={"valid": False, "error": "Invalid or already used ticket"})
    if user.role != "ADMIN":
        allowed = await db.fetchval(
            "SELECT EXISTS(SELECT 1 FROM staff_assignments WHERE staff_id=$1 AND (organizer_id IS NULL OR organizer_id=$2))",
            user.user_id, info["organizer_id"],
        )
        if not allowed:
            return JSONResponse(status_code=403, content={"valid": False, "error": "This ticket is for an event you are not assigned to"})
    t = await db.fetchrow(
        """UPDATE tickets SET status='USED', used_at=now(), validated_by=$2
            WHERE qr_code=$1 AND status='VALID' RETURNING ticket_id, used_at""",
        body.qr_code, user.user_id,
    )
    if not t:
        return JSONResponse(status_code=409, content={"valid": False, "error": "Invalid or already used ticket"})
    return {"valid": True, "event": info["title"], **t}
