"""Download links: picks the newest installer and APK from the releases list, caches, and survives GitHub failures."""
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.routes import downloads as dl

client = TestClient(app)

REL = "https://github.com/raihanuIR/Eventora-Releases/releases/download"
RELEASES = [
    {"tag_name": "android-latest", "draft": False, "published_at": "2026-11-23T01:00:00Z",
     "assets": [{"name": "Eventora.apk", "size": 70_000_000, "browser_download_url": f"{REL}/android-latest/Eventora.apk"}]},
    {"tag_name": "v0.1.10", "draft": False, "published_at": "2026-11-22T19:00:00Z",
     "assets": [
         {"name": "Eventora-Setup-0.1.10.exe.blockmap", "size": 1, "browser_download_url": f"{REL}/v0.1.10/x.blockmap"},
         {"name": "Eventora-Setup-0.1.10.exe", "size": 90_000_000, "browser_download_url": f"{REL}/v0.1.10/Eventora-Setup-0.1.10.exe"},
         {"name": "latest.yml", "size": 1, "browser_download_url": f"{REL}/v0.1.10/latest.yml"}]},
    {"tag_name": "v0.1.2", "draft": False, "published_at": "2026-11-21T10:00:00Z",   # an OLD apk in a version release
     "assets": [{"name": "Eventora.apk", "size": 125_000_000, "browser_download_url": f"{REL}/v0.1.2/Eventora.apk"}]},
    {"tag_name": "v0.1.9", "draft": False, "published_at": "2026-11-22T15:00:00Z",
     "assets": [{"name": "Eventora-Setup-0.1.9.exe", "size": 1, "browser_download_url": f"{REL}/v0.1.9/Eventora-Setup-0.1.9.exe"}]},
]


@pytest.fixture(autouse=True)
def clean_cache():
    dl._cache.update(at=0.0, data=None)


def test_picks_newest_installer_and_apk_and_ignores_blockmap_and_yml():
    out = dl.summarize(RELEASES)
    assert out["windows"]["name"] == "Eventora-Setup-0.1.10.exe" and out["windows"]["version"] == "0.1.10"
    assert out["windows"]["published"] == "2026-11-22" and out["windows"]["size"] == 90_000_000
    assert out["android"]["name"] == "Eventora.apk" and out["android"]["url"].endswith("/android-latest/Eventora.apk")
    assert out["android"]["version"] == ""  # no version in the release name or file name


def test_android_only_comes_from_the_android_latest_release_never_an_older_apk():
    only_old = [r for r in RELEASES if r["tag_name"] != "android-latest"]
    assert dl.summarize(only_old)["android"] is None  # the v0.1.2 apk must not be offered


def test_android_version_is_read_from_the_release_name_when_present():
    rels = [{**RELEASES[0], "name": "Eventora Android 0.2.0"}]
    assert dl.summarize(rels)["android"]["version"] == "0.2.0"


def test_missing_or_draft_releases_give_none_and_foreign_hosts_are_never_returned():
    assert dl.summarize([])["windows"] is None and dl.summarize([])["android"] is None
    drafts = [{**RELEASES[0], "draft": True}]
    assert dl.summarize(drafts)["android"] is None
    evil = [{"tag_name": "v9", "draft": False, "assets": [{"name": "Eventora-Setup-9.exe", "size": 1, "browser_download_url": "https://evil.example/a.exe"}]}]
    assert dl.summarize(evil)["windows"] is None


def test_endpoint_caches_and_survives_github_failures(monkeypatch):
    calls = []

    async def ok():
        calls.append(1)
        return RELEASES

    monkeypatch.setattr(dl, "_fetch_releases", ok)
    first = client.get("/api/downloads").json()
    assert first["windows"]["version"] == "0.1.10" and first["releases_page"].endswith("/Eventora-Releases/releases")
    client.get("/api/downloads")
    assert len(calls) == 1  # second request came from the cache

    async def boom():
        raise RuntimeError("rate limited")

    monkeypatch.setattr(dl, "_fetch_releases", boom)
    dl._cache["at"] -= dl.TTL_S + 1  # cache expired
    stale = client.get("/api/downloads").json()
    assert stale["windows"]["version"] == "0.1.10"  # last good answer, not an error


def test_no_cache_and_github_down_reports_unavailable(monkeypatch):
    async def boom():
        raise RuntimeError("down")

    monkeypatch.setattr(dl, "_fetch_releases", boom)
    r = client.get("/api/downloads")
    assert r.status_code == 200 and r.json()["unavailable"] is True and r.json()["windows"] is None
