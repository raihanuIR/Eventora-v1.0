from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from .. import db
from ..auth import AuthUser, require_auth
from ..config import settings
from ..services.booking import cancel_confirmed_booking, release_booking
from ..services.mailer import build_cancellation_mails
from .roles import notify

router = APIRouter(prefix="/api/admin", tags=["admin"])
_admin = require_auth("ADMIN")


# FR14: manage users, events and bookings.
@router.get("/users")
async def users(_: AuthUser = Depends(_admin)):
    return await db.fetch(
        "SELECT user_id,name,email,phone,role,created_at,last_active_at,suspended_at FROM users ORDER BY created_at DESC"
    )


class RoleBody(BaseModel):
    role: Literal["CUSTOMER", "ORGANIZER", "ADMIN", "STAFF"]
    confirm: bool = False  # the screen sets this only after the admin pressed Confirm in the dialog


@router.patch("/users/{user_id}/role")
async def set_role(user_id: int, body: RoleBody, me: AuthUser = Depends(_admin)):
    if user_id == me.user_id:
        raise HTTPException(400, "You cannot change your own role")
    if not body.confirm:
        raise HTTPException(400, "Confirm the role change to continue")
    async with db.get_pool().acquire() as conn:
        async with conn.transaction():
            u = await conn.fetchrow(
                "UPDATE users SET role=$2 WHERE user_id=$1 RETURNING user_id,name,email,role", user_id, body.role
            )
            if not u:
                raise HTTPException(404, "Not found")
            if body.role == "STAFF":
                # set by an admin: may scan tickets for every event
                await conn.execute(
                    """INSERT INTO staff_assignments (staff_id, organizer_id)
                       SELECT $1, NULL WHERE NOT EXISTS (SELECT 1 FROM staff_assignments WHERE staff_id=$1 AND organizer_id IS NULL)""",
                    user_id,
                )
            else:
                await conn.execute("DELETE FROM staff_assignments WHERE staff_id=$1", user_id)
            if body.role != "CUSTOMER":
                await conn.execute(
                    """UPDATE role_requests
                          SET status=$2, decided_at=now(), decided_by=$3
                        WHERE user_id=$1 AND status='PENDING'""",
                    user_id,
                    "APPROVED" if body.role == "ORGANIZER" else "CANCELLED",
                    me.user_id,
                )
    return u


class ConfirmBody(BaseModel):
    confirm: bool = False


@router.post("/users/{user_id}/suspend")
async def suspend_user(user_id: int, body: ConfirmBody, me: AuthUser = Depends(_admin)):
    """Blocks sign-in and every API call from the account. Reversible; accounts are never deleted from here."""
    if user_id == me.user_id:
        raise HTTPException(400, "You cannot suspend your own account")
    if not body.confirm:
        raise HTTPException(400, "Confirm the suspension to continue")
    u = await db.fetchrow(
        "UPDATE users SET suspended_at = COALESCE(suspended_at, now()), suspended_by = $2 WHERE user_id=$1 RETURNING user_id,name,email,role,suspended_at",
        user_id, me.user_id,
    )
    if not u:
        raise HTTPException(404, "Not found")
    return u


@router.post("/users/{user_id}/unsuspend")
async def unsuspend_user(user_id: int, body: ConfirmBody, me: AuthUser = Depends(_admin)):
    if not body.confirm:
        raise HTTPException(400, "Confirm to restore the account")
    u = await db.fetchrow(
        "UPDATE users SET suspended_at = NULL, suspended_by = NULL WHERE user_id=$1 RETURNING user_id,name,email,role,suspended_at", user_id
    )
    if not u:
        raise HTTPException(404, "Not found")
    return u


@router.get("/activity")
async def activity(_: AuthUser = Depends(_admin)):
    """The latest things that happened on the platform, newest first (built from existing tables, no log table)."""
    return await db.fetch(
        """SELECT at, kind, actor, subject, n FROM (
                 SELECT b.created_at AS at, 'BOOKING' AS kind, u.name AS actor, e.title AS subject,
                        (SELECT COUNT(*) FROM booking_items bi WHERE bi.booking_id = b.booking_id)::int AS n
                   FROM bookings b JOIN users u USING (user_id) JOIN events e USING (event_id) WHERE b.status = 'CONFIRMED'
                 UNION ALL
                 SELECT e.published_at, 'EVENT_PUBLISHED', o.name, e.title, NULL::int
                   FROM events e JOIN users o ON o.user_id = e.organizer_id WHERE e.published_at IS NOT NULL
                 UNION ALL
                 SELECT r.created_at, 'ROLE_REQUEST', u.name, NULL, NULL::int
                   FROM role_requests r JOIN users u USING (user_id) WHERE r.status = 'PENDING'
                 UNION ALL
                 SELECT u.created_at, 'SIGNUP', u.name, NULL, NULL::int FROM users u
             ) x ORDER BY at DESC LIMIT 10"""
    )


