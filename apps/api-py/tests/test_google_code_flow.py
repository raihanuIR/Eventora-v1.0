"""Google sign-in for the phone and Windows apps: authorization-code flow. No network: Google is stubbed."""
import time
import urllib.parse

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.routes import auth as auth_routes

client = TestClient(app, follow_redirects=False)


@pytest.fixture
def secret(monkeypatch):
    monkeypatch.setattr(auth_routes.settings, "google_client_secret", "s3cret-value")
    monkeypatch.setattr(auth_routes.settings, "public_web_url", "https://example.org")
    monkeypatch.setattr(auth_routes.settings, "google_client_id", "client-123.apps.googleusercontent.com")


def _start(port=None):
    url = "/api/auth/google/mobile-start" + (f"?desktop_port={port}" if port else "")
    r = client.get(url)
    assert r.status_code in (302, 307)
    loc = urllib.parse.urlparse(r.headers["location"])
    return r, urllib.parse.parse_qs(loc.query), r.cookies.get("eventora_oauth")


def test_start_asks_google_for_a_code_not_a_token(secret):
    r, q, nonce = _start()
    assert r.headers["location"].startswith("https://accounts.google.com/o/oauth2/v2/auth?")
    assert q["response_type"] == ["code"]  # the old flow used "token", which put the token in the address
    assert q["redirect_uri"] == ["https://example.org/api/auth/google/callback"]
    assert q["client_id"] == ["client-123.apps.googleusercontent.com"]
    assert nonce and "client_secret" not in r.headers["location"] and "s3cret" not in r.headers["location"]
    cookie = r.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie and "secure" in cookie


def test_redirect_uri_ignores_a_forged_host_header(secret):
    r = client.get("/api/auth/google/mobile-start", headers={"host": "evil.example", "x-forwarded-host": "evil.example"})
    assert "evil.example" not in r.headers["location"]


def test_without_a_secret_the_old_flow_still_works_so_nothing_breaks_before_setup(monkeypatch):
    monkeypatch.setattr(auth_routes.settings, "google_client_secret", "")
    r = client.get("/api/auth/google/mobile-start?desktop_port=13747")
    assert "response_type=token" in r.headers["location"] and "desktop%3A13747" in r.headers["location"]
    assert client.get("/api/auth/google/mobile-callback").status_code == 200  # legacy page still served
    assert client.get("/api/auth/google/callback?code=x&state=y").status_code == 404


def test_old_token_relay_page_is_switched_off_once_the_code_flow_is_on(secret):
    assert client.get("/api/auth/google/mobile-callback").status_code == 404


def _callback(monkeypatch, *, port=None, token="ya29.fake-token", error="", tamper=False, wrong_cookie=False, fail_exchange=False):
    _, q, nonce = _start(port)
    state = q["state"][0] + ("x" if tamper else "")

    async def fake_exchange(code):
        if fail_exchange:
            raise ValueError("bad code")
        assert code == "the-code"
        return token

    monkeypatch.setattr(auth_routes, "_exchange_code", fake_exchange)
    c = TestClient(app, follow_redirects=False)
    c.cookies.set("eventora_oauth", "different" if wrong_cookie else nonce, path="/api/auth/google")
    params = {"state": state}
    params["error" if error else "code"] = error or "the-code"
    return c.get("/api/auth/google/callback", params=params)


def test_phone_flow_hands_the_token_to_the_app_via_its_link(secret, monkeypatch):
    r = _callback(monkeypatch)
    assert r.status_code == 200 and "eventora://google-auth?access_token=ya29.fake-token" in r.text
    assert "no-store" in r.headers["cache-control"]
    assert "location.hash" not in r.text and "URLSearchParams" not in r.text  # no script reads tokens from the address


def test_desktop_flow_hands_the_token_to_the_local_listener(secret, monkeypatch):
    r = _callback(monkeypatch, port=13747)
    assert "http://127.0.0.1:13747/__google_cb?access_token=ya29.fake-token" in r.text


def test_cancel_and_failed_exchange_return_the_app_to_a_clear_error(secret, monkeypatch):
    r = _callback(monkeypatch, port=13747, error="access_denied")
    assert "__google_cb?error=access_denied" in r.text and "cancelled" in r.text.lower()
    r = _callback(monkeypatch, fail_exchange=True)
    assert "eventora://google-auth?error=exchange_failed" in r.text and "ya29" not in r.text


def test_a_tampered_or_foreign_state_is_rejected(secret, monkeypatch):
    for kwargs in ({"tamper": True}, {"wrong_cookie": True}):
        r = _callback(monkeypatch, **kwargs)
        assert "expired" in r.text.lower() and "access_token" not in r.text


def test_no_cookie_means_the_sign_in_did_not_start_in_this_browser(secret, monkeypatch):
    _, q, _ = _start()
    r = TestClient(app, follow_redirects=False).get("/api/auth/google/callback", params={"state": q["state"][0], "code": "the-code"})
    assert "expired" in r.text.lower()


def test_state_expires_and_cannot_be_forged_without_the_server_key(secret, monkeypatch):
    assert auth_routes._read_state(auth_routes._sign_state("n", 0))["n"] == "n"
    real = time.time
    monkeypatch.setattr(auth_routes.time, "time", lambda: real() + auth_routes._STATE_TTL_S + 5)
    assert auth_routes._read_state(auth_routes._sign_state("n", 0)) is not None  # signed "now" in the shifted clock
    monkeypatch.setattr(auth_routes.time, "time", real)
    old = auth_routes._sign_state("n", 0)
    monkeypatch.setattr(auth_routes.time, "time", lambda: real() + auth_routes._STATE_TTL_S + 5)
    assert auth_routes._read_state(old) is None  # too old
    assert auth_routes._read_state("garbage") is None and auth_routes._read_state("a.b") is None


def test_a_desktop_port_out_of_range_is_ignored(secret):
    _, q, _ = _start(80)
    state = auth_routes._read_state(q["state"][0])
    assert state["p"] == 0  # falls back to the phone hand-off rather than an arbitrary port


def test_token_in_the_page_is_escaped(secret, monkeypatch):
    r = _callback(monkeypatch, token='a"><script>alert(1)</script>')
    assert "<script>alert(1)</script>" not in r.text
