"""Small Redis-backed rate limiter (fixed window) for login, sign-up, password reset and the public AI chat.

If Redis is unreachable the limiter fails open: an outage there must not lock everybody out of the site.
"""
from fastapi import HTTPException, Request

from .redis_client import redis


def client_ip(request: Request) -> str:
    """The caller's address. Behind Caddy + nginx the first X-Forwarded-For entry is the real client (Caddy
    overwrites any value the client sends). The API port is not published publicly, so this header cannot be spoofed
    by going around the proxy."""
    forwarded = request.headers.get("x-forwarded-for", "")
    first = forwarded.split(",")[0].strip()
    if first:
        return first
    return request.client.host if request.client else "unknown"


async def hit(name: str, ident: str, limit: int, window_s: int) -> None:
    """Count one attempt; raise 429 once more than `limit` happen inside the window."""
    key = f"rl:{name}:{ident}"
    try:
        n = await redis.incr(key)
        if n == 1 or await redis.ttl(key) < 0:  # (re)arm the expiry if it was ever lost
            await redis.expire(key, window_s)
        if n > limit:
            wait = max(1, await redis.ttl(key))
            minutes = (wait + 59) // 60
            raise HTTPException(
                429,
                f"Too many attempts. Please try again in {minutes} minute{'s' if minutes != 1 else ''}.",
                headers={"Retry-After": str(wait)},
            )
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001 - Redis down: allow the request
        print("rate limiter unavailable:", exc)


async def reset(name: str, ident: str) -> None:
    try:
        await redis.delete(f"rl:{name}:{ident}")
    except Exception:  # noqa: BLE001
        pass
