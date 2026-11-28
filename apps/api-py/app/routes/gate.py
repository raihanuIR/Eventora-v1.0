"""Entry-gate support for staff: today's events, the live check-in count, and the latest scans."""
from fastapi import APIRouter, Depends, HTTPException

from .. import db
from ..auth import AuthUser, require_auth

router = APIRouter(prefix="/api/gate", tags=["gate"])
_staff = require_auth("STAFF", "ADMIN")

RECENT_LIMIT = 10
TZ = "Asia/Dhaka"

# An event counts as "live" from two hours before it starts until eight hours after.
_START = f"((e.event_date + e.start_time) AT TIME ZONE '{TZ}')"
_COUNTS = """
  (SELECT COUNT(*)::int FROM tickets t JOIN booking_items bi USING (booking_item_id) JOIN bookings b USING (booking_id)
    WHERE b.event_id = e.event_id AND b.status = 'CONFIRMED' AND t.status IN ('VALID','USED')) AS sold,
  (SELECT COUNT(*)::int FROM tickets t JOIN booking_items bi USING (booking_item_id) JOIN bookings b USING (booking_id)
    WHERE b.event_id = e.event_id AND b.status = 'CONFIRMED' AND t.status = 'USED') AS checked_in
"""


async def _assert_gate_access(event_id: int, user: AuthUser) -> dict:
    e = await db.fetchrow("SELECT event_id, organizer_id, title, status FROM events WHERE event_id=$1", event_id)
    if not e:
        raise HTTPException(404, "Event not found")
    if user.role != "ADMIN":
        allowed = await db.fetchval(
            "SELECT EXISTS(SELECT 1 FROM staff_assignments WHERE staff_id=$1 AND (organizer_id IS NULL OR organizer_id=$2))",
            user.user_id, e["organizer_id"],
        )
        if not allowed:
            raise HTTPException(403, "You are not assigned to this event")
    return e


# on today (Dhaka time) or running right now: these are the events a gate can check people into
_OPEN = (f"(e.event_date = (now() AT TIME ZONE '{TZ}')::date "
         f"OR ({_START} - interval '2 hours' <= now() AND now() <= {_START} + interval '8 hours'))")
UPCOMING_LIMIT = 100


async def _gate_events(user: AuthUser, when: str, order: str) -> list[dict]:
    """Published events this person may work the gate for that match `when`."""
    params: list = []
    scope = ""
    if user.role != "ADMIN":
        params.append(user.user_id)
        scope = ("AND EXISTS (SELECT 1 FROM staff_assignments sa WHERE sa.staff_id = $1 "
                 "AND (sa.organizer_id IS NULL OR sa.organizer_id = e.organizer_id))")
    return await db.fetch(
        f"""SELECT e.event_id, e.title, e.event_date, e.start_time, v.name AS venue_name,
                   ({_START} - interval '2 hours' <= now() AND now() <= {_START} + interval '8 hours') AS live,
                   {_OPEN} AS open,
                   {_COUNTS}
              FROM events e JOIN venues v USING (venue_id)
             WHERE e.status = 'PUBLISHED' AND {when} {scope}
             ORDER BY {order}""",
        *params,
    )


@router.get("/today")
async def today(user: AuthUser = Depends(_staff)):
    """The events this person can scan for that are on today or running right now, live one first."""
    return await _gate_events(user, _OPEN, "live DESC, e.start_time ASC, e.event_id ASC")


@router.get("/events")
async def events(user: AuthUser = Depends(_staff)):
    """Today's events (open for check-in) followed by the upcoming ones, for the gate's event list."""
    upcoming = f"(e.event_date > (now() AT TIME ZONE '{TZ}')::date OR {_OPEN})"
    rows = await _gate_events(user, upcoming, "open DESC, live DESC, e.event_date ASC, e.start_time ASC, e.event_id ASC")
    return rows[:UPCOMING_LIMIT]


@router.get("/events/{event_id}/stats")
async def stats(event_id: int, user: AuthUser = Depends(_staff)):
    await _assert_gate_access(event_id, user)
    return await db.fetchrow(f"SELECT {_COUNTS} FROM events e WHERE e.event_id = $1", event_id)


@router.get("/events/{event_id}/scans")
async def recent_scans(event_id: int, user: AuthUser = Depends(_staff)):
    await _assert_gate_access(event_id, user)
    return await db.fetch(
        f"""SELECT t.ticket_id, t.used_at,
                   COALESCE(NULLIF(t.attendee_name, ''), cu.name) AS holder,
                   s.section || ' · Row ' || s.row_label || ' · Seat ' || s.seat_number AS seat,
                   s.seat_type, su.name AS scanned_by
              FROM tickets t
              JOIN booking_items bi USING (booking_item_id)
              JOIN bookings b USING (booking_id)
              JOIN users cu ON cu.user_id = b.user_id
              JOIN event_seats es ON es.event_seat_id = bi.event_seat_id
              JOIN seats s ON s.seat_id = es.seat_id
              LEFT JOIN users su ON su.user_id = t.validated_by
             WHERE b.event_id = $1 AND t.status = 'USED' AND t.used_at IS NOT NULL
             ORDER BY t.used_at DESC
             LIMIT {RECENT_LIMIT}""",
        event_id,
    )


@router.get("/events/{event_id}/seats")
async def seat_check_ins(event_id: int, user: AuthUser = Depends(_staff)):
    """Every seat of the event with its door state: IN (checked in), EXPECTED (sold, not here yet) or EMPTY (not sold)."""
    await _assert_gate_access(event_id, user)
    info = await db.fetchrow(
        "SELECT e.category, v.seat_curve::float AS seat_curve FROM events e JOIN venues v USING (venue_id) WHERE e.event_id = $1",
        event_id,
    )
    seats = await db.fetch(
        """SELECT es.event_seat_id, s.section, s.row_label, s.seat_number, s.seat_type, s.gap_after, es.price,
                  CASE sold.status WHEN 'USED' THEN 'IN' WHEN 'VALID' THEN 'EXPECTED' ELSE 'EMPTY' END AS state,
                  sold.used_at
             FROM event_seats es
             JOIN seats s USING (seat_id)
             LEFT JOIN (SELECT bi.event_seat_id, t.status, t.used_at
                          FROM tickets t
                          JOIN booking_items bi USING (booking_item_id)
                          JOIN bookings b USING (booking_id)
                         WHERE b.event_id = $1 AND b.status = 'CONFIRMED' AND t.status IN ('VALID','USED')) sold
                    ON sold.event_seat_id = es.event_seat_id
            WHERE es.event_id = $1
            ORDER BY s.section, s.row_label, s.seat_number""",
        event_id,
    )
    return {"category": info["category"], "seat_curve": info["seat_curve"], "seats": seats}
