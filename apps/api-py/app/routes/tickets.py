from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from .. import db
from ..auth import AuthUser, require_auth
from ..sockets import emit_gate_update

router = APIRouter(prefix="/api/tickets", tags=["tickets"])


# Staff / Organizer / Admin ticket lookup & reprint (search by name, email, phone, order #, ticket #, or QR)
@router.get("/lookup")
async def lookup_tickets(
    q: str = Query(default=""),
    event_id: int | None = Query(default=None),
    user: AuthUser = Depends(require_auth("STAFF", "ORGANIZER", "ADMIN")),
):
    params: list = []
    where: list[str] = []

    if user.role == "ORGANIZER":
        params.append(user.user_id)
        where.append(f"e.organizer_id = ${len(params)}")
    elif user.role == "STAFF":
        params.append(user.user_id)
        where.append(
            f"EXISTS(SELECT 1 FROM staff_assignments sa WHERE sa.staff_id = ${len(params)} "
            f"AND (sa.organizer_id IS NULL OR sa.organizer_id = e.organizer_id))"
        )

    if event_id is not None:
        params.append(event_id)
        where.append(f"e.event_id = ${len(params)}")

    needle = q.strip()
    if needle:
        params.append(f"%{needle}%")
        idx = len(params)
        where.append(
            f"(u.name ILIKE ${idx} OR u.email ILIKE ${idx} OR COALESCE(u.phone, '') ILIKE ${idx} "
            f"OR t.ticket_id::text = ${idx + 1} OR b.booking_id::text = ${idx + 1} OR t.qr_code ILIKE ${idx} OR e.title ILIKE ${idx})"
        )
        params.append(needle)

    clause = ("WHERE " + " AND ".join(where)) if where else ""
    return await db.fetch(
        f"""SELECT t.*, s.section, s.row_label, s.seat_number, s.seat_type, b.booking_id,
                   e.event_id, e.title AS event_title, e.event_date, e.start_time, e.category, v.name AS venue_name, v.address AS venue_address, v.city AS venue_city, v.latitude::float AS venue_lat, v.longitude::float AS venue_lng,
                  COALESCE((SELECT json_agg(json_build_object('name', sp.name, 'tier', sp.tier, 'logo_url', sp.logo_url)
                                            ORDER BY CASE sp.tier WHEN 'TITLE' THEN 0 WHEN 'GOLD' THEN 1 WHEN 'SILVER' THEN 2
                                                     WHEN 'BRONZE' THEN 3 ELSE 4 END, sp.sort_order, sp.sponsor_id)
                              FROM event_sponsors sp WHERE sp.event_id = e.event_id), '[]'::json) AS sponsors,
                   u.name AS customer_name, u.email AS customer_email, u.phone AS customer_phone
              FROM tickets t
              JOIN booking_items bi USING (booking_item_id)
              JOIN bookings b USING (booking_id)
              JOIN users u ON u.user_id = b.user_id
              JOIN event_seats es ON es.event_seat_id = bi.event_seat_id
              JOIN seats s ON s.seat_id = es.seat_id
              JOIN events e ON e.event_id = b.event_id
              JOIN venues v ON v.venue_id = e.venue_id
             {clause}
             ORDER BY t.issued_at DESC
             LIMIT 40""",
        *params,
    )


