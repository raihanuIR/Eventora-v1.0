from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from .. import db
from ..auth import AuthUser, require_auth
from ..services.booking import release_booking
from .roles import notify

router = APIRouter(prefix="/api/admin", tags=["admin"])
_admin = require_auth("ADMIN")


# FR14: manage users, events and bookings.
@router.get("/users")
async def users(_: AuthUser = Depends(_admin)):
    return await db.fetch("SELECT user_id,name,email,phone,role,created_at FROM users ORDER BY created_at DESC")


class RoleBody(BaseModel):
    role: Literal["CUSTOMER", "ORGANIZER", "ADMIN", "STAFF"]


@router.patch("/users/{user_id}/role")
async def set_role(user_id: int, body: RoleBody, me: AuthUser = Depends(_admin)):
    if user_id == me.user_id:
        raise HTTPException(400, "You cannot change your own role")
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
    return u


@router.get("/bookings")
async def bookings(_: AuthUser = Depends(_admin)):
    return await db.fetch(
        """SELECT b.booking_id, b.status, b.total_amount, b.created_at, u.email, e.title
             FROM bookings b JOIN users u USING (user_id) JOIN events e USING (event_id)
            ORDER BY b.created_at DESC LIMIT 200"""
    )


@router.post("/bookings/{booking_id}/cancel")
async def cancel_booking(booking_id: int, _: AuthUser = Depends(_admin)):
    await release_booking(booking_id, "CANCELLED")
    return {"ok": True}


# Reports: simple sales summary per event.
@router.get("/reports/sales")
async def sales(_: AuthUser = Depends(_admin)):
    return await db.fetch(
        """SELECT e.event_id, e.title,
                  COUNT(es.event_seat_id) FILTER (WHERE es.status='BOOKED')::int AS seats_sold,
                  COUNT(es.event_seat_id)::int AS seats_total,
                  COALESCE(SUM(es.price) FILTER (WHERE es.status='BOOKED'),0) AS revenue
             FROM events e LEFT JOIN event_seats es USING (event_id)
            GROUP BY e.event_id ORDER BY e.event_date DESC"""
    )


@router.get("/stats")
async def stats(_: AuthUser = Depends(_admin)):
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
             FROM generate_series(CURRENT_DATE - 13, CURRENT_DATE, interval '1 day') d ORDER BY d"""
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
