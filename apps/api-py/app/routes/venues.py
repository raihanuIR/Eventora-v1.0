from fastapi import APIRouter, HTTPException

from .. import db

router = APIRouter(prefix="/api/venues", tags=["venues"])

_UPCOMING = "(SELECT COUNT(*) FROM events e WHERE e.venue_id=v.venue_id AND e.status='PUBLISHED' AND e.event_date >= CURRENT_DATE)::int"


@router.get("")
async def list_venues():
    return await db.fetch(
        f"""SELECT v.venue_id, v.name, v.address, v.city, v.capacity, v.description, v.image_url,
                   v.latitude::float AS latitude, v.longitude::float AS longitude, v.arrival_notes, v.seat_curve::float AS seat_curve,
                   {_UPCOMING} AS upcoming_events
              FROM venues v ORDER BY upcoming_events DESC, v.name"""
    )


@router.get("/{venue_id}")
async def venue_detail(venue_id: int):
    v = await db.fetchrow(
        f"""SELECT v.venue_id, v.name, v.address, v.city, v.capacity, v.description, v.image_url,
                   v.latitude::float AS latitude, v.longitude::float AS longitude, v.arrival_notes, v.seat_curve::float AS seat_curve,
                   {_UPCOMING} AS upcoming_events
              FROM venues v WHERE v.venue_id=$1""",
        venue_id,
    )
    if not v:
        raise HTTPException(404, "Venue not found")
    v["sections"] = await db.fetch(
        """SELECT section, seat_type,
                  COUNT(*)::int AS seats,
                  COUNT(DISTINCT row_label)::int AS rows,
                  COALESCE(MAX(seat_number), 0)::int AS seats_per_row
             FROM seats WHERE venue_id=$1
            GROUP BY section, seat_type
            ORDER BY CASE seat_type WHEN 'VIP' THEN 0 WHEN 'PREMIUM' THEN 1 ELSE 2 END, section""",
        venue_id,
    )
    v["events"] = await db.fetch(
        """SELECT e.event_id, e.title, e.description, e.event_date, e.start_time, e.status, e.category, e.image_url,
                  json_build_object('venue_id',v.venue_id,'name',v.name,'address',v.address,'city',v.city,'capacity',v.capacity,
                                    'latitude',v.latitude::float,'longitude',v.longitude::float,'arrival_notes',v.arrival_notes,'seat_curve',v.seat_curve::float) AS venue,
                  (SELECT MIN(price) FROM event_seats es WHERE es.event_id=e.event_id) AS min_price,
                  (SELECT MAX(price) FROM event_seats es WHERE es.event_id=e.event_id) AS max_price,
                  (SELECT COUNT(*) FROM event_seats es WHERE es.event_id=e.event_id AND es.status='AVAILABLE')::int AS available_seats,
                  (SELECT COUNT(*) FROM event_seats es WHERE es.event_id=e.event_id)::int AS total_seats
             FROM events e JOIN venues v USING (venue_id)
            WHERE e.venue_id=$1 AND e.status='PUBLISHED' AND e.event_date >= CURRENT_DATE
            ORDER BY e.event_date, e.start_time""",
        venue_id,
    )
    return v
