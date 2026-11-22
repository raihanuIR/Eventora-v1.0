import asyncio

from . import db
from .config import settings
from .services.booking import release_booking
from .services.mailer import followup_text, qr_attachments, reminder_text, send_mail


async def expire_holds_loop() -> None:
    """Sweep expired PENDING bookings every 15 s (FR8)."""
    while True:
        try:
            rows = await db.fetch(
                "SELECT booking_id FROM bookings WHERE status='PENDING' AND expires_at < now()"
            )
            for r in rows:
                await release_booking(r["booking_id"], "EXPIRED")
        except asyncio.CancelledError:
            raise
        except Exception as e:  # noqa: BLE001
            print("expiry job failed:", e)
        await asyncio.sleep(15)


# ---- Reminders (day before) and follow-ups (after) -------------------------------------------
_START = "((e.event_date + e.start_time) AT TIME ZONE 'Asia/Dhaka')"  # event times are Dhaka local time

# kind -> (events due now, column that marks the whole event as done)
_DUE = {
    "reminder": (
        f"""SELECT e.event_id, e.title, e.event_date, e.start_time, v.name AS venue, v.address, v.city
              FROM events e JOIN venues v USING (venue_id)
             WHERE e.status = 'PUBLISHED' AND e.reminder_sent_at IS NULL
               AND {_START} > now() AND {_START} <= now() + interval '24 hours'
             ORDER BY e.event_date, e.start_time""",
        "reminder_sent_at",
    ),
    "followup": (
        f"""SELECT e.event_id, e.title, e.event_date, e.start_time, v.name AS venue, v.address, v.city
              FROM events e JOIN venues v USING (venue_id)
             WHERE e.status IN ('PUBLISHED', 'COMPLETED') AND e.followup_sent_at IS NULL
               AND {_START} + interval '6 hours' <= now() AND {_START} + interval '3 days' > now()
             ORDER BY e.event_date, e.start_time""",
        "followup_sent_at",
    ),
}

# One row per ticket holder who has not been emailed yet.
# Reminder: holders of VALID tickets. Follow-up: holders whose ticket was scanned (USED);
# if nothing at all was scanned for the event, every VALID holder.
_RECIPIENTS = """
SELECT u.user_id, u.name, u.email,
       json_agg(json_build_object('section', s.section, 'row', s.row_label, 'seat', s.seat_number, 'qr', t.qr_code)
                ORDER BY s.section, s.row_label, s.seat_number) AS tickets
  FROM tickets t
  JOIN booking_items bi ON bi.booking_item_id = t.booking_item_id
  JOIN bookings b ON b.booking_id = bi.booking_id AND b.status = 'CONFIRMED'
  JOIN users u ON u.user_id = b.user_id
  JOIN event_seats es ON es.event_seat_id = bi.event_seat_id
  JOIN seats s ON s.seat_id = es.seat_id
 WHERE b.event_id = $1
   AND (
         ($2 = 'reminder' AND t.status = 'VALID')
      OR ($2 = 'followup' AND (
            t.status = 'USED'
         OR (t.status = 'VALID' AND NOT EXISTS (
               SELECT 1 FROM tickets t2
                 JOIN booking_items bi2 ON bi2.booking_item_id = t2.booking_item_id
                 JOIN bookings b2 ON b2.booking_id = bi2.booking_id
                WHERE b2.event_id = $1 AND t2.status = 'USED'))))
       )
   AND NOT EXISTS (SELECT 1 FROM event_notifications n WHERE n.event_id = $1 AND n.user_id = u.user_id AND n.kind = $2)
 GROUP BY u.user_id, u.name, u.email
 ORDER BY u.user_id"""


async def _send_one(kind: str, ev: dict, r: dict) -> None:
    tickets = r["tickets"]
    if kind == "reminder":
        seats = [f"Section {t['section']}, Row {t['row']}, Seat {t['seat']}" for t in tickets]
        attachments = await qr_attachments(tickets)
        subject, body = reminder_text(
            r["name"], ev["title"], ev["event_date"], ev["start_time"], ev["venue"], ev["address"], ev["city"],
            seats, settings.public_web_url, bool(attachments),
        )
        await send_mail(r["email"], subject, body, attachments)
    else:
        subject, body = followup_text(r["name"], ev["title"], ev["event_date"], settings.public_web_url)
        await send_mail(r["email"], subject, body)


async def _process_event(kind: str, ev: dict, budget: int) -> tuple[int, bool]:
    """Email the holders of one event. Returns (emails sent, whole event finished)."""
    sent = 0
    for r in await db.fetch(_RECIPIENTS, ev["event_id"], kind):
        if sent >= budget:
            return sent, False  # daily cap reached: continue on the next run
        claimed = await db.fetchval(
            """INSERT INTO event_notifications (event_id, user_id, kind) VALUES ($1, $2, $3)
               ON CONFLICT DO NOTHING RETURNING 1""",
            ev["event_id"], r["user_id"], kind,
        )
        if not claimed:
            continue  # another run already handled this person
        try:
            await _send_one(kind, ev, r)
            sent += 1
        except Exception as e:  # noqa: BLE001
            await db.execute(
                "DELETE FROM event_notifications WHERE event_id=$1 AND user_id=$2 AND kind=$3",
                ev["event_id"], r["user_id"], kind,
            )
            print(f"{kind} email to user {r['user_id']} failed, will retry:", e)
            return sent, False
        await asyncio.sleep(0.3)  # be gentle with the mail server
    return sent, True


async def run_reminders_once() -> int:
    """One pass: day-before reminders, then post-event thank-yous. Returns emails sent."""
    if not settings.smtp_host:
        return 0  # no mail server configured: do nothing (don't mark events as emailed)
    used = await db.fetchval("SELECT count(*) FROM event_notifications WHERE sent_at > now() - interval '24 hours'")
    budget = settings.reminder_daily_limit - int(used or 0)
    total = 0
    for kind, (due_sql, done_col) in _DUE.items():
        for ev in await db.fetch(due_sql):
            if budget <= 0:
                return total
            sent, finished = await _process_event(kind, ev, budget)
            total += sent
            budget -= sent
            if finished:
                await db.execute(f"UPDATE events SET {done_col} = now() WHERE event_id = $1", ev["event_id"])
    return total


async def reminders_loop() -> None:
    await asyncio.sleep(30)  # let the API finish starting
    while True:
        try:
            n = await run_reminders_once()
            if n:
                print(f"reminders: sent {n} email(s)")
        except asyncio.CancelledError:
            raise
        except Exception as e:  # noqa: BLE001
            print("reminder job failed:", e)
        await asyncio.sleep(settings.reminder_interval_s)
