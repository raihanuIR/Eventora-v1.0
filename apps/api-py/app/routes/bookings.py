from datetime import date
import secrets

import bcrypt
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, EmailStr, Field

from .. import db
from ..auth import AuthUser, require_auth
from ..constants import MAX_SEATS_PER_BOOKING
from ..services.booking import SeatUnavailableError, confirm_booking, create_hold, release_booking

router = APIRouter(prefix="/api/bookings", tags=["bookings"])


class HoldBody(BaseModel):
    event_id: int
    event_seat_ids: list[int] = Field(min_length=1, max_length=MAX_SEATS_PER_BOOKING)


class BoxOfficeBody(BaseModel):
    event_id: int
    event_seat_ids: list[int] = Field(min_length=1, max_length=MAX_SEATS_PER_BOOKING)
    customer_name: str = Field(min_length=2, max_length=120)
    customer_email: EmailStr
    customer_phone: str = Field(default="", max_length=40)
    payment_method: str = Field(default="CASH")
    # optional badge names keyed by event_seat_id (blank/missing = the customer's name is used when printing)
    attendee_names: dict[int, str] = Field(default_factory=dict)


# Authorized box-office events + today's shift totals for the signed-in staff/organizer/admin
@router.get("/box-office/summary")
async def box_office_summary(user: AuthUser = Depends(require_auth("STAFF", "ORGANIZER", "ADMIN"))):
    where = ["e.status = 'PUBLISHED'", "e.event_date >= CURRENT_DATE"]
    params: list = []
    if user.role == "ORGANIZER":
        params.append(user.user_id)
        where.append(f"e.organizer_id = ${len(params)}")
    elif user.role == "STAFF":
        params.append(user.user_id)
        where.append(
            f"EXISTS(SELECT 1 FROM staff_assignments sa WHERE sa.staff_id = ${len(params)} "
            f"AND (sa.organizer_id IS NULL OR sa.organizer_id = e.organizer_id))"
        )

    rows = await db.fetch(
        f"""SELECT e.event_id, e.title, e.description, e.event_date, e.start_time, e.status, e.category, e.image_url,
                   v.venue_id, v.name AS venue_name, v.address AS venue_address, v.city AS venue_city, v.latitude::float AS venue_lat, v.longitude::float AS venue_lng, v.arrival_notes AS venue_notes, v.capacity AS venue_capacity,
                   MIN(es.price) AS min_price, MAX(es.price) AS max_price,
                   COUNT(es.event_seat_id)::int AS total_seats,
                   COUNT(es.event_seat_id) FILTER (WHERE es.status='AVAILABLE')::int AS available_seats
              FROM events e
              JOIN venues v USING (venue_id)
              LEFT JOIN event_seats es USING (event_id)
             WHERE {' AND '.join(where)}
             GROUP BY e.event_id, v.venue_id
             ORDER BY e.event_date ASC, e.start_time ASC""",
        *params,
    )
    events = [
        {
            "event_id": r["event_id"],
            "title": r["title"],
            "description": r["description"],
            "event_date": str(r["event_date"]),
            "start_time": str(r["start_time"])[:5],
            "status": r["status"],
            "category": r["category"],
            "image_url": r["image_url"],
            "min_price": float(r["min_price"]) if r["min_price"] is not None else 0,
            "max_price": float(r["max_price"]) if r["max_price"] is not None else 0,
            "total_seats": r["total_seats"],
            "available_seats": r["available_seats"],
            "venue": {
                "venue_id": r["venue_id"],
                "name": r["venue_name"],
                "address": r["venue_address"],
                "city": r["venue_city"],
                "capacity": r["venue_capacity"],
            },
        }
        for r in rows
    ]

    prefix = f"BOX-U{user.user_id}-%"
    shift = await db.fetchrow(
        """SELECT
             COALESCE(SUM(p.amount) FILTER (WHERE p.method='BOX_OFFICE_CASH'), 0)::float AS cash_total,
             COALESCE(SUM(p.amount) FILTER (WHERE p.method='BOX_OFFICE_CARD'), 0)::float AS card_total,
             COUNT(DISTINCT p.booking_id)::int AS orders_count,
             COALESCE((
               SELECT COUNT(*)::int FROM booking_items bi
                WHERE bi.booking_id IN (
                  SELECT p2.booking_id FROM payments p2
                    JOIN bookings b2 ON b2.booking_id = p2.booking_id
                   WHERE p2.status='SUCCESS' AND b2.status='CONFIRMED'
                     AND p2.transaction_ref LIKE $1 AND p2.paid_at::date = CURRENT_DATE
                )
             ), 0) AS tickets_sold
           FROM payments p
           JOIN bookings b ON b.booking_id = p.booking_id
          WHERE p.status='SUCCESS' AND b.status='CONFIRMED'
            AND p.transaction_ref LIKE $1 AND p.paid_at::date = CURRENT_DATE""",
        prefix,
    )
    return {"events": events, "shift": dict(shift) if shift else {"cash_total": 0, "card_total": 0, "orders_count": 0, "tickets_sold": 0}}


