"""Rate limits and forgot/reset password. No database or Redis server: db calls are faked, Redis is in-memory."""
import bcrypt
import pytest
from fastapi.testclient import TestClient

from app import ratelimit
from app.main import app
from app.routes import ai as ai_routes
from app.routes import auth as auth_routes

client = TestClient(app)


def _body(r):
    return r.json()["error"]


# ---- limiter ------------------------------------------------------------------
def test_limiter_blocks_after_the_limit_and_sends_retry_after():
    import asyncio

    async def go():
        for _ in range(3):
            await ratelimit.hit("t", "x", 3, 60)
        with pytest.raises(Exception) as e:
            await ratelimit.hit("t", "x", 3, 60)
        return e.value

    exc = asyncio.run(go())
    assert exc.status_code == 429 and int(exc.headers["Retry-After"]) > 0


def test_limiter_fails_open_if_redis_is_down(monkeypatch):
    import asyncio

    class Broken:
        async def incr(self, *_a):
            raise ConnectionError("redis down")

    monkeypatch.setattr(ratelimit, "redis", Broken())
    asyncio.run(ratelimit.hit("t", "x", 1, 60))  # does not raise


def test_client_ip_uses_the_first_forwarded_address():
    class Req:
        headers = {"x-forwarded-for": "203.0.113.9, 172.18.0.5"}
        client = None

    assert ratelimit.client_ip(Req()) == "203.0.113.9"


# ---- login brute force ----------------------------------------------------------
def _fake_login_db(monkeypatch, password="correct-horse"):
    hashed = bcrypt.hashpw(password.encode(), bcrypt.gensalt(4)).decode()
    row = {"user_id": 1, "name": "Ana", "email": "ana@x.com", "role": "CUSTOMER", "password_hash": hashed,
           "email_verified": True, "phone": None}

    async def fetchrow(sql, *a):
        return row if "FROM users" in sql else None

    monkeypatch.setattr(auth_routes.db, "fetchrow", fetchrow)


def test_login_locks_after_repeated_failures_but_other_accounts_still_work(monkeypatch):
    _fake_login_db(monkeypatch)
    for _ in range(8):
        assert client.post("/api/auth/login", json={"email": "ana@x.com", "password": "nope"}).status_code == 401
    r = client.post("/api/auth/login", json={"email": "ana@x.com", "password": "correct-horse"})
    assert r.status_code == 429 and "try again" in _body(r) and "retry-after" in r.headers
    # a different address is not affected by that account's counter
    r2 = client.post("/api/auth/login", json={"email": "bob@x.com", "password": "x"}, headers={"x-forwarded-for": "198.51.100.7"})
    assert r2.status_code == 401


def test_successful_login_clears_the_failure_counter(monkeypatch):
    _fake_login_db(monkeypatch)
    for _ in range(5):
        client.post("/api/auth/login", json={"email": "ana@x.com", "password": "nope"})
    assert client.post("/api/auth/login", json={"email": "ana@x.com", "password": "correct-horse"}).status_code == 200
    for _ in range(7):
        assert client.post("/api/auth/login", json={"email": "ana@x.com", "password": "nope"}).status_code == 401


def test_register_is_limited_per_address(monkeypatch):
    async def fetchrow(*_a):
        return {"user_id": 1, "name": "A", "email": "a@x.com", "phone": None, "role": "CUSTOMER", "email_verified": False}

    async def noop(*_a, **_k):
        return None

    monkeypatch.setattr(auth_routes.db, "fetchrow", fetchrow)
    monkeypatch.setattr(auth_routes, "_send_verification", noop)
    codes = [client.post("/api/auth/register", json={"name": "A", "email": f"a{i}@example.com", "password": "longenough1"}).status_code for i in range(12)]
    assert codes[:10] == [201] * 10 and codes[10:] == [429, 429]


def test_ai_chat_is_limited_per_caller(monkeypatch):
    async def fake_fetch(*_a, **_k):
        raise RuntimeError("stop after the limiter")

    monkeypatch.setattr(ai_routes.db, "fetch", fake_fetch)
    lenient = TestClient(app, raise_server_exceptions=False)  # the stubbed db makes calls that pass the limiter return 500
    codes = [lenient.post("/api/ai/chat", json={"message": "hi"}).status_code for _ in range(22)]
    assert 429 not in codes[:20] and codes[20:] == [429, 429]


