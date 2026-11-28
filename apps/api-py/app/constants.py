"""Must match packages/shared/src/index.ts (the TypeScript client uses the same values)."""

SEAT_HOLD_SECONDS = 600  # FR6 / FR8
MAX_SEATS_PER_BOOKING = 8

SOCKET_JOIN_EVENT = "event:join"
SOCKET_LEAVE_EVENT = "event:leave"
SOCKET_SEAT_UPDATE = "seat:update"
SOCKET_ENGAGE_UPDATE = "engage:update"  # polls / Q&A changed: clients re-fetch (carries no data)
SOCKET_GATE_UPDATE = "gate:update"  # someone was checked in: gate screens re-fetch (carries no data)


def seat_lock_key(event_id: int, event_seat_id: int) -> str:
    return f"lock:event:{event_id}:seat:{event_seat_id}"