# Direct counter / box-office sale by staff, organizer, or admin (creates/links customer, books seats, issues QR tickets immediately)
@router.post("/box-office", status_code=201)
async def box_office_sale(body: BoxOfficeBody, user: AuthUser = Depends(require_auth("STAFF", "ORGANIZER", "ADMIN"))):
    ev = await db.fetchrow("SELECT event_id, organizer_id, status, event_date FROM events WHERE event_id=$1", body.event_id)
    if not ev:
        raise HTTPException(404, "Event not found")
    if ev["status"] != "PUBLISHED":
        raise HTTPException(409, "Event is not open for ticket sales")
    if ev["event_date"] < date.today():
        raise HTTPException(409, "This event has already ended")
    if user.role == "ORGANIZER" and ev["organizer_id"] != user.user_id:
        raise HTTPException(403, "You can only sell tickets for your own events")
    if user.role == "STAFF":
        allowed = await db.fetchval(
            "SELECT EXISTS(SELECT 1 FROM staff_assignments WHERE staff_id=$1 AND (organizer_id IS NULL OR organizer_id=$2))",
            user.user_id, ev["organizer_id"],
        )
        if not allowed:
            raise HTTPException(403, "You are not assigned to this organizer's events")

    email = body.customer_email.strip().lower()
    name = body.customer_name.strip()
    phone = body.customer_phone.strip()

    cust = await db.fetchrow("SELECT user_id, name, email, phone FROM users WHERE lower(email)=$1", email)
    if not cust:
        pw_hash = bcrypt.hashpw(secrets.token_bytes(16), bcrypt.gensalt(10)).decode()
        cust = await db.fetchrow(
            "INSERT INTO users (name, email, phone, password_hash, role) VALUES ($1,$2,$3,$4,'CUSTOMER') RETURNING user_id, name, email, phone",
            name, email, phone or None, pw_hash,
        )

    seat_ids = list(dict.fromkeys(body.event_seat_ids))
    try:
        booking = await create_hold(cust["user_id"], body.event_id, seat_ids)
    except SeatUnavailableError as e:
        return JSONResponse(status_code=409, content={"error": str(e), "taken": e.taken})

    for seat_id, attendee in body.attendee_names.items():
        if seat_id in seat_ids:  # ignore names for seats that are not part of this sale
            await db.execute(
                "UPDATE booking_items SET attendee_name=$3 WHERE booking_id=$1 AND event_seat_id=$2",
                booking["booking_id"], seat_id, clean_name(attendee),
            )

    method = "BOX_OFFICE_CARD" if body.payment_method.upper() == "CARD" else "BOX_OFFICE_CASH"
    tx_ref = f"BOX-U{user.user_id}-{secrets.token_hex(5).upper()}"
    confirmed = await confirm_booking(booking["booking_id"], tx_ref, method)

    tickets = await db.fetch(
        """SELECT t.*, s.section, s.row_label, s.seat_number, s.seat_type, b.booking_id,
                  e.title AS event_title, e.event_date, e.start_time, e.category, v.name AS venue_name, v.address AS venue_address, v.city AS venue_city, v.latitude::float AS venue_lat, v.longitude::float AS venue_lng, v.arrival_notes AS venue_notes,
                  COALESCE((SELECT json_agg(json_build_object('name', sp.name, 'tier', sp.tier, 'logo_url', sp.logo_url)
                                            ORDER BY CASE sp.tier WHEN 'TITLE' THEN 0 WHEN 'GOLD' THEN 1 WHEN 'SILVER' THEN 2
                                                     WHEN 'BRONZE' THEN 3 ELSE 4 END, sp.sort_order, sp.sponsor_id)
                              FROM event_sponsors sp WHERE sp.event_id = e.event_id), '[]'::json) AS sponsors
             FROM tickets t
             JOIN booking_items bi USING (booking_item_id)
             JOIN bookings b USING (booking_id)
             JOIN event_seats es ON es.event_seat_id = bi.event_seat_id
             JOIN seats s ON s.seat_id = es.seat_id
             JOIN events e ON e.event_id = b.event_id
             JOIN venues v ON v.venue_id = e.venue_id
            WHERE b.booking_id=$1 ORDER BY t.ticket_id ASC""",
        booking["booking_id"],
    )
    return {
        "booking": confirmed,
        "customer": {"name": name, "email": email, "phone": phone or (cust["phone"] or "")},
        "tickets": tickets,
    }


