import asyncio
import secrets

from .. import db
from ..config import settings
from ..constants import SEAT_HOLD_SECONDS
from ..sockets import emit_seat_update
from .mailer import send_booking_confirmation
from .seat_lock import lock_seats, release_seats

_background: set[asyncio.Task] = set()


def _fire_and_forget(coro) -> None:
    task = asyncio.create_task(coro)
    _background.add(task)
    task.add_done_callback(_background.discard)


class SeatUnavailableError(Exception):
    def __init__(self, taken: list[int]):
        super().__init__("One or more seats are no longer available")
        self.taken = taken


async def create_hold(user_id: int, event_id: int, event_seat_ids: list[int]) -> dict:
    """Hold seats and create a PENDING booking (workflow steps 3-4)."""
    ok, taken = await lock_seats(event_id, event_seat_ids, user_id)
    if not ok:
        raise SeatUnavailableError(taken)

    try:
        async with db.get_pool().acquire() as conn:
            async with conn.transaction():
                # The DB check is the second safety net behind the Redis lock.
                rows = await conn.fetch(
                    """UPDATE event_seats SET status='HELD'
                        WHERE event_id=$1 AND event_seat_id = ANY($2::int[]) AND status='AVAILABLE'
                        RETURNING event_seat_id, price""",
                    event_id,
                    event_seat_ids,
                )
                if len(rows) != len(event_seat_ids):
                    raise SeatUnavailableError(event_seat_ids)
                total = sum(r["price"] for r in rows)
                booking = await conn.fetchrow(
                    """INSERT INTO bookings (user_id, event_id, total_amount, expires_at)
                       VALUES ($1,$2,$3, now() + make_interval(secs => $4)) RETURNING *""",
                    user_id,
                    event_id,
                    total,
                    float(SEAT_HOLD_SECONDS),
                )
                for r in rows:
                    await conn.execute(
                        "INSERT INTO booking_items (booking_id, event_seat_id, price) VALUES ($1,$2,$3)",
                        booking["booking_id"],
                        r["event_seat_id"],
                        r["price"],
                    )
    except Exception:
        await release_seats(event_id, event_seat_ids, user_id)
        raise

    await emit_seat_update(event_id, event_seat_ids, "HELD")
    return dict(booking)


async def confirm_booking(booking_id: int, transaction_ref: str, method: str = "GATEWAY") -> dict:
    """Payment succeeded: confirm booking, mark BOOKED, issue tickets (step 6)."""
    async with db.get_pool().acquire() as conn:
        async with conn.transaction():
            booking = await conn.fetchrow(
                "UPDATE bookings SET status='CONFIRMED' WHERE booking_id=$1 AND status='PENDING' RETURNING *",
                booking_id,
            )
            if not booking:
                raise RuntimeError("Booking is not pending (expired or already confirmed)")
            fee_rate = (
                settings.box_office_commission_rate
                if method.startswith("BOX_OFFICE_")
                else settings.online_commission_rate
            )
            platform_fee = round(float(booking["total_amount"]) * fee_rate, 2)
            await conn.execute(
                """INSERT INTO payments (booking_id, transaction_ref, amount, platform_fee, method, status, paid_at)
                   VALUES ($1,$2,$3,$4,$5,'SUCCESS', now())""",
                booking_id,
                transaction_ref,
                booking["total_amount"],
                platform_fee,
                method,
            )
            items = await conn.fetch(
                "SELECT booking_item_id, event_seat_id, attendee_name FROM booking_items WHERE booking_id=$1", booking_id
            )
            seat_ids = [i["event_seat_id"] for i in items]
            await conn.execute(
                "UPDATE event_seats SET status='BOOKED' WHERE event_seat_id = ANY($1::int[])", seat_ids
            )
            for it in items:
                await conn.execute(
                    "INSERT INTO tickets (booking_item_id, qr_code, attendee_name) VALUES ($1,$2,$3)",
                    it["booking_item_id"],
                    secrets.token_urlsafe(24),
                    it["attendee_name"],
                )

    await release_seats(booking["event_id"], seat_ids, booking["user_id"])
    await emit_seat_update(booking["event_id"], seat_ids, "BOOKED")
    _fire_and_forget(send_booking_confirmation(booking_id))  # FR16
    return dict(booking)


async def release_booking(booking_id: int, status: str) -> None:
    """Payment failed / hold expired / cancelled: free the seats (step 7)."""
    assert status in ("EXPIRED", "CANCELLED")
    async with db.get_pool().acquire() as conn:
        async with conn.transaction():
            booking = await conn.fetchrow(
                "UPDATE bookings SET status=$2 WHERE booking_id=$1 AND status='PENDING' RETURNING *",
                booking_id,
                status,
            )
            if not booking:
                return
            rows = await conn.fetch(
                """UPDATE event_seats SET status='AVAILABLE'
                    WHERE event_seat_id IN (SELECT event_seat_id FROM booking_items WHERE booking_id=$1)
                    RETURNING event_seat_id""",
                booking_id,
            )
    ids = [r["event_seat_id"] for r in rows]
    await release_seats(booking["event_id"], ids, booking["user_id"])
    await emit_seat_update(booking["event_id"], ids, "AVAILABLE")


async def cancel_confirmed_booking(booking_id: int) -> dict | None:
    """Support cancels a PAID booking: void its tickets, free the seats and record the refund.
    Returns {"booking_id", "event_id", "refund"} (refund is None if nothing was paid),
    or None when the booking is not CONFIRMED."""
    async with db.get_pool().acquire() as conn:
        async with conn.transaction():
            booking = await conn.fetchrow(
                "UPDATE bookings SET status='CANCELLED' WHERE booking_id=$1 AND status='CONFIRMED' RETURNING *",
                booking_id,
            )
            if not booking:
                return None
            await conn.execute(
                """UPDATE tickets SET status='CANCELLED' WHERE status='VALID' AND booking_item_id IN
                     (SELECT booking_item_id FROM booking_items WHERE booking_id=$1)""",
                booking_id,
            )
            seats = await conn.fetch(
                """UPDATE event_seats SET status='AVAILABLE'
                    WHERE event_seat_id IN (SELECT event_seat_id FROM booking_items WHERE booking_id=$1)
                    RETURNING event_seat_id""",
                booking_id,
            )
            paid = await conn.fetchrow(
                """UPDATE payments SET status='REFUNDED', refunded_at=now()
                    WHERE booking_id=$1 AND status='SUCCESS' RETURNING amount""",
                booking_id,
            )
    await emit_seat_update(booking["event_id"], [r["event_seat_id"] for r in seats], "AVAILABLE")
    return {
        "booking_id": booking_id,
        "event_id": booking["event_id"],
        "refund": float(paid["amount"]) if paid else None,
    }
