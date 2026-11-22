"""Where to download the Windows installer and the Android APK (public GitHub releases).

The website asks this endpoint instead of calling GitHub from every visitor's browser: GitHub allows only 60 anonymous
requests per hour per address, which a shared campus network would burn through. Here the answer is cached, and if GitHub
is unreachable the last good answer is served.
"""
import re
import time

import httpx
from fastapi import APIRouter

router = APIRouter(prefix="/api/downloads", tags=["downloads"])

RELEASES_REPO = "raihanuIR/Eventora-Releases"
TTL_S = 600
_cache: dict = {"at": 0.0, "data": None}


ANDROID_TAG = "android-latest"  # the one release the Android APK is uploaded to (older APKs elsewhere are ignored)


def _version(rel: dict, asset_name: str, from_tag: bool) -> str:
    if from_tag:
        return str(rel.get("tag_name", "")).lstrip("v")
    m = re.search(r"\d+\.\d+\.\d+", f"{rel.get('name') or ''} {asset_name}")
    return m.group(0) if m else ""


def _pick(releases: list[dict], test, only_tag: str | None = None) -> dict | None:
    for rel in releases:
        if rel.get("draft"):
            continue
        if only_tag is not None and rel.get("tag_name") != only_tag:
            continue
        for a in rel.get("assets") or []:
            if test(str(a.get("name", ""))):
                url = a.get("browser_download_url", "")
                if not url.startswith("https://github.com/"):  # only ever hand out GitHub-hosted files
                    continue
                return {
                    "name": a["name"],
                    "size": a.get("size", 0),
                    "url": url,
                    "published": (rel.get("published_at") or rel.get("created_at") or "")[:10],
                    "version": _version(rel, str(a["name"]), only_tag is None),
                }
    return None


def summarize(releases: list[dict]) -> dict:
    return {
        "windows": _pick(releases, lambda n: bool(re.search(r"setup.*\.exe$", n, re.I))),
        "android": _pick(releases, lambda n: n.lower().endswith(".apk"), only_tag=ANDROID_TAG),
        "releases_page": f"https://github.com/{RELEASES_REPO}/releases",
    }


async def _fetch_releases() -> list[dict]:
    async with httpx.AsyncClient(timeout=8) as client:
        r = await client.get(
            f"https://api.github.com/repos/{RELEASES_REPO}/releases",
            params={"per_page": 20},
            headers={"Accept": "application/vnd.github+json", "User-Agent": "eventora-downloads"},
        )
    r.raise_for_status()
    return r.json()


@router.get("")
async def downloads():
    now = time.monotonic()
    if _cache["data"] is not None and now - _cache["at"] < TTL_S:
        return _cache["data"]
    try:
        data = summarize(await _fetch_releases())
    except Exception as exc:  # noqa: BLE001 - GitHub down or rate limited: keep serving the last good answer
        print("downloads: GitHub lookup failed:", exc)
        if _cache["data"] is not None:
            _cache["at"] = now - TTL_S + 60  # try again in a minute, meanwhile serve the old one
            return _cache["data"]
        return {"windows": None, "android": None, "releases_page": f"https://github.com/{RELEASES_REPO}/releases", "unavailable": True}
    _cache.update(at=now, data=data)
    return data
