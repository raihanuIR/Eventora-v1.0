import datetime as dt

import asyncpg
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator

from .. import db
from ..auth import AuthUser, require_auth
from ..config import settings
from ..services import media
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
                  (SELECT json_agg(x) FROM (
                       SELECT section, seat_type, COUNT(DISTINCT row_label)::int AS rows, MAX(seat_number)::int AS seats_per_row
                         FROM seats WHERE venue_id = v.venue_id GROUP BY section, seat_type ORDER BY section) x) AS sections,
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
    aisles: list[int] = []  # seat numbers after which the map leaves a gap, e.g. [6, 14]

    @model_validator(mode="after")
    def _aisles(self):
        if any(a < 1 or a >= self.seats_per_row for a in self.aisles):
            raise ValueError("An aisle must come after a seat and before the last seat of the row")
        self.aisles = sorted(set(self.aisles))
        return self


def _check_geo(lat: float | None, lng: float | None) -> None:
    if (lat is None) != (lng is None):
        raise ValueError("Give both latitude and longitude, or neither")
    if lat is not None and not (-90 <= lat <= 90 and -180 <= lng <= 180):
        raise ValueError("Latitude must be between -90 and 90 and longitude between -180 and 180")


class VenueBody(BaseModel):
    name: str = Field(min_length=1)
    address: str = ""
    city: str = ""
    description: str | None = None
    image_url: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    arrival_notes: str | None = Field(default=None, max_length=500)  # gate, parking, landmark, nearest bus stop
    seat_curve: float = Field(default=0, ge=0, le=1)  # 0 flat rows, 1 strongly curved
    sections: list[SectionSpec] = Field(min_length=1)

    @model_validator(mode="after")
    def _geo(self):
        _check_geo(self.latitude, self.longitude)
        return self


