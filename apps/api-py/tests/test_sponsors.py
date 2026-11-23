"""Sponsors + logo hosting. No database: db calls are faked, Cloudinary is replaced by a stub HTTP client."""
import base64
import hashlib

import httpx
import pytest
from fastapi.testclient import TestClient

from app.auth import sign_token
from app.config import settings
from app.main import app
from app.routes import organizer
from app.services import media

client = TestClient(app)
ADMIN = {"Authorization": f"Bearer {sign_token(99, 'ADMIN')}"}
CUSTOMER = {"Authorization": f"Bearer {sign_token(5, 'CUSTOMER')}"}

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 40
CLOUD = "cloudinary://12345:s3cret@demo-cloud"


def _b64(data: bytes) -> str:
    return "data:image/png;base64," + base64.b64encode(data).decode()


# ---- media helpers -----------------------------------------------------------
def test_sniff_image_accepts_png_jpg_webp_and_rejects_svg_and_html():
    assert media.sniff_image(PNG) == "png"
    assert media.sniff_image(b"\xff\xd8\xff\xe0" + b"0" * 20) == "jpg"
    assert media.sniff_image(b"RIFF\x00\x00\x00\x00WEBPVP8 ") == "webp"
    assert media.sniff_image(b"<svg xmlns='http://www.w3.org/2000/svg'><script>1</script></svg>") is None
    assert media.sniff_image(b"<html>") is None


def test_decode_rejects_garbage_empty_huge_and_non_images():
    with pytest.raises(media.MediaError):
        media.decode_data_url("data:image/png;base64,@@@not base64@@@")
    with pytest.raises(media.MediaError):
        media.decode_data_url("data:image/png;base64,")
    with pytest.raises(media.MediaError, match="PNG, JPG or WebP"):
        media.decode_data_url(_b64(b"<svg></svg>"))
    with pytest.raises(media.MediaError, match="too large"):
        media.decode_data_url(_b64(PNG + b"\x00" * media.MAX_LOGO_BYTES))
    assert media.decode_data_url(_b64(PNG + b"\x00" * 1_600_000), max_bytes=media.MAX_IMAGE_BYTES)  # covers may be larger
    assert media.decode_data_url(_b64(PNG)) == PNG
    assert media.decode_data_url(base64.b64encode(PNG).decode()) == PNG  # bare base64 also accepted


def test_clean_http_url():
    assert media.clean_http_url("  ") is None and media.clean_http_url(None) is None
    assert media.clean_http_url("https://acme.com/x") == "https://acme.com/x"
    for bad in ("javascript:alert(1)", "data:text/html,hi", "ftp://x.com", "acme.com", "http://"):
        with pytest.raises(media.MediaError):
            media.clean_http_url(bad)


def test_configured_flag_parses_the_cloudinary_url(monkeypatch):
    monkeypatch.setattr(settings, "cloudinary_url", "")
    assert not media.configured()
    monkeypatch.setattr(settings, "cloudinary_url", "cloudinary://only-a-key")
    assert not media.configured()
    monkeypatch.setattr(settings, "cloudinary_url", CLOUD)
    assert media.configured()


def _stub_http(monkeypatch, status=200, payload=None, seen=None):
    class Client:
        def __init__(self, *a, **k):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *a):
            return False

        async def post(self, url, data=None, files=None):
            if seen is not None:
                seen.update(url=url, data=data, files=files)
            return httpx.Response(status, json=payload if payload is not None else {})

    monkeypatch.setattr(media.httpx, "AsyncClient", Client)


def test_upload_signs_the_request_and_returns_the_https_url(monkeypatch):
    monkeypatch.setattr(settings, "cloudinary_url", CLOUD)
    seen: dict = {}
    _stub_http(monkeypatch, payload={"secure_url": "https://res.cloudinary.com/demo-cloud/x.png"}, seen=seen)
    import asyncio

    url = asyncio.run(media.upload_logo(PNG))
    assert url == "https://res.cloudinary.com/demo-cloud/x.png"
    assert seen["url"] == "https://api.cloudinary.com/v1_1/demo-cloud/image/upload"
    d = seen["data"]
    expected = hashlib.sha1(f"folder=eventora/sponsors&timestamp={d['timestamp']}s3cret".encode()).hexdigest()
    assert d["signature"] == expected and d["api_key"] == "12345"
    assert "s3cret" not in str(d)  # the secret is only used to sign, never sent


def test_upload_failures_become_media_errors(monkeypatch):
    import asyncio

    monkeypatch.setattr(settings, "cloudinary_url", "")
    with pytest.raises(media.MediaError, match="not configured"):
        asyncio.run(media.upload_logo(PNG))
    monkeypatch.setattr(settings, "cloudinary_url", CLOUD)
    _stub_http(monkeypatch, status=401, payload={"error": {"message": "bad key"}})
    with pytest.raises(media.MediaError, match="rejected"):
        asyncio.run(media.upload_logo(PNG))
    _stub_http(monkeypatch, payload={"secure_url": "http://insecure/x.png"})
    with pytest.raises(media.MediaError, match="no link"):
        asyncio.run(media.upload_logo(PNG))


