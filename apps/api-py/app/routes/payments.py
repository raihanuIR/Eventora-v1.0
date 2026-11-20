import json
import time
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from .. import db
from ..auth import AuthUser, require_auth
from ..config import settings
from ..services.booking import confirm_booking, release_booking
from ..services.payment_provider import create_checkout, verify_stripe_signature

router = APIRouter(prefix="/api/payments", tags=["payments"])


async def _own_pending_booking(booking_id: int, user_id: int):
    return await db.fetchrow(
        """SELECT b.*, e.title FROM bookings b JOIN events e USING (event_id)
            WHERE b.booking_id=$1 AND b.user_id=$2 AND b.status='PENDING' AND b.expires_at > now() AND e.status='PUBLISHED'""",
        booking_id, user_id,
    )


# FR9: start a hosted checkout for the customer's own pending booking.
@router.post("/{booking_id}/checkout")
async def checkout(booking_id: int, user: AuthUser = Depends(require_auth("CUSTOMER"))):
    b = await _own_pending_booking(booking_id, user.user_id)
    if not b:
        raise HTTPException(404, "Booking not found or hold expired")
    expires_ms = int(b["expires_at"].timestamp() * 1000)
    return await create_checkout(b["booking_id"], float(b["total_amount"]), b["title"], expires_ms)


class SandboxBody(BaseModel):
    success: bool


# Dev only: simulate the gateway result without real money. 404 unless PAYMENT_PROVIDER=sandbox.
@router.post("/{booking_id}/sandbox-pay")
async def sandbox_pay(booking_id: int, body: SandboxBody, user: AuthUser = Depends(require_auth("CUSTOMER"))):
    if settings.payment_provider != "sandbox":
        raise HTTPException(404, "Not found")
    b = await _own_pending_booking(booking_id, user.user_id)
    if not b:
        raise HTTPException(404, "Booking not found or hold expired")
    if body.success:
        await confirm_booking(booking_id, f"SBX-{int(time.time() * 1000)}", "SANDBOX")
    else:
        await release_booking(booking_id, "CANCELLED")
    return {"ok": True}


# FR10: the booking is confirmed only from a signed gateway webhook.
# The signature is computed over the raw bytes, so read the body untouched.
@router.post("/webhook/stripe")
async def stripe_webhook(request: Request):
    raw = await request.body()
    if not verify_stripe_signature(raw, request.headers.get("stripe-signature")):
        return JSONResponse(status_code=400, content={"error": "Bad signature"})
    event = json.loads(raw)
    obj = event.get("data", {}).get("object", {})
    try:
        if event.get("type") == "checkout.session.completed" and obj.get("payment_status") == "paid":
            await confirm_booking(int(obj["client_reference_id"]), str(obj.get("payment_intent") or obj["id"]), "STRIPE")
        elif event.get("type") == "checkout.session.expired":
            await release_booking(int(obj["client_reference_id"]), "EXPIRED")
    except Exception as e:  # noqa: BLE001
        print("webhook handling failed:", e)
        return JSONResponse(status_code=500, content={"error": "failed"})
    return {"received": True}
