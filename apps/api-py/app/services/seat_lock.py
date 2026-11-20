from ..constants import SEAT_HOLD_SECONDS, seat_lock_key
from ..redis_client import redis

_RELEASE_LUA = """
if redis.call('get', KEYS[1]) == ARGV[1] then
  return redis.call('del', KEYS[1])
end
return 0
"""


async def lock_seats(
    event_id: int, event_seat_ids: list[int], user_id: int, ttl: int = SEAT_HOLD_SECONDS
) -> tuple[bool, list[int]]:
    """Lock every seat with SET NX EX. If any is taken, release what we got.

    Returns (ok, taken_ids). (FR6, FR7, NFR2)
    """
    acquired: list[int] = []
    taken: list[int] = []
    for seat_id in event_seat_ids:
        ok = await redis.set(seat_lock_key(event_id, seat_id), str(user_id), ex=ttl, nx=True)
        (acquired if ok else taken).append(seat_id)
    if taken:
        await release_seats(event_id, acquired, user_id)
        return False, taken
    return True, []


async def release_seats(event_id: int, event_seat_ids: list[int], user_id: int) -> None:
    """Release only locks owned by this user."""
    for seat_id in event_seat_ids:
        await redis.eval(_RELEASE_LUA, 1, seat_lock_key(event_id, seat_id), str(user_id))