def row_label(r: int) -> str:
    return chr(65 + (r % 26)) + (str(r // 26) if r >= 26 else "")


@router.post("/venues", status_code=201)
async def create_venue(body: VenueBody, user: AuthUser = Depends(_user)):
    capacity = sum(s.rows * s.seats_per_row for s in body.sections)
    try:
        async with db.get_pool().acquire() as conn:
            async with conn.transaction():
                v = await conn.fetchrow(
                    "INSERT INTO venues (name,address,city,capacity,description,image_url,created_by,latitude,longitude,arrival_notes,seat_curve) "
                    "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *",
                    body.name, body.address, body.city, capacity, body.description, body.image_url, user.user_id,
                    body.latitude, body.longitude, (body.arrival_notes or "").strip() or None, body.seat_curve,
                )
                seats = [
                    (v["venue_id"], sec.section, row_label(r), n, sec.seat_type, sec.aisles or None)
                    for sec in body.sections
                    for r in range(sec.rows)
                    for n in range(1, sec.seats_per_row + 1)
                ]
                await conn.executemany(
                    "INSERT INTO seats (venue_id,section,row_label,seat_number,seat_type,gap_after) VALUES ($1,$2,$3,$4,$5,$6)",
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
    latitude: float | None = None   # send both (or both null to remove the pin)
    longitude: float | None = None
    arrival_notes: str | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def _geo(self):
        sent = self.model_fields_set
        if ("latitude" in sent) != ("longitude" in sent):
            raise ValueError("Send latitude and longitude together")
        if "latitude" in sent:
            _check_geo(self.latitude, self.longitude)
        return self


@router.patch("/venues/{venue_id}")
async def update_venue(venue_id: int, body: VenueEditBody, user: AuthUser = Depends(_user)):
    v = await db.fetchrow("SELECT venue_id, created_by FROM venues WHERE venue_id=$1", venue_id)
    if not v:
        raise HTTPException(404, "Venue not found")
    if user.role != "ADMIN" and v["created_by"] != user.user_id:
        raise HTTPException(403, "You can only edit venues you created")
    changes = body.model_dump(exclude_none=True, exclude={"latitude", "longitude", "arrival_notes"})
    sent = body.model_fields_set
    if "latitude" in sent:  # explicit null on both clears the pin
        changes["latitude"], changes["longitude"] = body.latitude, body.longitude
    if "arrival_notes" in sent:
        changes["arrival_notes"] = (body.arrival_notes or "").strip() or None
    if not changes:
        return await db.fetchrow("SELECT * FROM venues WHERE venue_id=$1", venue_id)
    sets = ", ".join(f"{k}=${i + 2}" for i, k in enumerate(changes))  # keys come from the model, not the client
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
                """INSERT INTO events (organizer_id,venue_id,title,description,event_date,start_time,status,category,image_url,terms_accepted_at,terms_version,published_at)
                   VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9, CASE WHEN $10::boolean THEN now() ELSE NULL END, $11,
                           CASE WHEN $7 = 'PUBLISHED' THEN now() ELSE NULL END) RETURNING *""",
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
                   (e.status = 'PUBLISHED' AND ((e.event_date + e.start_time) AT TIME ZONE 'Asia/Dhaka') - interval '2 hours' <= now()
                    AND now() <= ((e.event_date + e.start_time) AT TIME ZONE 'Asia/Dhaka') + interval '8 hours') AS live,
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
    if changes.get("status") == "PUBLISHED":
        sets += ", published_at = COALESCE(published_at, now())"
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
    totals = await db.fetchrow(
        f"""SELECT COUNT(DISTINCT e.event_id)::int AS events,
                   COUNT(DISTINCT e.event_id) FILTER (WHERE e.status='PUBLISHED' AND e.event_date >= CURRENT_DATE)::int AS upcoming,
                   COUNT(es.event_seat_id) FILTER (WHERE es.status='BOOKED')::int AS tickets_sold,
                   COUNT(es.event_seat_id)::int AS tickets_total,
                   COALESCE(SUM(es.price) FILTER (WHERE es.status='BOOKED'),0) AS revenue
              FROM events e LEFT JOIN event_seats es USING (event_id)
             WHERE e.status <> 'CANCELLED' {who}""",
        *args,
    )
    # tickets sold per day for the last 14 days (confirmed bookings, by the day they were made)
    daily = await db.fetch(
        f"""SELECT d::date AS day,
                  COALESCE((SELECT COUNT(*) FROM booking_items bi
                              JOIN bookings b USING (booking_id) JOIN events e ON e.event_id = b.event_id
                             WHERE b.status = 'CONFIRMED' AND b.created_at::date = d::date {who}), 0)::int AS tickets
             FROM generate_series(CURRENT_DATE - 13, CURRENT_DATE, interval '1 day') d ORDER BY d""",
        *args,
    )
    # first-run checklist: add a venue, create an event, publish it, share it (each ticks itself from real data)
    checklist = await db.fetchrow(
        """SELECT (SELECT COUNT(*) FROM (SELECT venue_id FROM venues WHERE created_by = $1
                                        UNION SELECT venue_id FROM events WHERE organizer_id = $1) t)::int AS venues,
                  COUNT(*)::int AS events,
                  COUNT(*) FILTER (WHERE status IN ('PUBLISHED','COMPLETED'))::int AS published,
                  COUNT(*) FILTER (WHERE shared_at IS NOT NULL)::int AS shared
             FROM events WHERE organizer_id = $1""",
        user.user_id,
    )
    return {**totals, "daily": daily, "checklist": checklist}


@router.post("/events/{event_id}/shared")
async def mark_shared(event_id: int, user: AuthUser = Depends(_user)):
    """The organizer copied or shared the event link: ticks the "share it" step. Only the first time is remembered."""
    await _own_event(event_id, user)
    await db.execute("UPDATE events SET shared_at = COALESCE(shared_at, now()) WHERE event_id=$1", event_id)
    return {"ok": True}


@router.get("/events/{event_id}")
async def event_manage(event_id: int, user: AuthUser = Depends(_user)):
    e = await _own_event(event_id, user)
    e["live"] = bool(await db.fetchval(
        """SELECT $2 = 'PUBLISHED' AND ((event_date + start_time) AT TIME ZONE 'Asia/Dhaka') - interval '2 hours' <= now()
                  AND now() <= ((event_date + start_time) AT TIME ZONE 'Asia/Dhaka') + interval '8 hours'
             FROM events WHERE event_id=$1""", event_id, e["status"]))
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
    e["sponsors"] = await _sponsors(event_id)
    summary = await db.fetchrow(
        "SELECT COALESCE(ROUND(AVG(rating)::numeric, 2), 0)::float AS avg, COUNT(*)::int AS n FROM event_feedback WHERE event_id=$1", event_id
    )
    e["rating_avg"], e["rating_count"] = summary["avg"], summary["n"]
    e["feedback"] = await db.fetch(
        """SELECT f.rating, f.comment, f.updated_at, COALESCE(NULLIF(t.attendee_name, ''), u.name) AS name
             FROM event_feedback f JOIN tickets t USING (ticket_id) JOIN users u ON u.user_id = f.user_id
            WHERE f.event_id=$1 ORDER BY f.updated_at DESC LIMIT 30""",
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


# ---- sponsors ---------------------------------------------------------------
MAX_SPONSORS = 20
_TIER_RE = "^(TITLE|GOLD|SILVER|BRONZE|PARTNER)$"


async def _sponsors(event_id: int):
    return await db.fetch(
        """SELECT sponsor_id, name, tier, logo_url, link_url, sort_order FROM event_sponsors
            WHERE event_id=$1 ORDER BY CASE tier WHEN 'TITLE' THEN 0 WHEN 'GOLD' THEN 1 WHEN 'SILVER' THEN 2
                     WHEN 'BRONZE' THEN 3 ELSE 4 END, sort_order, sponsor_id""",
        event_id,
    )


def _clean_url(value: str | None) -> str | None:
    try:
        return media.clean_http_url(value)
    except media.MediaError as exc:
        raise HTTPException(400, str(exc)) from exc


class SponsorBody(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    tier: str = Field(default="PARTNER", pattern=_TIER_RE)
    logo_url: str | None = Field(default=None, max_length=500)
    link_url: str | None = Field(default=None, max_length=500)
    sort_order: int = Field(default=0, ge=0, le=1000)


class SponsorEditBody(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    tier: str | None = Field(default=None, pattern=_TIER_RE)
    logo_url: str | None = Field(default=None, max_length=500)
    link_url: str | None = Field(default=None, max_length=500)
    sort_order: int | None = Field(default=None, ge=0, le=1000)


class LogoUploadBody(BaseModel):
    data: str = Field(min_length=20, max_length=2_300_000)  # base64 / data URL of a PNG, JPG or WebP


@router.get("/events/{event_id}/sponsors")
async def list_sponsors(event_id: int, user: AuthUser = Depends(_user)):
    await _own_event(event_id, user)
    return {"sponsors": await _sponsors(event_id), "upload_enabled": media.configured()}


@router.post("/events/{event_id}/sponsors", status_code=201)
async def add_sponsor(event_id: int, body: SponsorBody, user: AuthUser = Depends(_user)):
    await _own_event(event_id, user)
    count = await db.fetchval("SELECT COUNT(*) FROM event_sponsors WHERE event_id=$1", event_id)
    if count >= MAX_SPONSORS:
        raise HTTPException(409, f"An event can have at most {MAX_SPONSORS} sponsors")
    return await db.fetchrow(
        """INSERT INTO event_sponsors (event_id, name, tier, logo_url, link_url, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6) RETURNING sponsor_id, name, tier, logo_url, link_url, sort_order""",
        event_id, body.name.strip(), body.tier, _clean_url(body.logo_url), _clean_url(body.link_url), body.sort_order,
    )


@router.patch("/events/{event_id}/sponsors/{sponsor_id}")
async def edit_sponsor(event_id: int, sponsor_id: int, body: SponsorEditBody, user: AuthUser = Depends(_user)):
    await _own_event(event_id, user)
    changes = body.model_dump(exclude_unset=True)
    if "name" in changes:
        if changes["name"] is None:
            raise HTTPException(400, "Name is required")
        changes["name"] = changes["name"].strip()
    for key in ("logo_url", "link_url"):
        if key in changes:
            changes[key] = _clean_url(changes[key])
    if "tier" in changes and changes["tier"] is None:
        raise HTTPException(400, "Tier is required")
    if "sort_order" in changes and changes["sort_order"] is None:
        changes.pop("sort_order")
    if not changes:
        raise HTTPException(400, "Nothing to change")
    sets = ", ".join(f"{k}=${i + 3}" for i, k in enumerate(changes))  # keys come from the model, not the client
    row = await db.fetchrow(
        f"UPDATE event_sponsors SET {sets} WHERE sponsor_id=$1 AND event_id=$2 "
        "RETURNING sponsor_id, name, tier, logo_url, link_url, sort_order",
        sponsor_id, event_id, *changes.values(),
    )
    if not row:
        raise HTTPException(404, "Sponsor not found")
    return row


@router.delete("/events/{event_id}/sponsors/{sponsor_id}")
async def delete_sponsor(event_id: int, sponsor_id: int, user: AuthUser = Depends(_user)):
    await _own_event(event_id, user)
    deleted = await db.fetchval(
        "DELETE FROM event_sponsors WHERE sponsor_id=$1 AND event_id=$2 RETURNING sponsor_id", sponsor_id, event_id
    )
    if not deleted:
        raise HTTPException(404, "Sponsor not found")
    return {"ok": True}


class ImageUploadBody(BaseModel):
    data: str = Field(min_length=20, max_length=3_000_000)  # base64 / data URL of a PNG, JPG or WebP
    kind: str = Field(default="cover", pattern="^(cover|venue)$")


@router.post("/uploads/image")
async def upload_image(body: ImageUploadBody, user: AuthUser = Depends(_user)):
    """Uploads an event cover or venue photo (PNG, JPEG or WebP, up to 2 MB) and returns its https URL."""
    try:
        data = media.decode_data_url(body.data, max_bytes=media.MAX_IMAGE_BYTES)
        return {"url": await media.upload_image(data, media.FOLDERS[body.kind])}
    except media.MediaError as exc:
        raise HTTPException(400, str(exc)) from exc


@router.post("/sponsor-logo")
async def upload_sponsor_logo(body: LogoUploadBody, user: AuthUser = Depends(_user)):
    """Uploads a logo to the image host and returns its https URL (the client then saves it on the sponsor)."""
    try:
        data = media.decode_data_url(body.data)
        return {"url": await media.upload_logo(data)}
    except media.MediaError as exc:
        raise HTTPException(400, str(exc)) from exc
