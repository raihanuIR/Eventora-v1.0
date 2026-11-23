"""Cancellation emails, QR attachments and email verification. No database: db calls are faked."""
import asyncio

from fastapi.testclient import TestClient

from app import db
from app.config import settings
from app.main import app
from app.routes import auth as auth_routes
from app.services import mailer

client = TestClient(app)  # no `with`: skips lifespan, so no DB connection is attempted


def run(coro):
    return asyncio.run(coro)


# ---- QR in the confirmation email -----------------------------------------
def test_qr_png_is_a_png():
    assert mailer.qr_png("ticket-abc").startswith(b"\x89PNG\r\n\x1a\n")


def test_booking_confirmation_attaches_one_qr_per_ticket(monkeypatch):
    rows = [
        {"name": "Ana", "email": "ana@example.com", "title": "Show", "event_date": "2026-12-05",
         "start_time": "19:00:00", "total_amount": 800, "section": "A", "row_label": "B", "seat_number": n,
         "qr_code": f"qr-{n}"}
        for n in (1, 2)
    ]

    async def fake_fetch(*_a, **_k):
        return rows

    sent = {}

    async def fake_send(to, subject, body, attachments=None):
        sent.update(to=to, subject=subject, body=body, attachments=attachments)

    monkeypatch.setattr(db, "fetch", fake_fetch)
    monkeypatch.setattr(mailer, "send_mail", fake_send)
    run(mailer.send_booking_confirmation(5))

    assert sent["to"] == "ana@example.com"
    assert len(sent["attachments"]) == 2
    assert all(a[1].startswith(b"\x89PNG") and a[2] == "png" for a in sent["attachments"])
    assert "attached" in sent["body"]


def test_booking_confirmation_still_sends_if_qr_fails(monkeypatch):
    rows = [{"name": "Ana", "email": "a@x.com", "title": "Show", "event_date": "d", "start_time": "19:00:00",
             "total_amount": 1, "section": "A", "row_label": "B", "seat_number": 1, "qr_code": "qr"}]

    async def fake_fetch(*_a, **_k):
        return rows

    sent = {}

    async def fake_send(to, subject, body, attachments=None):
        sent["attachments"] = attachments

    def boom(_value):
        raise RuntimeError("no qr lib")

    monkeypatch.setattr(db, "fetch", fake_fetch)
    monkeypatch.setattr(mailer, "send_mail", fake_send)
    monkeypatch.setattr(mailer, "qr_png", boom)
    run(mailer.send_booking_confirmation(5))
    assert sent["attachments"] == []  # email still went out, just without images


# ---- cancellation emails ---------------------------------------------------
def test_cancellation_text_mentions_refund_amount():
    subject, body = mailer.cancellation_text("Ana", "Show", "2026-12-05", 7, 500.0, "the organizer cancelled this event")
    assert subject == "Cancelled: Show"
    assert "500.00" in body and "refund" in body.lower() and "#7" in body


def test_cancellation_text_when_nothing_was_paid():
    _, body = mailer.cancellation_text("Ana", "Show", "2026-12-05", 7, None, "reason")
    assert "nothing to refund" in body


def test_build_cancellation_mails(monkeypatch):
    async def fake_fetch(*_a, **_k):
        return [{"booking_id": 7, "name": "Ana", "email": "ana@x.com", "title": "Show", "event_date": "2026-12-05"}]

    monkeypatch.setattr(db, "fetch", fake_fetch)
    out = run(mailer.build_cancellation_mails([7], {7: 250.0}, "r"))
    assert out[0][0] == "ana@x.com" and "250.00" in out[0][2]
    assert run(mailer.build_cancellation_mails([], {}, "r")) == []


# ---- email verification ----------------------------------------------------
def _user(role="CUSTOMER", verified=False, email="boss@example.com", password_hash=""):
    return {"user_id": 1, "name": "Boss", "email": email, "phone": None, "role": role,
            "email_verified": verified, "password_hash": password_hash}


def test_registering_with_the_admin_email_does_not_make_you_admin(monkeypatch):
    monkeypatch.setattr(settings, "admin_email", "boss@example.com")
    captured = {}

    async def fake_fetchrow(sql, *args):
        captured["sql"] = sql
        return _user()

    async def fake_execute(*_a, **_k):
        return None

    mails = []
    monkeypatch.setattr(db, "fetchrow", fake_fetchrow)
    monkeypatch.setattr(db, "execute", fake_execute)
    monkeypatch.setattr(auth_routes, "notify", lambda to, subject, body: mails.append((to, subject, body)))

    r = client.post("/api/auth/register", json={"name": "Boss", "email": "boss@example.com", "password": "password123"})
    assert r.status_code == 201
    assert "'CUSTOMER'" in captured["sql"] and "ADMIN" not in captured["sql"]
    assert r.json()["user"]["role"] == "CUSTOMER"
    assert len(mails) == 1 and "/api/auth/verify-email?token=" in mails[0][2]


