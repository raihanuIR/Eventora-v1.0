import datetime as dt

import asyncpg
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from .. import db
from ..auth import AuthUser, require_auth
from ..config import settings
from ..services.booking import release_booking
from ..services.mailer import build_cancellation_mails
from .roles import notify

router = APIRouter(
    prefix="/api/organizer", tags=["organizer"], dependencies=[Depends(require_auth("ORGANIZER", "ADMIN"))]
)
_user = require_auth("ORGANIZER", "ADMIN")


# ---- venues + seat layouts (FR13) -----------------------------------------
@router.get("/venues")
async def venues(user: AuthUser = Depends(_user)):
    is_admin = user.role == "ADMIN"
    return await db.fetch(
        """SELECT v.*,
                  u.name AS owner_name,
                  u.role AS owner_role,
                  ($1::boolean OR v.created_by = $2) AS can_edit
             FROM venues v
             LEFT JOIN users u ON u.user_id = v.created_by
            WHERE ($1::boolean OR v.created_by = $2 OR u.role = 'ADMIN' OR v.created_by IS NULL)
            ORDER BY (v.created_by = $2) DESC, v.name ASC""",
        is_admin,
        user.user_id,
    )


class SectionSpec(BaseModel):
    section: str = Field(min_length=1)
    rows: int = Field(ge=1, le=50)
    seats_per_row: int = Field(ge=1, le=100)
    seat_type: str = "REGULAR"


class VenueBody(BaseModel):
    name: str = Field(min_length=1)
    address: str = ""
    city: str = ""
    description: str | None = None
    image_url: str | None = None
    sections: list[SectionSpec] = Field(min_length=1)


