import socketio

from .constants import (SOCKET_ENGAGE_UPDATE, SOCKET_GATE_UPDATE, SOCKET_JOIN_EVENT, SOCKET_LEAVE_EVENT,
                        SOCKET_SEAT_UPDATE)

# NFR4: real-time seat map. Same event names as the Node API, so the client is unchanged.
from .config import settings

sio = socketio.AsyncServer(async_mode="asgi", cors_allowed_origins=settings.cors_origins if settings.cors_origins != ["*"] else "*")


@sio.on(SOCKET_JOIN_EVENT)
async def _join(sid, event_id):
    await sio.enter_room(sid, f"event:{event_id}")


@sio.on(SOCKET_LEAVE_EVENT)
async def _leave(sid, event_id):
    await sio.leave_room(sid, f"event:{event_id}")


async def emit_seat_update(event_id: int, event_seat_ids: list[int], status: str) -> None:
    await sio.emit(
        SOCKET_SEAT_UPDATE,
        {"event_id": event_id, "event_seat_ids": event_seat_ids, "status": status},
        room=f"event:{event_id}",
    )


async def emit_engage_update(event_id: int) -> None:
    """Tells the event room that polls or questions changed. Deliberately payload-free: clients re-fetch through the
    authenticated API, so only ticket holders ever receive the content."""
    try:
        await sio.emit(SOCKET_ENGAGE_UPDATE, {"event_id": event_id}, room=f"event:{event_id}")
    except Exception:  # noqa: BLE001  # a socket hiccup must never fail the write that already succeeded
        pass


async def emit_gate_update(event_id: int) -> None:
    """Tells gate screens that someone was checked in. Payload-free like the engage update: who sits where is only
    served by the staff API."""
    try:
        await sio.emit(SOCKET_GATE_UPDATE, {"event_id": event_id}, room=f"event:{event_id}")
    except Exception:  # noqa: BLE001  # a socket hiccup must never fail a check-in that already succeeded
        pass