# ---- forgot / reset password ----------------------------------------------------
def test_forgot_password_answers_the_same_for_known_and_unknown_emails(monkeypatch):
    sent = []
    executed = []

    async def fetchrow(sql, email):
        return {"user_id": 1, "name": "Ana", "email": "ana@x.com"} if email == "ana@x.com" else None

    async def execute(sql, *a):
        executed.append(sql)

    monkeypatch.setattr(auth_routes.db, "fetchrow", fetchrow)
    monkeypatch.setattr(auth_routes.db, "execute", execute)
    monkeypatch.setattr(auth_routes, "notify", lambda to, subject, body: sent.append((to, subject, body)))
    monkeypatch.setattr(auth_routes.settings, "public_web_url", "https://example.org/")

    known = client.post("/api/auth/forgot-password", json={"email": " Ana@X.com "})
    unknown = client.post("/api/auth/forgot-password", json={"email": "nobody@x.com"})
    blank = client.post("/api/auth/forgot-password", json={"email": ""})
    assert known.status_code == unknown.status_code == blank.status_code == 200
    assert known.json() == unknown.json() == blank.json() == {"ok": True}
    assert len(sent) == 1 and sent[0][0] == "ana@x.com"
    assert "https://example.org/reset-password?token=" in sent[0][2] and "1 hour" in sent[0][2]
    assert any("INSERT INTO password_reset_tokens" in s for s in executed)


def test_forgot_password_is_limited_per_account(monkeypatch):
    async def fetchrow(*_a):
        return None

    monkeypatch.setattr(auth_routes.db, "fetchrow", fetchrow)
    codes = [client.post("/api/auth/forgot-password", json={"email": "ana@x.com"}).status_code for _ in range(5)]
    assert codes == [200, 200, 200, 429, 429]


class FakeResetDb:
    def __init__(self, valid=True):
        self.valid, self.claimed, self.updates = valid, False, []

    async def fetchrow(self, sql, *a):
        return {"user_id": 7} if self.valid and not self.claimed else None

    async def fetchval(self, sql, *a):
        if self.claimed or not self.valid:
            return None
        self.claimed = True
        return 7

    async def execute(self, sql, *a):
        self.updates.append((sql, a))


def test_reset_password_sets_the_new_password_and_signs_out_old_sessions(monkeypatch):
    fake = FakeResetDb()
    monkeypatch.setattr(auth_routes, "db", fake)
    r = client.post("/api/auth/reset-password", json={"token": "t" * 30, "password": "brand-new-pass"})
    assert r.status_code == 200
    sql, args = next(u for u in fake.updates if "password_hash" in u[0])
    assert "password_changed_at=now()" in sql and "email_verified=TRUE" in sql
    assert bcrypt.checkpw(b"brand-new-pass", args[1].encode())
    # the same link cannot be used twice
    r2 = client.post("/api/auth/reset-password", json={"token": "t" * 30, "password": "another-pass1"})
    assert r2.status_code == 400 and "invalid or has expired" in _body(r2)


def test_reset_password_rejects_bad_links_and_short_passwords(monkeypatch):
    monkeypatch.setattr(auth_routes, "db", FakeResetDb(valid=False))
    assert client.post("/api/auth/reset-password", json={"token": "x" * 30, "password": "brand-new-pass"}).status_code == 400
    assert client.post("/api/auth/reset-password", json={"token": "x" * 30, "password": "short"}).status_code == 400  # validation
    assert client.post("/api/auth/reset-password", json={"token": "x", "password": "brand-new-pass"}).status_code == 400


def test_a_token_issued_before_a_password_reset_is_refused(monkeypatch):
    from app import auth
    from app.auth import sign_token

    async def revoked(user_id, issued_at):
        return {"revoked": True, "suspended": False}

    monkeypatch.setattr(auth, "session_state", revoked)
    r = client.get("/api/auth/me", headers={"Authorization": f"Bearer {sign_token(5, 'CUSTOMER')}"})
    assert r.status_code == 401 and "password was changed" in _body(r)