# ---- routes ------------------------------------------------------------------
class FakeDb:
    def __init__(self, organizer_id=99):
        self.organizer_id = organizer_id
        self.sponsors: list[dict] = []
        self.next_id = 1

    async def fetchrow(self, sql, *args):
        if sql.startswith("SELECT * FROM events"):
            return {"event_id": args[0], "organizer_id": self.organizer_id, "status": "PUBLISHED"} if args[0] == 1 else None
        if sql.lstrip().startswith("INSERT INTO event_sponsors"):
            row = dict(sponsor_id=self.next_id, name=args[1], tier=args[2], logo_url=args[3], link_url=args[4], sort_order=args[5])
            self.next_id += 1
            self.sponsors.append(row)
            return row
        if sql.startswith("UPDATE event_sponsors"):
            row = next((s for s in self.sponsors if s["sponsor_id"] == args[0]), None)
            if row:
                cols = [c.split("=")[0].strip() for c in sql.split("SET ")[1].split(" WHERE")[0].split(",")]
                row.update(dict(zip(cols, args[2:])))
            return row
        raise AssertionError(sql)

    async def fetchval(self, sql, *args):
        if sql.startswith("SELECT COUNT(*) FROM event_sponsors"):
            return len(self.sponsors)
        if sql.startswith("DELETE FROM event_sponsors"):
            hit = next((s for s in self.sponsors if s["sponsor_id"] == args[0]), None)
            if hit:
                self.sponsors.remove(hit)
                return hit["sponsor_id"]
            return None
        raise AssertionError(sql)

    async def fetch(self, sql, *args):
        return list(self.sponsors)


@pytest.fixture
def fake(monkeypatch):
    f = FakeDb()
    monkeypatch.setattr(organizer.db, "fetchrow", f.fetchrow)
    monkeypatch.setattr(organizer.db, "fetchval", f.fetchval)
    monkeypatch.setattr(organizer.db, "fetch", f.fetch)
    return f


def test_sponsor_routes_need_an_organizer_or_admin(fake):
    assert client.get("/api/organizer/events/1/sponsors").status_code == 401
    assert client.get("/api/organizer/events/1/sponsors", headers=CUSTOMER).status_code == 403
    assert client.post("/api/organizer/sponsor-logo", json={"data": "x" * 30}, headers=CUSTOMER).status_code == 403


def test_organizer_cannot_touch_someone_elses_event(fake, monkeypatch):
    fake.organizer_id = 7  # the admin (99) bypasses ownership, so use an organizer token instead
    other = {"Authorization": f"Bearer {sign_token(8, 'ORGANIZER')}"}
    from app import auth

    async def role_for(uid):
        return "ORGANIZER"

    monkeypatch.setattr(auth, "current_role", role_for)
    r = client.post("/api/organizer/events/1/sponsors", json={"name": "Acme"}, headers=other)
    assert r.status_code == 403
    assert fake.sponsors == []


def test_add_edit_delete_sponsor_flow(fake):
    r = client.post("/api/organizer/events/1/sponsors",
                    json={"name": "  Acme  ", "tier": "GOLD", "logo_url": "https://x.com/l.png", "link_url": "https://acme.com"},
                    headers=ADMIN)
    assert r.status_code == 201 and r.json()["name"] == "Acme" and r.json()["tier"] == "GOLD"
    sid = r.json()["sponsor_id"]

    r = client.patch(f"/api/organizer/events/1/sponsors/{sid}", json={"tier": "SILVER", "link_url": ""}, headers=ADMIN)
    assert r.status_code == 200 and r.json()["tier"] == "SILVER" and r.json()["link_url"] is None

    assert client.patch("/api/organizer/events/1/sponsors/999", json={"name": "Z"}, headers=ADMIN).status_code == 404
    assert client.patch(f"/api/organizer/events/1/sponsors/{sid}", json={}, headers=ADMIN).status_code == 400
    assert client.patch(f"/api/organizer/events/1/sponsors/{sid}", json={"name": None}, headers=ADMIN).status_code == 400

    assert client.delete(f"/api/organizer/events/1/sponsors/{sid}", headers=ADMIN).status_code == 200
    assert client.delete(f"/api/organizer/events/1/sponsors/{sid}", headers=ADMIN).status_code == 404
    assert client.get("/api/organizer/events/2/sponsors", headers=ADMIN).status_code == 404  # unknown event


def test_sponsor_validation(fake):
    bad = [
        {"name": ""},
        {"name": "A", "tier": "PLATINUM"},
        {"name": "A", "link_url": "javascript:alert(1)"},
        {"name": "A", "logo_url": "data:text/html,<script>1</script>"},
        {"name": "A" * 81},
    ]
    for body in bad:
        r = client.post("/api/organizer/events/1/sponsors", json=body, headers=ADMIN)
        assert r.status_code in (400, 422), body
    assert fake.sponsors == []


def test_sponsor_cap(fake):
    fake.sponsors = [{"sponsor_id": i} for i in range(organizer.MAX_SPONSORS)]
    r = client.post("/api/organizer/events/1/sponsors", json={"name": "One more"}, headers=ADMIN)
    assert r.status_code == 409


def test_logo_upload_route(fake, monkeypatch):
    monkeypatch.setattr(settings, "cloudinary_url", "")
    r = client.post("/api/organizer/sponsor-logo", json={"data": _b64(PNG)}, headers=ADMIN)
    assert r.status_code == 400 and "not configured" in r.json()["error"]

    monkeypatch.setattr(settings, "cloudinary_url", CLOUD)
    _stub_http(monkeypatch, payload={"secure_url": "https://res.cloudinary.com/demo-cloud/logo.png"})
    r = client.post("/api/organizer/sponsor-logo", json={"data": _b64(PNG)}, headers=ADMIN)
    assert r.status_code == 200 and r.json() == {"url": "https://res.cloudinary.com/demo-cloud/logo.png"}

    r = client.post("/api/organizer/sponsor-logo", json={"data": _b64(b"<svg></svg>" + b"x" * 20)}, headers=ADMIN)
    assert r.status_code == 400
