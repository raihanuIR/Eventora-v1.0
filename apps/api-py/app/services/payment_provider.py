import hashlib
import hmac
import time

import httpx

from ..config import settings


async def create_checkout(booking_id: int, amount: float, title: str, expires_at_ms: int) -> dict:
    """Create a hosted checkout for a booking. Card details never touch our server."""
    if settings.payment_provider == "sandbox":
        return {"mode": "sandbox"}

    # Stripe Checkout Session via REST.
    data = {
        "mode": "payment",
        "client_reference_id": str(booking_id),
        "line_items[0][quantity]": "1",
        "line_items[0][price_data][currency]": settings.currency,
        "line_items[0][price_data][unit_amount]": str(round(amount * 100)),
        "line_items[0][price_data][product_data][name]": title,
        "success_url": f"{settings.public_web_url}/tickets",
        "cancel_url": settings.public_web_url,
        # Stripe requires >= 30 min; our own booking expiry still frees the seats earlier.
        "expires_at": str(max(expires_at_ms // 1000, int(time.time()) + 1800)),
    }
    async with httpx.AsyncClient(timeout=20) as client:
        res = await client.post(
            "https://api.stripe.com/v1/checkout/sessions",
            data=data,
            headers={"Authorization": f"Bearer {settings.stripe_secret_key}"},
        )
    body = res.json()
    if res.status_code >= 400:
        raise RuntimeError(body.get("error", {}).get("message", "Payment provider error"))
    return {"mode": "redirect", "checkout_url": body["url"]}


def verify_stripe_signature(raw_body: bytes, header: str | None) -> bool:
    """Verify a Stripe webhook signature (t=...,v1=... over "t.payload")."""
    if not header or not settings.stripe_webhook_secret:
        return False
    try:
        parts = dict(p.split("=", 1) for p in header.split(","))
        t, sig = parts["t"], parts["v1"]
    except (ValueError, KeyError):
        return False
    if abs(time.time() - int(t)) > 300:  # replay window
        return False
    expected = hmac.new(
        settings.stripe_webhook_secret.encode(), f"{t}.".encode() + raw_body, hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(expected, sig)
