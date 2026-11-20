"""Organizer's team: invite customers as staff, list and remove staff."""
import asyncpg
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from .. import db
from ..auth import AuthUser, require_auth
from .roles import notify

_user = require_auth("ORGANIZER", "ADMIN")
router = APIRouter(prefix="/api/organizer/staff", tags=["staff"], dependencies=[Depends(_user)])


@router.get("")
async def team(user: AuthUser = Depends(_user)):
    staff = await db.fetch(
        """SELECT u.user_id, u.name, u.email, u.phone, a.created_at,
                  COALESCE((
                    SELECT SUM(p.amount)::float FROM payments p
                      JOIN bookings b USING (booking_id)
                      JOIN events e USING (event_id)
                     WHERE p.status='SUCCESS' AND b.status='CONFIRMED' AND p.method='BOX_OFFICE_CASH'
                       AND p.transaction_ref LIKE ('BOX-U' || u.user_id || '-%')
                       AND e.organizer_id=$1
                  ), 0) AS cash_total,
                  COALESCE((
                    SELECT SUM(p.amount)::float FROM payments p
                      JOIN bookings b USING (booking_id)
                      JOIN events e USING (event_id)
                     WHERE p.status='SUCCESS' AND b.status='CONFIRMED' AND p.method='BOX_OFFICE_CARD'
                       AND p.transaction_ref LIKE ('BOX-U' || u.user_id || '-%')
                       AND e.organizer_id=$1
                  ), 0) AS card_total,
                  COALESCE((
                    SELECT COUNT(*)::int FROM booking_items bi
                      JOIN bookings b USING (booking_id)
                      JOIN events e USING (event_id)
                      JOIN payments p ON p.booking_id=b.booking_id AND p.status='SUCCESS'
                     WHERE b.status='CONFIRMED'
                       AND p.transaction_ref LIKE ('BOX-U' || u.user_id || '-%')
                       AND e.organizer_id=$1
                  ), 0) AS tickets_sold
             FROM staff_assignments a JOIN users u ON u.user_id = a.staff_id
            WHERE a.organizer_id=$1 ORDER BY a.created_at DESC""",
        user.user_id,
    )
    invites = await db.fetch(
        """SELECT i.invitation_id, i.message, i.status, i.created_at, i.responded_at, u.name, u.email
             FROM staff_invitations i JOIN users u ON u.user_id = i.invitee_id
            WHERE i.organizer_id=$1 ORDER BY (i.status='PENDING') DESC, i.created_at DESC LIMIT 50""",
        user.user_id,
    )
    return {"staff": staff, "invitations": invites}


class InviteBody(BaseModel):
    email: str = Field(min_length=3, max_length=254, pattern=r"^[^@\s]+@[^@\s]+$")  # looked up among existing accounts
    message: str = Field(default="", max_length=300)


@router.post("/invitations", status_code=201)
async def invite(body: InviteBody, user: AuthUser = Depends(_user)):
    target = await db.fetchrow(
        "SELECT user_id, name, email, role FROM users WHERE lower(email)=lower($1)", body.email
    )
    if not target:
        raise HTTPException(404, "No account uses that email. Ask them to sign up first.")
    if target["user_id"] == user.user_id:
        raise HTTPException(400, "You can't invite yourself")
    if target["role"] not in ("CUSTOMER", "STAFF"):
        raise HTTPException(400, f"{target['name']} is an {target['role'].lower()} and can't be invited as staff")
    already = await db.fetchval(
        "SELECT 1 FROM staff_assignments WHERE staff_id=$1 AND organizer_id=$2", target["user_id"], user.user_id
    )
    if already:
        raise HTTPException(409, f"{target['name']} is already on your team")
    try:
        inv = await db.fetchrow(
            """INSERT INTO staff_invitations (organizer_id, invitee_id, message)
               VALUES ($1,$2,$3) RETURNING *""",
            user.user_id, target["user_id"], body.message.strip(),
        )
    except asyncpg.UniqueViolationError:
        raise HTTPException(409, "An invitation to this person is already waiting for an answer")
    me = await db.fetchrow("SELECT name FROM users WHERE user_id=$1", user.user_id)
    notify(target["email"], f"{me['name']} invited you to join their staff",
           f"{me['name']} invited you to scan tickets for their events on Eventora.\n\n"
           f"Message: {body.message.strip() or '(none)'}\n\nOpen Account > Roles & invitations to accept or decline.")
    return inv


@router.post("/invitations/{invitation_id}/cancel")
async def cancel_invitation(invitation_id: int, user: AuthUser = Depends(_user)):
    r = await db.fetchrow(
        """UPDATE staff_invitations SET status='CANCELLED', responded_at=now()
            WHERE invitation_id=$1 AND organizer_id=$2 AND status='PENDING' RETURNING invitation_id""",
        invitation_id, user.user_id,
    )
    if not r:
        raise HTTPException(404, "No pending invitation to cancel")
    return {"ok": True}


@router.delete("/{staff_id}")
async def remove_staff(staff_id: int, user: AuthUser = Depends(_user)):
    async with db.get_pool().acquire() as conn:
        async with conn.transaction():
            deleted = await conn.fetchval(
                "DELETE FROM staff_assignments WHERE staff_id=$1 AND organizer_id=$2 RETURNING staff_id",
                staff_id, user.user_id,
            )
            if deleted is None:
                raise HTTPException(404, "That person is not on your team")
            # nobody left to work for: back to a normal customer account
            left = await conn.fetchval("SELECT COUNT(*) FROM staff_assignments WHERE staff_id=$1", staff_id)
            if left == 0:
                await conn.execute("UPDATE users SET role='CUSTOMER' WHERE user_id=$1 AND role='STAFF'", staff_id)
    return {"ok": True}
