from fastapi import APIRouter, HTTPException

from .. import db

router = APIRouter(prefix="/api/events", tags=["events"])

CATEGORIES = ["Concert", "Tech", "Sports", "Theatre", "Comedy", "Festival", "Other"]

_VENUE = """json_build_object('venue_id',v.venue_id,'name',v.name,'address',v.address,
                              'city',v.city,'capacity',v.capacity,
                              'latitude',v.latitude::float,'longitude',v.longitude::float,'arrival_notes',v.arrival_notes,'seat_curve',v.seat_curve::float)"""

_STATS = """(SELECT MIN(price) FROM event_seats es WHERE es.event_id=e.event_id) AS min_price,
            (SELECT MAX(price) FROM event_seats es WHERE es.event_id=e.event_id) AS max_price,
            (SELECT COUNT(*) FROM event_seats es WHERE es.event_id=e.event_id AND es.status='AVAILABLE')::int AS available_seats,
            (SELECT COUNT(*) FROM event_seats es WHERE es.event_id=e.event_id)::int AS total_seats"""


@router.get("/categories")
async def categories():
    return CATEGORIES


# FR2, FR3: browse/search upcoming events
@router.get("")
async def list_events(q: str = "", category: str | None = None):
    return await db.fetch(
        f"""SELECT e.event_id, e.title, e.description, e.event_date, e.start_time, e.status,
                   e.category, e.image_url, {_VENUE} AS venue, {_STATS}
              FROM events e JOIN venues v USING (venue_id)
             WHERE e.status='PUBLISHED' AND e.event_date >= CURRENT_DATE
               AND (e.title ILIKE $1 OR v.name ILIKE $1 OR e.description ILIKE $1)
               AND ($2::text IS NULL OR e.category = $2)
             ORDER BY e.event_date, e.start_time""",
        f"%{q}%", category,
    )


# Event detail page: venue, organizer and price tiers
@router.get("/{event_id}")
async def event_detail(event_id: int):
    e = await db.fetchrow(
        f"""SELECT e.event_id, e.title, e.description, e.event_date, e.start_time, e.status,
                   e.category, e.image_url, u.name AS organizer_name, {_VENUE} AS venue, {_STATS}
              FROM events e JOIN venues v USING (venue_id) JOIN users u ON u.user_id = e.organizer_id
             WHERE e.event_id=$1 AND e.status IN ('PUBLISHED','CANCELLED','COMPLETED')""",
        event_id,
    )
    if not e:
        raise HTTPException(404, "Event not found")
    e["tiers"] = await db.fetch(
        """SELECT s.seat_type, MIN(es.price) AS min_price, MAX(es.price) AS max_price,
                  COUNT(*)::int AS total, COUNT(*) FILTER (WHERE es.status='AVAILABLE')::int AS available
             FROM event_seats es JOIN seats s USING (seat_id)
            WHERE es.event_id=$1 GROUP BY s.seat_type ORDER BY MIN(es.price) DESC""",
        event_id,
    )
    e["sponsors"] = await db.fetch(
        """SELECT sponsor_id, name, tier, logo_url, link_url FROM event_sponsors
            WHERE event_id=$1 ORDER BY CASE tier WHEN 'TITLE' THEN 0 WHEN 'GOLD' THEN 1 WHEN 'SILVER' THEN 2
                     WHEN 'BRONZE' THEN 3 ELSE 4 END, sort_order, sponsor_id""",
        event_id,
    )
    return e


# FR4: seat map with live status
@router.get("/{event_id}/seats")
async def event_seats(event_id: int):
    return await db.fetch(
        """SELECT es.event_seat_id, s.seat_id, s.section, s.row_label, s.seat_number, s.seat_type,
                  es.price, es.status, s.gap_after
             FROM event_seats es JOIN seats s USING (seat_id)
            WHERE es.event_id=$1 ORDER BY s.section, s.row_label, s.seat_number""",
        event_id,
    )