def row_label(r: int) -> str:
    return chr(65 + (r % 26)) + (str(r // 26) if r >= 26 else "")


@router.post("/venues", status_code=201)
async def create_venue(body: VenueBody, user: AuthUser = Depends(_user)):
    capacity = sum(s.rows * s.seats_per_row for s in body.sections)
    try:
        async with db.get_pool().acquire() as conn:
            async with conn.transaction():
                v = await conn.fetchrow(
                    "INSERT INTO venues (name,address,city,capacity,description,image_url,created_by) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *",
                    body.name, body.address, body.city, capacity, body.description, body.image_url, user.user_id,
                )
                seats = [
                    (v["venue_id"], sec.section, row_label(r), n, sec.seat_type)
                    for sec in body.sections
                    for r in range(sec.rows)
                    for n in range(1, sec.seats_per_row + 1)
                ]
                await conn.executemany(
                    "INSERT INTO seats (venue_id,section,row_label,seat_number,seat_type) VALUES ($1,$2,$3,$4,$5)",
                    seats,
                )
    except asyncpg.UniqueViolationError:
        raise HTTPException(409, "Duplicate seat in layout")
    return dict(v)


class VenueEditBody(BaseModel):
    name: str | None = Field(default=None, min_length=1)
    address: str | None = None
    city: str | None = None
    description: str | None = None
    image_url: str | None = None


@router.patch("/venues/{venue_id}")
async def update_venue(venue_id: int, body: VenueEditBody, user: AuthUser = Depends(_user)):
    v = await db.fetchrow("SELECT venue_id, created_by FROM venues WHERE venue_id=$1", venue_id)
    if not v:
        raise HTTPException(404, "Venue not found")
    if user.role != "ADMIN" and v["created_by"] != user.user_id:
        raise HTTPException(403, "You can only edit venues you created")
    changes = body.model_dump(exclude_none=True)
    if not changes:
        return await db.fetchrow("SELECT * FROM venues WHERE venue_id=$1", venue_id)
    sets = ", ".join(f"{k}=${i + 2}" for i, k in enumerate(changes))
    return await db.fetchrow(f"UPDATE venues SET {sets} WHERE venue_id=$1 RETURNING *", venue_id, *changes.values())


# ---- events (FR13) ---------------------------------------------------------
class EventBody(BaseModel):
    venue_id: int
    title: str = Field(min_length=1)
    description: str = ""
    event_date: dt.date
    start_time: dt.time
    prices: dict[str, float]  # per seat_type, e.g. {"VIP": 1500, "REGULAR": 500}
    category: str = "Other"
    image_url: str | None = None
    publish: bool = False
    accept_terms: bool = False
    terms_version: str | None = None


@router.post("/events", status_code=201)
async def create_event(body: EventBody, user: AuthUser = Depends(_user)):
    if user.role != "ADMIN" and not body.accept_terms:
        raise HTTPException(400, "You must accept the Organizer Terms & Commission Agreement before creating an event")
    if body.event_date < dt.date.today():
        raise HTTPException(400, "Event date cannot be in the past")
    if any(p < 0 for p in body.prices.values()):
        raise HTTPException(400, "Prices cannot be negative")
    types = [r["seat_type"] for r in await db.fetch("SELECT DISTINCT seat_type FROM seats WHERE venue_id=$1", body.venue_id)]
    if not types:
        raise HTTPException(400, "Venue has no seats")
    missing = [t for t in types if t not in body.prices]
    if missing:
        raise HTTPException(400, f"Missing price for: {', '.join(missing)}")

    terms_ver = (body.terms_version or settings.organizer_terms_version) if body.accept_terms else None
    async with db.get_pool().acquire() as conn:
        async with conn.transaction():
            ev = await conn.fetchrow(
                """INSERT INTO events (organizer_id,venue_id,title,description,event_date,start_time,status,category,image_url,terms_accepted_at,terms_version)
                   VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9, CASE WHEN $10::boolean THEN now() ELSE NULL END, $11) RETURNING *""",
                user.user_id, body.venue_id, body.title, body.description,
                body.event_date, body.start_time, "PUBLISHED" if body.publish else "DRAFT",
                body.category, body.image_url, body.accept_terms, terms_ver,
            )
            for seat_type, price in body.prices.items():
                await conn.execute(
                    """INSERT INTO event_seats (event_id, seat_id, price)
                       SELECT $1, seat_id, $3 FROM seats WHERE venue_id=$2 AND seat_type=$4""",
                    ev["event_id"], body.venue_id, price, seat_type,
                )
    return dict(ev)


@router.get("/events")
async def my_events(user: AuthUser = Depends(_user)):
    where = "" if user.role == "ADMIN" else "WHERE e.organizer_id = $1"
    args = [] if user.role == "ADMIN" else [user.user_id]
    return await db.fetch(
        f"""SELECT e.*, v.name AS venue_name,
                   (SELECT COUNT(*) FROM event_seats es WHERE es.event_id=e.event_id AND es.status='BOOKED')::int AS booked,
                   (SELECT COUNT(*) FROM event_seats es WHERE es.event_id=e.event_id)::int AS total_seats
              FROM events e JOIN venues v USING (venue_id) {where} ORDER BY e.event_date DESC""",
        *args,
    )


async def _own_event(event_id: int, user: AuthUser) -> dict:
    e = await db.fetchrow("SELECT * FROM events WHERE event_id=$1", event_id)
    if not e:
        raise HTTPException(404, "Not found")
    if user.role != "ADMIN" and e["organizer_id"] != user.user_id:
        raise HTTPException(403, "Forbidden")
    return e


class EditBody(BaseModel):
    title: str | None = Field(default=None, min_length=1)
    description: str | None = None
    event_date: dt.date | None = None
    start_time: dt.time | None = None
    status: str | None = Field(default=None, pattern="^(DRAFT|PUBLISHED)$")
    category: str | None = None
    image_url: str | None = None


@router.patch("/events/{event_id}")
async def edit_event(event_id: int, body: EditBody, user: AuthUser = Depends(_user)):
    e = await _own_event(event_id, user)
    if e["status"] == "CANCELLED":
        raise HTTPException(409, "Cannot edit a cancelled event")
    if body.event_date is not None and body.event_date < dt.date.today():
        raise HTTPException(400, "Event date cannot be in the past")
    if body.status == "DRAFT" and e["status"] == "PUBLISHED":
        has_sales = await db.fetchval("SELECT EXISTS(SELECT 1 FROM event_seats WHERE event_id=$1 AND status='BOOKED')", event_id)
        if has_sales:
            raise HTTPException(409, "Cannot unpublish an event that already has sold tickets")
    changes = body.model_dump(exclude_none=True)
    if not changes:
        return e
    sets = ", ".join(f"{k}=${i + 2}" for i, k in enumerate(changes))  # keys come from the model, not the client
    return await db.fetchrow(f"UPDATE events SET {sets} WHERE event_id=$1 RETURNING *", event_id, *changes.values())


async def cancel_event_everywhere(event_id: int) -> None:
    """Cancel an event, free pending holds, void tickets, record refunds and email every affected customer."""
    await db.execute("UPDATE events SET status='CANCELLED' WHERE event_id=$1", event_id)
    for r in await db.fetch("SELECT booking_id FROM bookings WHERE event_id=$1 AND status='PENDING'", event_id):
        await release_booking(r["booking_id"], "CANCELLED")
    async with db.get_pool().acquire() as conn:
        async with conn.transaction():
            cancelled = await conn.fetch(
                "UPDATE bookings SET status='CANCELLED' WHERE event_id=$1 AND status='CONFIRMED' RETURNING booking_id",
                event_id,
            )
            booking_ids = [r["booking_id"] for r in cancelled]
            await conn.execute(
                """UPDATE tickets SET status='CANCELLED' WHERE status='VALID' AND booking_item_id IN
                     (SELECT bi.booking_item_id FROM booking_items bi JOIN bookings b USING (booking_id) WHERE b.event_id=$1)""",
                event_id,
            )
            refunded = await conn.fetch(
                """UPDATE payments SET status='REFUNDED', refunded_at=now()
                    WHERE booking_id = ANY($1::int[]) AND status='SUCCESS' RETURNING booking_id, amount""",
                booking_ids,
            )
    refunds = {r["booking_id"]: float(r["amount"]) for r in refunded}
    for to, subject, body in await build_cancellation_mails(booking_ids, refunds, "the organizer cancelled this event"):
        notify(to, subject, body)


@router.post("/events/{event_id}/cancel")
async def cancel_event(event_id: int, user: AuthUser = Depends(_user)):
    await _own_event(event_id, user)
    await cancel_event_everywhere(event_id)
    return {"ok": True}


@router.get("/stats")
async def stats(user: AuthUser = Depends(_user)):
    who = "" if user.role == "ADMIN" else "AND e.organizer_id = $1"
    args = [] if user.role == "ADMIN" else [user.user_id]
    return await db.fetchrow(
        f"""SELECT COUNT(DISTINCT e.event_id)::int AS events,
                   COUNT(DISTINCT e.event_id) FILTER (WHERE e.status='PUBLISHED' AND e.event_date >= CURRENT_DATE)::int AS upcoming,
                   COUNT(es.event_seat_id) FILTER (WHERE es.status='BOOKED')::int AS tickets_sold,
                   COUNT(es.event_seat_id)::int AS tickets_total,
                   COALESCE(SUM(es.price) FILTER (WHERE es.status='BOOKED'),0) AS revenue
              FROM events e LEFT JOIN event_seats es USING (event_id)
             WHERE e.status <> 'CANCELLED' {who}""",
        *args,
    )


@router.get("/events/{event_id}")
async def event_manage(event_id: int, user: AuthUser = Depends(_user)):
    e = await _own_event(event_id, user)
    e["venue"] = await db.fetchrow("SELECT venue_id,name,city FROM venues WHERE venue_id=$1", e["venue_id"])
    e["tiers"] = await db.fetch(
        """SELECT s.seat_type, MIN(es.price) AS price, COUNT(*)::int AS total,
                  COUNT(*) FILTER (WHERE es.status='BOOKED')::int AS sold,
                  COUNT(*) FILTER (WHERE es.status='HELD')::int AS held,
                  COALESCE(SUM(es.price) FILTER (WHERE es.status='BOOKED'),0) AS revenue
             FROM event_seats es JOIN seats s USING (seat_id)
            WHERE es.event_id=$1 GROUP BY s.seat_type ORDER BY MIN(es.price) DESC""",
        event_id,
    )
    e["recent_orders"] = await db.fetch(
        """SELECT b.booking_id, b.total_amount, b.created_at, u.name AS customer,
                  (SELECT COUNT(*) FROM booking_items bi WHERE bi.booking_id=b.booking_id)::int AS seats
             FROM bookings b JOIN users u USING (user_id)
            WHERE b.event_id=$1 AND b.status='CONFIRMED' ORDER BY b.created_at DESC LIMIT 10""",
        event_id,
    )
    e["checked_in"] = await db.fetchval(
        """SELECT COUNT(*)::int FROM tickets t
             JOIN booking_items bi USING (booking_item_id)
             JOIN bookings b USING (booking_id)
            WHERE b.event_id=$1 AND t.status='USED'""",
        event_id,
    ) or 0
    e["attendees"] = await db.fetch(
        """SELECT t.ticket_id, b.booking_id, t.status, t.used_at, t.issued_at,
                  u.name AS customer_name, u.email AS customer_email, u.phone AS customer_phone,
                  s.section, s.row_label, s.seat_number, s.seat_type, bi.price,
                  (SELECT p.method FROM payments p WHERE p.booking_id=b.booking_id AND p.status='SUCCESS' ORDER BY p.paid_at DESC LIMIT 1) AS payment_method
             FROM tickets t
             JOIN booking_items bi USING (booking_item_id)
             JOIN bookings b USING (booking_id)
             JOIN users u ON u.user_id = b.user_id
             JOIN event_seats es ON es.event_seat_id = bi.event_seat_id
             JOIN seats s ON s.seat_id = es.seat_id
            WHERE b.event_id=$1
            ORDER BY t.issued_at DESC""",
        event_id,
    )
    return e


@router.get("/payouts")
async def organizer_payouts(user: AuthUser = Depends(_user)):
    summary = await db.fetchrow(
        """SELECT
             COALESCE((
               SELECT SUM(p.amount)::float FROM payments p
                 JOIN bookings b USING (booking_id) JOIN events e USING (event_id)
                WHERE e.organizer_id=$1 AND b.status='CONFIRMED' AND p.status='SUCCESS'
                  AND COALESCE(p.method,'') NOT LIKE 'BOX_OFFICE_%'
             ), 0) AS online_gross,
             COALESCE((
               SELECT SUM(p.platform_fee)::float FROM payments p
                 JOIN bookings b USING (booking_id) JOIN events e USING (event_id)
                WHERE e.organizer_id=$1 AND b.status='CONFIRMED' AND p.status='SUCCESS'
                  AND COALESCE(p.method,'') NOT LIKE 'BOX_OFFICE_%'
             ), 0) AS online_commission,
             COALESCE((
               SELECT SUM(p.amount)::float FROM payments p
                 JOIN bookings b USING (booking_id) JOIN events e USING (event_id)
                WHERE e.organizer_id=$1 AND b.status='CONFIRMED' AND p.status='SUCCESS'
                  AND COALESCE(p.method,'') LIKE 'BOX_OFFICE_%'
             ), 0) AS box_office_gross,
             COALESCE((
               SELECT SUM(p.platform_fee)::float FROM payments p
                 JOIN bookings b USING (booking_id) JOIN events e USING (event_id)
                WHERE e.organizer_id=$1 AND b.status='CONFIRMED' AND p.status='SUCCESS'
                  AND COALESCE(p.method,'') LIKE 'BOX_OFFICE_%'
             ), 0) AS box_office_commission,
             COALESCE((SELECT SUM(amount)::float FROM payouts WHERE organizer_id=$1), 0) AS paid_out""",
        user.user_id,
    )
    s = dict(summary)
    total_commission = round(s["online_commission"] + s["box_office_commission"], 2)
    balance_due = round(s["online_gross"] - total_commission - s["paid_out"], 2)
    history = await db.fetch(
        """SELECT p.payout_id, p.amount::float, p.method, p.reference, p.note, p.created_at,
                  u.name AS recorded_by_name
             FROM payouts p
             LEFT JOIN users u ON u.user_id = p.recorded_by
            WHERE p.organizer_id=$1
            ORDER BY p.created_at DESC LIMIT 100""",
        user.user_id,
    )
    return {
        "rates": {
            "online": settings.online_commission_rate,
            "box_office": settings.box_office_commission_rate,
            "terms_version": settings.organizer_terms_version,
        },
        "summary": {
            **s,
            "total_commission": total_commission,
            "balance_due": balance_due,
        },
        "payouts": history,
    }