@router.get("/bookings")
async def bookings(_: AuthUser = Depends(_admin)):
    return await db.fetch(
        """SELECT b.booking_id, b.status, b.total_amount, b.created_at,
                  u.name AS customer_name, u.email, e.title,
                  (SELECT p.method FROM payments p WHERE p.booking_id=b.booking_id AND p.status IN ('SUCCESS','REFUNDED') ORDER BY p.paid_at DESC LIMIT 1) AS payment_method,
                  (SELECT p.status FROM payments p WHERE p.booking_id=b.booking_id ORDER BY p.payment_id DESC LIMIT 1) AS payment_status
             FROM bookings b JOIN users u USING (user_id) JOIN events e USING (event_id)
            ORDER BY b.created_at DESC LIMIT 200"""
    )


@router.post("/bookings/{booking_id}/cancel")
async def cancel_booking(booking_id: int, _: AuthUser = Depends(_admin)):
    if not await db.fetchrow("SELECT 1 FROM bookings WHERE booking_id=$1", booking_id):
        raise HTTPException(404, "Booking not found")
    result = await cancel_confirmed_booking(booking_id)  # paid booking: void tickets, free seats, record refund
    if result is None:
        await release_booking(booking_id, "CANCELLED")  # unpaid hold: just free the seats
        return {"ok": True, "refunded": None}
    refunds = {booking_id: result["refund"]} if result["refund"] else {}
    for to, subject, body in await build_cancellation_mails([booking_id], refunds, "cancelled by Eventora support"):
        notify(to, subject, body)
    return {"ok": True, "refunded": result["refund"]}


# Reports: sales summary per non-cancelled event, with Online vs Box Office Cash/Card breakdown.
def _days(days: int | None) -> int | None:
    if days is not None and days not in (7, 14, 30):
        raise HTTPException(400, "days must be 7, 14 or 30")
    return days


@router.get("/reports/sales")
async def sales(days: int | None = None, _: AuthUser = Depends(_admin)):
    """Per-event sales. With `days`, only bookings made in that many recent days count (otherwise everything)."""
    days = _days(days)
    return await db.fetch(
        """SELECT e.event_id, e.title, e.event_date, e.status,
                  CASE WHEN $1::int IS NULL THEN COUNT(es.event_seat_id) FILTER (WHERE es.status='BOOKED')::int
                       ELSE (SELECT COUNT(*) FROM booking_items bi JOIN bookings b USING (booking_id)
                              WHERE b.event_id=e.event_id AND b.status='CONFIRMED'
                                AND b.created_at >= now() - make_interval(days => $1))::int END AS seats_sold,
                  COUNT(es.event_seat_id)::int AS seats_total,
                  CASE WHEN $1::int IS NULL THEN COALESCE(SUM(es.price) FILTER (WHERE es.status='BOOKED'),0)::float
                       ELSE COALESCE((SELECT SUM(bi.price) FROM booking_items bi JOIN bookings b USING (booking_id)
                                       WHERE b.event_id=e.event_id AND b.status='CONFIRMED'
                                         AND b.created_at >= now() - make_interval(days => $1)),0)::float END AS revenue,
                  COALESCE((
                    SELECT SUM(p.amount)::float FROM payments p JOIN bookings b USING (booking_id)
                     WHERE b.event_id=e.event_id AND b.status='CONFIRMED' AND p.status='SUCCESS' AND p.method='BOX_OFFICE_CASH'
                       AND ($1::int IS NULL OR b.created_at >= now() - make_interval(days => $1))
                  ), 0) AS box_cash_revenue,
                  COALESCE((
                    SELECT SUM(p.amount)::float FROM payments p JOIN bookings b USING (booking_id)
                     WHERE b.event_id=e.event_id AND b.status='CONFIRMED' AND p.status='SUCCESS' AND p.method='BOX_OFFICE_CARD'
                       AND ($1::int IS NULL OR b.created_at >= now() - make_interval(days => $1))
                  ), 0) AS box_card_revenue,
                  COALESCE((
                    SELECT SUM(p.amount)::float FROM payments p JOIN bookings b USING (booking_id)
                     WHERE b.event_id=e.event_id AND b.status='CONFIRMED' AND p.status='SUCCESS' AND COALESCE(p.method,'') NOT LIKE 'BOX_OFFICE_%'
                       AND ($1::int IS NULL OR b.created_at >= now() - make_interval(days => $1))
                  ), 0) AS online_revenue,
                  COALESCE((
                    SELECT SUM(p.platform_fee)::float FROM payments p JOIN bookings b USING (booking_id)
                     WHERE b.event_id=e.event_id AND b.status='CONFIRMED' AND p.status='SUCCESS'
                       AND ($1::int IS NULL OR b.created_at >= now() - make_interval(days => $1))
                  ), 0) AS platform_commission
             FROM events e LEFT JOIN event_seats es USING (event_id)
            WHERE e.status <> 'CANCELLED'
            GROUP BY e.event_id ORDER BY e.event_date DESC""",
        days,
    )


