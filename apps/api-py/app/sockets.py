import socketio

from .constants import SOCKET_JOIN_EVENT, SOCKET_LEAVE_EVENT, SOCKET_SEAT_UPDATE

# NFR4: real-time seat map. Same event names as the Node API, so the client is unchanged.
sio = socketio.AsyncServer(async_mode="asgi", cors_allowed_origins="*")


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