# FR12: my tickets
@router.get("/mine")
async def my_tickets(user: AuthUser = Depends(require_auth())):
    return await db.fetch(
        """SELECT t.*, s.section, s.row_label, s.seat_number, s.seat_type, b.booking_id,
                  e.title AS event_title, e.event_date, e.start_time, e.category, v.name AS venue_name, v.address AS venue_address, v.city AS venue_city, v.latitude::float AS venue_lat, v.longitude::float AS venue_lng,
                  COALESCE((SELECT json_agg(json_build_object('name', sp.name, 'tier', sp.tier, 'logo_url', sp.logo_url)
                                            ORDER BY CASE sp.tier WHEN 'TITLE' THEN 0 WHEN 'GOLD' THEN 1 WHEN 'SILVER' THEN 2
                                                     WHEN 'BRONZE' THEN 3 ELSE 4 END, sp.sort_order, sp.sponsor_id)
                              FROM event_sponsors sp WHERE sp.event_id = e.event_id), '[]'::json) AS sponsors,
                  (SELECT f.rating FROM event_feedback f WHERE f.ticket_id = t.ticket_id) AS feedback_rating,
                  (SELECT f.comment FROM event_feedback f WHERE f.ticket_id = t.ticket_id) AS feedback_comment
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
    event_id: int | None = None  # the event the gate is working; a ticket for another event is rejected as WRONG_EVENT


def _reject(status: int, code: str, message: str, **extra):
    """Every refusal carries a machine code (the gate screen maps it to a colour) and the old `error` text."""
    return JSONResponse(status_code=status, content={"valid": False, "code": code, "error": message, **extra})


def _dhaka_clock(ts) -> str | None:
    return ts.astimezone(ZoneInfo("Asia/Dhaka")).strftime("%H:%M") if ts else None


# FR15: staff validates a ticket. Staff may only scan tickets of organizers they work for (admins: any).
@router.post("/validate")
async def validate(body: ValidateBody, user: AuthUser = Depends(require_auth("STAFF", "ADMIN"))):
    info = await db.fetchrow(
        """SELECT t.ticket_id, t.status AS ticket_status, t.used_at, t.attendee_name,
                  e.event_id, e.organizer_id, e.title, e.status AS event_status,
                  u.name AS customer_name, vu.name AS used_by,
                  s.section, s.row_label, s.seat_number, s.seat_type
             FROM tickets t
             JOIN booking_items bi USING (booking_item_id)
             JOIN bookings b USING (booking_id)
             JOIN users u ON u.user_id = b.user_id
             LEFT JOIN users vu ON vu.user_id = t.validated_by
             JOIN event_seats es ON es.event_seat_id = bi.event_seat_id
             JOIN seats s ON s.seat_id = es.seat_id
             JOIN events e ON e.event_id = b.event_id
            WHERE t.qr_code=$1""",
        body.qr_code,
    )
    if not info:
        return _reject(409, "INVALID", "Invalid ticket code")
    if info["event_status"] == "CANCELLED":
        return _reject(409, "INVALID", "This event was cancelled", reason="EVENT_CANCELLED")
    if user.role != "ADMIN":
        allowed = await db.fetchval(
            "SELECT EXISTS(SELECT 1 FROM staff_assignments WHERE staff_id=$1 AND (organizer_id IS NULL OR organizer_id=$2))",
            user.user_id, info["organizer_id"],
        )
        if not allowed:
            return _reject(403, "INVALID", "This ticket is for an event you are not assigned to", reason="NOT_ASSIGNED")
    # checked after the assignment test, so a stranger's ticket never reveals which event it belongs to
    if body.event_id is not None and info["event_id"] != body.event_id:
        return _reject(409, "WRONG_EVENT", f"This ticket is for {info['title']}", ticket_event=info["title"], ticket_event_id=info["event_id"])
    if info["ticket_status"] == "CANCELLED":
        return _reject(409, "INVALID", "This ticket was cancelled", reason="TICKET_CANCELLED")
    if info["ticket_status"] == "USED":
        at = _dhaka_clock(info["used_at"])
        msg = f"Already checked in at {at}" if at else "Ticket was already used"
        return _reject(
            409, "ALREADY_USED", msg,
            used_at=info["used_at"].isoformat() if info["used_at"] else None, used_by=info["used_by"],
            holder=info["attendee_name"] or info["customer_name"],
        )
    t = await db.fetchrow(
        """UPDATE tickets SET status='USED', used_at=now(), validated_by=$2
            WHERE qr_code=$1 AND status='VALID' RETURNING ticket_id, used_at""",
        body.qr_code, user.user_id,
    )
    if not t:  # lost a race with another scanner: same answer as a repeat scan
        return _reject(409, "ALREADY_USED", "Ticket was already used", holder=info["attendee_name"] or info["customer_name"])
    await emit_gate_update(info["event_id"])
    seat = f"{info['section']} · Row {info['row_label']} · Seat {info['seat_number']}"
    return {
        "valid": True,
        "code": "VALID",
        "ticket_id": info["ticket_id"],
        "holder": info["attendee_name"] or info["customer_name"],
        "event": info["title"],
        "seat": seat,
        "seat_type": info["seat_type"],
        "customer_name": info["customer_name"],
        "attendee_name": info["attendee_name"],
        **t,
    }


class TicketNameBody(BaseModel):
    attendee_name: str | None = Field(default=None, max_length=80)


# The ticket holder (or an admin) sets the name printed on the badge. Only while the ticket is still valid.
@router.patch("/{ticket_id}")
async def update_ticket(ticket_id: int, body: TicketNameBody, user: AuthUser = Depends(require_auth())):
    row = await db.fetchrow(
        """SELECT t.status, b.user_id FROM tickets t
             JOIN booking_items bi USING (booking_item_id) JOIN bookings b USING (booking_id)
            WHERE t.ticket_id=$1""",
        ticket_id,
    )
    if not row or (row["user_id"] != user.user_id and user.role != "ADMIN"):
        raise HTTPException(404, "Not found")
    if row["status"] != "VALID":
        raise HTTPException(409, "Only a valid ticket can be renamed")
    name = " ".join((body.attendee_name or "").split())[:80] or None
    await db.execute("UPDATE tickets SET attendee_name=$2 WHERE ticket_id=$1", ticket_id, name)
    return {"ticket_id": ticket_id, "attendee_name": name}


class FeedbackBody(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: str | None = Field(default=None, max_length=1000)


# After check-in, the ticket holder rates the event (one rating per ticket; sending again updates it).
@router.put("/{ticket_id}/feedback")
async def leave_feedback(ticket_id: int, body: FeedbackBody, user: AuthUser = Depends(require_auth())):
    row = await db.fetchrow(
        """SELECT t.status, b.user_id, b.event_id FROM tickets t
             JOIN booking_items bi USING (booking_item_id) JOIN bookings b USING (booking_id)
            WHERE t.ticket_id=$1""",
        ticket_id,
    )
    if not row or row["user_id"] != user.user_id:  # feedback is the attendee's own, admins don't write it for them
        raise HTTPException(404, "Not found")
    if row["status"] != "USED":
        raise HTTPException(409, "You can rate an event after you have been checked in")
    comment = (body.comment or "").strip() or None
    await db.execute(
        """INSERT INTO event_feedback (ticket_id, event_id, user_id, rating, comment)
           VALUES ($1,$2,$3,$4,$5)
           ON CONFLICT (ticket_id) DO UPDATE SET rating=EXCLUDED.rating, comment=EXCLUDED.comment, updated_at=now()""",
        ticket_id, row["event_id"], user.user_id, body.rating, comment,
    )
    return {"ticket_id": ticket_id, "rating": body.rating, "comment": comment}