@router.get("/stats")
async def stats(days: int = 14, _: AuthUser = Depends(_admin)):
    days = _days(days) or 14
    totals = await db.fetchrow(
        """SELECT (SELECT COUNT(*) FROM users)::int AS users,
                  (SELECT COUNT(*) FROM events WHERE status='PUBLISHED' AND event_date >= CURRENT_DATE)::int AS live_events,
                  (SELECT COUNT(*) FROM bookings WHERE status='CONFIRMED')::int AS orders,
                  (SELECT COUNT(*) FROM tickets WHERE status <> 'CANCELLED')::int AS tickets,
                  COALESCE((SELECT SUM(total_amount) FROM bookings WHERE status='CONFIRMED'),0) AS revenue,
                  (SELECT COUNT(*) FROM bookings WHERE status='PENDING' AND expires_at > now())::int AS active_holds,
                  (SELECT COUNT(*) FROM role_requests WHERE status='PENDING')::int AS pending_requests"""
    )
    daily = await db.fetch(
        """SELECT d::date AS day,
                  COALESCE((SELECT SUM(total_amount) FROM bookings b
                             WHERE b.status='CONFIRMED' AND b.created_at::date = d::date),0) AS revenue,
                  COALESCE((SELECT COUNT(*) FROM bookings b
                             WHERE b.status='CONFIRMED' AND b.created_at::date = d::date),0)::int AS orders
             FROM generate_series(CURRENT_DATE - ($1::int - 1), CURRENT_DATE, interval '1 day') d ORDER BY d""",
        days,
    )
    return {**totals, "daily": daily}


# ---- organizer requests ------------------------------------------------------
@router.get("/role-requests")
async def role_requests(status: str | None = None, _: AuthUser = Depends(_admin)):
    return await db.fetch(
        """SELECT r.request_id, r.status, r.message, r.created_at, r.decided_at, r.decision_note,
                  u.user_id, u.name, u.email, u.role AS current_role
             FROM role_requests r JOIN users u USING (user_id)
            WHERE ($1::text IS NULL OR r.status = $1)
            ORDER BY (r.status = 'PENDING') DESC, r.created_at DESC LIMIT 200""",
        status,
    )


class DecisionBody(BaseModel):
    note: str = ""


async def _decide(request_id: int, admin_id: int, status: str, note: str):
    async with db.get_pool().acquire() as conn:
        async with conn.transaction():
            r = await conn.fetchrow(
                """UPDATE role_requests SET status=$2, decided_at=now(), decided_by=$3, decision_note=$4
                    WHERE request_id=$1 AND status='PENDING' RETURNING *""",
                request_id, status, admin_id, note.strip(),
            )
            if not r:
                raise HTTPException(404, "Request not found or already decided")
            if status == "APPROVED":
                await conn.execute("UPDATE users SET role='ORGANIZER' WHERE user_id=$1 AND role='CUSTOMER'", r["user_id"])
            u = await conn.fetchrow("SELECT name, email FROM users WHERE user_id=$1", r["user_id"])
    verdict = "approved" if status == "APPROVED" else "not approved"
    notify(u["email"], f"Your organizer request was {verdict}",
           f"Hi {u['name']},\n\nYour request to become an organizer was {verdict}.\n"
           + (f"Note from the admin: {note.strip()}\n" if note.strip() else "")
           + ("\nYou can now create venues and events from the Organizer dashboard.\n" if status == "APPROVED" else ""))
    return r


@router.post("/role-requests/{request_id}/approve")
async def approve_request(request_id: int, body: DecisionBody, me: AuthUser = Depends(_admin)):
    return await _decide(request_id, me.user_id, "APPROVED", body.note)


@router.post("/role-requests/{request_id}/reject")
async def reject_request(request_id: int, body: DecisionBody, me: AuthUser = Depends(_admin)):
    return await _decide(request_id, me.user_id, "REJECTED", body.note)