def test_verify_link_with_bad_token_is_rejected(monkeypatch):
    async def fake_fetchrow(*_a, **_k):
        return None

    monkeypatch.setattr(db, "fetchrow", fake_fetchrow)
    r = client.get("/api/auth/verify-email?token=nope")
    assert r.status_code == 400 and "expired" in r.text.lower()


def test_verifying_the_admin_email_promotes_it(monkeypatch):
    monkeypatch.setattr(settings, "admin_email", "boss@example.com")
    calls = []

    async def fake_fetchrow(sql, *args):
        if "email_verification_tokens" in sql:
            return {"user_id": 1}
        return {"user_id": 1, "email": "Boss@Example.com"}

    async def fake_execute(sql, *args):
        calls.append(sql)

    monkeypatch.setattr(db, "fetchrow", fake_fetchrow)
    monkeypatch.setattr(db, "execute", fake_execute)
    r = client.get("/api/auth/verify-email?token=good")
    assert r.status_code == 200 and "verified" in r.text.lower()
    assert any("role='ADMIN'" in c for c in calls)


def test_verifying_another_email_does_not_promote(monkeypatch):
    monkeypatch.setattr(settings, "admin_email", "boss@example.com")
    calls = []

    async def fake_fetchrow(sql, *args):
        if "email_verification_tokens" in sql:
            return {"user_id": 2}
        return {"user_id": 2, "email": "someone@example.com"}

    async def fake_execute(sql, *args):
        calls.append(sql)

    monkeypatch.setattr(db, "fetchrow", fake_fetchrow)
    monkeypatch.setattr(db, "execute", fake_execute)
    assert client.get("/api/auth/verify-email?token=good").status_code == 200
    assert calls == []


def test_unverified_admin_email_is_not_promoted_on_login(monkeypatch):
    monkeypatch.setattr(settings, "admin_email", "boss@example.com")
    pw = auth_routes._hash("password123")
    queries = []

    async def fake_fetchrow(sql, *args):
        queries.append(sql)
        return _user(verified=False, password_hash=pw)

    monkeypatch.setattr(db, "fetchrow", fake_fetchrow)
    r = client.post("/api/auth/login", json={"email": "boss@example.com", "password": "password123"})
    assert r.status_code == 200 and r.json()["user"]["role"] == "CUSTOMER"
    assert not any("UPDATE users SET role='ADMIN'" in q for q in queries)


def test_verified_admin_email_is_promoted_on_login(monkeypatch):
    monkeypatch.setattr(settings, "admin_email", "boss@example.com")
    pw = auth_routes._hash("password123")

    async def fake_fetchrow(sql, *args):
        if "UPDATE users SET role='ADMIN'" in sql:
            return _user(role="ADMIN", verified=True, password_hash=pw)
        return _user(verified=True, password_hash=pw)

    monkeypatch.setattr(db, "fetchrow", fake_fetchrow)
    r = client.post("/api/auth/login", json={"email": "boss@example.com", "password": "password123"})
    assert r.json()["user"]["role"] == "ADMIN"


def test_no_hardcoded_default_admin_email():
    import inspect

    from app import config

    assert "eastwest1822" not in inspect.getsource(config)


# ---- where the event is, in the confirmation email ---------------------------------------------------
def test_venue_block_with_a_pin_has_address_note_and_a_plain_directions_link():
    text = mailer.venue_block({"venue_name": "BUBT Auditorium", "venue_address": "Rupnagar", "venue_city": "Dhaka",
                               "venue_lat": 23.8119187, "venue_lng": 90.3571516, "venue_notes": " Use Gate 2 "})
    assert "Where: BUBT Auditorium, Rupnagar, Dhaka" in text and "Getting there: Use Gate 2" in text
    assert "Directions: https://www.google.com/maps/dir/?api=1&destination=23.811919,90.357152" in text


def test_venue_block_without_a_pin_falls_back_to_the_address_and_without_anything_is_empty():
    text = mailer.venue_block({"venue_name": "Hall", "venue_address": "1 Road, B", "venue_city": "Dhaka"})
    assert "destination=Hall%2C%201%20Road%2C%20B%2C%20Dhaka" in text and "Getting there" not in text
    assert mailer.venue_block({}) == ""


def test_the_confirmation_email_includes_the_venue_block(monkeypatch):
    rows = [{"name": "Ana", "email": "ana@example.com", "title": "Show", "event_date": "2026-12-05", "start_time": "19:00:00",
             "total_amount": 800, "section": "A", "row_label": "B", "seat_number": 1, "qr_code": "q",
             "venue_name": "Hall", "venue_address": "1 Road", "venue_city": "Dhaka", "venue_lat": 23.8, "venue_lng": 90.4, "venue_notes": "Gate 2"}]

    async def fake_fetch(*_a, **_k):
        return rows

    sent = {}

    async def fake_send(to, subject, body, attachments=None):
        sent["body"] = body

    monkeypatch.setattr(db, "fetch", fake_fetch)
    monkeypatch.setattr(mailer, "send_mail", fake_send)
    run(mailer.send_booking_confirmation(5))
    assert "Where: Hall, 1 Road, Dhaka" in sent["body"] and "Getting there: Gate 2" in sent["body"] and "google.com/maps/dir" in sent["body"]

