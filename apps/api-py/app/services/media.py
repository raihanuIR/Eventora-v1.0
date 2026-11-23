"""Sponsor-logo hosting on Cloudinary (free plan). Signed server-side upload; the API secret never reaches the client."""
import base64
import hashlib
import re
import time
from urllib.parse import urlparse

import httpx

from ..config import settings

MAX_LOGO_BYTES = 1_500_000
MAX_IMAGE_BYTES = 2_000_000  # event covers and venue photos
_FOLDER = "eventora/sponsors"
FOLDERS = {"logo": "eventora/sponsors", "cover": "eventora/covers", "venue": "eventora/venues"}


class MediaError(Exception):
    pass


def configured() -> bool:
    return bool(_parse(settings.cloudinary_url))


def _parse(url: str):
    # cloudinary://<api_key>:<api_secret>@<cloud_name>
    m = re.fullmatch(r"cloudinary://([^:@/\s]+):([^:@/\s]+)@([A-Za-z0-9_-]+)", (url or "").strip())
    return m.groups() if m else None


def sniff_image(data: bytes) -> str | None:
    """Real file type from magic bytes (the client-supplied type is not trusted). SVG is rejected on purpose."""
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return None


def decode_data_url(value: str, max_bytes: int = MAX_LOGO_BYTES) -> bytes:
    raw = value.split(",", 1)[1] if value.startswith("data:") and "," in value else value
    try:
        data = base64.b64decode(raw, validate=True)
    except Exception as exc:  # noqa: BLE001
        raise MediaError("The image could not be read") from exc
    if not data:
        raise MediaError("The image is empty")
    if len(data) > max_bytes:
        raise MediaError(f"Image is too large (max {max_bytes / 1_000_000:g} MB)")
    if not sniff_image(data):
        raise MediaError("Image must be a PNG, JPG or WebP file")
    return data


async def upload_logo(data: bytes) -> str:
    return await upload_image(data, _FOLDER)


async def upload_image(data: bytes, folder: str) -> str:
    creds = _parse(settings.cloudinary_url)
    if not creds:
        raise MediaError("Image upload is not configured. Paste an image link instead.")
    api_key, api_secret, cloud = creds
    ts = str(int(time.time()))
    to_sign = f"folder={folder}&timestamp={ts}{api_secret}"
    signature = hashlib.sha1(to_sign.encode()).hexdigest()  # Cloudinary's documented signing scheme
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            r = await client.post(
                f"https://api.cloudinary.com/v1_1/{cloud}/image/upload",
                data={"api_key": api_key, "timestamp": ts, "folder": folder, "signature": signature},
                files={"file": ("logo", data)},
            )
    except httpx.HTTPError as exc:
        raise MediaError("Could not reach the image host, try again") from exc
    if r.status_code != 200:
        raise MediaError("The image host rejected the upload")
    url = r.json().get("secure_url", "")
    if not url.startswith("https://"):
        raise MediaError("The image host returned no link")
    return url


def clean_http_url(value: str | None) -> str | None:
    """Only http(s) links are stored, so a sponsor link can never be a javascript: URL."""
    v = (value or "").strip()
    if not v:
        return None
    p = urlparse(v)
    if p.scheme not in ("http", "https") or not p.netloc or len(v) > 500:
        raise MediaError("Links must start with http:// or https://")
    return v
