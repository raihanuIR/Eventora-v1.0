import asyncio

from . import db
from .services.booking import release_booking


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
