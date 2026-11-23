import fakeredis
import pytest

from app import auth, ratelimit


@pytest.fixture(autouse=True)
def fake_roles(monkeypatch):
    """Roles normally come from the database; in these DB-free tests every token holder is a CUSTOMER
    unless the test says otherwise (user id 99 = ADMIN)."""
    async def role_for(user_id: int):
        return "ADMIN" if user_id == 99 else "CUSTOMER"

    async def fine(user_id: int, issued_at: int):
        return {"revoked": False, "suspended": False}

    monkeypatch.setattr(auth, "current_role", role_for)
    monkeypatch.setattr(auth, "session_state", fine)


@pytest.fixture(autouse=True)
def fake_rate_limit_redis(monkeypatch):
    """The rate limiter talks to an in-memory Redis, fresh for every test."""
    monkeypatch.setattr(ratelimit, "redis", fakeredis.FakeAsyncRedis(decode_responses=True))