# FR5-FR7: select seats and lock them
@router.post("", status_code=201)
async def hold(body: HoldBody, user: AuthUser = Depends(require_auth("CUSTOMER"))):
    ev = await db.fetchrow("SELECT status, event_date FROM events WHERE event_id=$1", body.event_id)
    if not ev:
        raise HTTPException(404, "Event not found")
    if ev["status"] != "PUBLISHED":
        raise HTTPException(400, "This event is not open for booking")
    if ev["event_date"] < date.today():
        raise HTTPException(400, "Cannot book tickets for a past event")
    try:
        return await create_hold(user.user_id, body.event_id, list(dict.fromkeys(body.event_seat_ids)))
    except SeatUnavailableError as e:
        return JSONResponse(status_code=409, content={"error": str(e), "taken": e.taken})


# FR12: order history (must be declared before "/{booking_id}")
@router.get("/mine")
async def mine(user: AuthUser = Depends(require_auth())):
    return await db.fetch(
        """SELECT b.*, e.title AS event_title, e.event_date, e.start_time, e.category, e.image_url,
                  v.name AS venue_name, v.address AS venue_address, v.city AS venue_city, v.latitude::float AS venue_lat, v.longitude::float AS venue_lng, v.arrival_notes AS venue_notes,
                  (SELECT p.status FROM payments p WHERE p.booking_id=b.booking_id ORDER BY p.payment_id DESC LIMIT 1) AS payment_status,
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
                  v.name AS venue_name, v.address AS venue_address, v.city AS venue_city, v.latitude::float AS venue_lat, v.longitude::float AS venue_lng, v.arrival_notes AS venue_notes,
                  (SELECT p.status FROM payments p WHERE p.booking_id=b.booking_id ORDER BY p.payment_id DESC LIMIT 1) AS payment_status
             FROM bookings b JOIN events e USING (event_id) JOIN venues v USING (venue_id)
            WHERE b.booking_id=$1 AND b.user_id=$2""",
        booking_id, user.user_id,
    )
    if not b:
        raise HTTPException(404, "Not found")
    b["seats"] = await db.fetch(
        """SELECT es.event_seat_id, s.section, s.row_label, s.seat_number, s.seat_type, bi.price, bi.attendee_name
             FROM booking_items bi JOIN event_seats es USING (event_seat_id) JOIN seats s USING (seat_id)
            WHERE bi.booking_id=$1 ORDER BY s.section, s.row_label, s.seat_number""",
        booking_id,
    )
    return b


class AttendeeItem(BaseModel):
    event_seat_id: int
    name: str = Field(default="", max_length=80)


class AttendeesBody(BaseModel):
    attendees: list[AttendeeItem] = Field(max_length=MAX_SEATS_PER_BOOKING)


def clean_name(raw: str | None) -> str | None:
    """Single line, collapsed spaces, max 80 chars; empty becomes NULL."""
    name = " ".join((raw or "").split())[:80]
    return name or None


# Names for the printed badges, entered at checkout. They are copied onto the tickets when payment succeeds.
@router.patch("/{booking_id}/attendees")
async def set_attendees(booking_id: int, body: AttendeesBody, user: AuthUser = Depends(require_auth())):
    b = await db.fetchrow("SELECT user_id, status FROM bookings WHERE booking_id=$1", booking_id)
    if not b or b["user_id"] != user.user_id:
        raise HTTPException(404, "Not found")
    if b["status"] != "PENDING":
        raise HTTPException(409, "Names can only be set while the order is awaiting payment. Edit them on the ticket afterwards.")
    for a in body.attendees:
        await db.execute(
            "UPDATE booking_items SET attendee_name=$3 WHERE booking_id=$1 AND event_seat_id=$2",
            booking_id, a.event_seat_id, clean_name(a.name),
        )
    return {"ok": True}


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
