"""Seat-lock logic against an in-memory Redis (no server needed). NFR2: zero double-booking."""
import asyncio

import fakeredis
import pytest

from app.services import seat_lock


@pytest.fixture(autouse=True)
def fake_redis(monkeypatch):
    monkeypatch.setattr(seat_lock, "redis", fakeredis.FakeAsyncRedis(decode_responses=True))


def test_only_one_of_many_concurrent_users_gets_the_seat():
    async def run():
        results = await asyncio.gather(*(seat_lock.lock_seats(1, [42], user_id=u) for u in range(200)))
        return [ok for ok, _ in results]

    wins = asyncio.run(run())
    assert wins.count(True) == 1
    assert wins.count(False) == 199


def test_partial_failure_releases_everything_it_acquired():
    async def run():
        assert (await seat_lock.lock_seats(1, [2], user_id=1))[0]          # user 1 holds seat 2
        ok, taken = await seat_lock.lock_seats(1, [1, 2, 3], user_id=2)     # user 2 wants 1,2,3
        assert not ok and taken == [2]
        # seats 1 and 3 must be free again, so user 3 can take them
        assert (await seat_lock.lock_seats(1, [1, 3], user_id=3))[0]

    asyncio.run(run())


def test_only_the_owner_can_release_a_lock():
    async def run():
        await seat_lock.lock_seats(1, [5], user_id=1)
        await seat_lock.release_seats(1, [5], user_id=2)                    # not the owner: no effect
        assert not (await seat_lock.lock_seats(1, [5], user_id=3))[0]
        await seat_lock.release_seats(1, [5], user_id=1)                    # owner releases
        assert (await seat_lock.lock_seats(1, [5], user_id=3))[0]

    asyncio.run(run())


def test_lock_expires():
    async def run():
        assert (await seat_lock.lock_seats(1, [9], user_id=1, ttl=1))[0]
        await asyncio.sleep(1.2)
        assert (await seat_lock.lock_seats(1, [9], user_id=2))[0]           # hold timed out (FR8)

    asyncio.run(run())
