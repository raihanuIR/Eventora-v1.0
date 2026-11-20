"""Tests that need no database or Redis. Run: python -m pytest"""
import hashlib
import hmac
import time

from fastapi.testclient import TestClient

from app.config import settings
from app.main import app
from app.routes.organizer import row_label
from app.services.payment_provider import verify_stripe_signature

client = TestClient(app)  # no `with`: skips lifespan, so no DB connection is attempted


def test_health():
    assert client.get("/api/health").json() == {"ok": True}


def test_requires_auth_returns_error_shape_the_client_expects():
    r = client.get("/api/bookings/mine")
    assert r.status_code == 401
    assert r.json() == {"error": "Not authenticated"}


def test_bad_token_is_rejected():
    r = client.get("/api/bookings/mine", headers={"Authorization": "Bearer nope"})
    assert r.status_code == 401


def test_role_is_enforced():
    from app.auth import sign_token

    token = sign_token(1, "CUSTOMER")
    r = client.get("/api/admin/users", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 403


def test_validation_error_uses_field_errors():
    r = client.post("/api/auth/register", json={"name": "A", "email": "not-an-email", "password": "short"})
    assert r.status_code == 400
    fe = r.json()["error"]["fieldErrors"]
    assert "email" in fe and "password" in fe


def test_seat_selection_limits():
    from app.auth import sign_token

    token = sign_token(1, "CUSTOMER")
    r = client.post(
        "/api/bookings",
        json={"event_id": 1, "event_seat_ids": list(range(9))},  # 9 > MAX_SEATS_PER_BOOKING
        headers={"Authorization": f"Bearer {token}"},
    )
    assert r.status_code == 400


def test_stripe_signature(monkeypatch):
    monkeypatch.setattr(settings, "stripe_webhook_secret", "whsec_test")
    body = b'{"type":"checkout.session.completed"}'
    t = str(int(time.time()))
    sig = hmac.new(b"whsec_test", f"{t}.".encode() + body, hashlib.sha256).hexdigest()
    assert verify_stripe_signature(body, f"t={t},v1={sig}")
    assert not verify_stripe_signature(body + b"x", f"t={t},v1={sig}")  # tampered body
    assert not verify_stripe_signature(body, f"t={int(t) - 1000},v1={sig}")  # replay / bad time
    assert not verify_stripe_signature(body, None)


def test_webhook_rejects_unsigned_requests():
    r = client.post("/api/payments/webhook/stripe", content=b"{}")
    assert r.status_code == 400


def test_row_labels():
    assert [row_label(i) for i in (0, 1, 25, 26, 27)] == ["A", "B", "Z", "A1", "B1"]