# ---- organizer payouts & commission settlement -------------------------------
@router.get("/payouts")
async def admin_payouts(_: AuthUser = Depends(_admin)):
    rows = await db.fetch(
        """SELECT u.user_id AS organizer_id, u.name, u.email,
                  COALESCE((
                    SELECT SUM(p.amount)::float FROM payments p
                      JOIN bookings b USING (booking_id) JOIN events e USING (event_id)
                     WHERE e.organizer_id=u.user_id AND b.status='CONFIRMED' AND p.status='SUCCESS'
                       AND COALESCE(p.method,'') NOT LIKE 'BOX_OFFICE_%'
                  ), 0) AS online_gross,
                  COALESCE((
                    SELECT SUM(p.platform_fee)::float FROM payments p
                      JOIN bookings b USING (booking_id) JOIN events e USING (event_id)
                     WHERE e.organizer_id=u.user_id AND b.status='CONFIRMED' AND p.status='SUCCESS'
                       AND COALESCE(p.method,'') NOT LIKE 'BOX_OFFICE_%'
                  ), 0) AS online_commission,
                  COALESCE((
                    SELECT SUM(p.amount)::float FROM payments p
                      JOIN bookings b USING (booking_id) JOIN events e USING (event_id)
                     WHERE e.organizer_id=u.user_id AND b.status='CONFIRMED' AND p.status='SUCCESS'
                       AND COALESCE(p.method,'') LIKE 'BOX_OFFICE_%'
                  ), 0) AS box_office_gross,
                  COALESCE((
                    SELECT SUM(p.platform_fee)::float FROM payments p
                      JOIN bookings b USING (booking_id) JOIN events e USING (event_id)
                     WHERE e.organizer_id=u.user_id AND b.status='CONFIRMED' AND p.status='SUCCESS'
                       AND COALESCE(p.method,'') LIKE 'BOX_OFFICE_%'
                  ), 0) AS box_office_commission,
                  COALESCE((SELECT SUM(amount)::float FROM payouts WHERE organizer_id=u.user_id), 0) AS paid_out
             FROM users u
            WHERE u.role='ORGANIZER' OR EXISTS (SELECT 1 FROM events e WHERE e.organizer_id=u.user_id)
            ORDER BY u.name ASC"""
    )
    organizers = []
    for r in rows:
        total_comm = round(r["online_commission"] + r["box_office_commission"], 2)
        balance_due = round(r["online_gross"] - total_comm - r["paid_out"], 2)
        organizers.append({**r, "total_commission": total_comm, "balance_due": balance_due})

    history = await db.fetch(
        """SELECT p.payout_id, p.organizer_id, p.amount::float, p.method, p.reference, p.note, p.created_at,
                  o.name AS organizer_name, o.email AS organizer_email,
                  a.name AS recorded_by_name
             FROM payouts p
             JOIN users o ON o.user_id = p.organizer_id
             LEFT JOIN users a ON a.user_id = p.recorded_by
            ORDER BY p.created_at DESC LIMIT 100"""
    )
    return {
        "rates": {
            "online": settings.online_commission_rate,
            "box_office": settings.box_office_commission_rate,
            "terms_version": settings.organizer_terms_version,
        },
        "organizers": organizers,
        "payouts": history,
    }


class PayoutBody(BaseModel):
    organizer_id: int
    amount: float = Field(gt=0)
    method: Literal["BANK", "BKASH", "NAGAD", "CASH"] = "BANK"
    reference: str = Field(default="", max_length=120)
    note: str = Field(default="", max_length=300)


@router.post("/payouts", status_code=201)
async def record_payout(body: PayoutBody, me: AuthUser = Depends(_admin)):
    org = await db.fetchrow("SELECT user_id, name, email FROM users WHERE user_id=$1", body.organizer_id)
    if not org:
        raise HTTPException(404, "Organizer not found")
    p = await db.fetchrow(
        """INSERT INTO payouts (organizer_id, amount, method, reference, note, recorded_by)
           VALUES ($1,$2,$3,$4,$5,$6) RETURNING *""",
        body.organizer_id,
        round(body.amount, 2),
        body.method,
        body.reference.strip(),
        body.note.strip(),
        me.user_id,
    )
    notify(
        org["email"],
        f"Eventora payout recorded: ৳{round(body.amount, 2):,.2f}",
        f"Hi {org['name']},\n\nA payout of ৳{round(body.amount, 2):,.2f} via {body.method} was recorded."
        + (f"\nReference: {body.reference.strip()}" if body.reference.strip() else "")
        + (f"\nNote: {body.note.strip()}" if body.note.strip() else ""),
    )
    return p
