"""Role requests (customer -> organizer) and staff invitations (organizer -> customer)."""
import asyncio

import asyncpg
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from .. import db
from ..auth import AuthUser, require_auth, sign_token
from ..config import settings
from ..services.mailer import send_mail

router = APIRouter(prefix="/api/roles", tags=["roles"])

_background: set[asyncio.Task] = set()


def notify(to: str, subject: str, body: str) -> None:
    """Fire-and-forget email. A mail problem must never break the request."""
    async def run():
        try:
            await send_mail(to, subject, body)
        except Exception as e:  # noqa: BLE001
            print("notification failed:", e)

    task = asyncio.create_task(run())
    _background.add(task)
    task.add_done_callback(_background.discard)


class ApplyBody(BaseModel):
    message: str = Field(default="", max_length=500)


# ---- customer applies to become an organizer ------------------------------
@router.post("/requests", status_code=201)
async def apply_for_organizer(body: ApplyBody, user: AuthUser = Depends(require_auth("CUSTOMER"))):
    try:
        req = await db.fetchrow(
            """INSERT INTO role_requests (user_id, requested_role, message)
               VALUES ($1, 'ORGANIZER', $2) RETURNING *""",
            user.user_id, body.message.strip(),
        )
    except asyncpg.UniqueViolationError:
        raise HTTPException(409, "You already have a request waiting for review")
    me = await db.fetchrow("SELECT name, email FROM users WHERE user_id=$1", user.user_id)
    for a in await db.fetch("SELECT email FROM users WHERE role='ADMIN'"):
        notify(a["email"], f"Organizer request from {me['name']}",
               f"{me['name']} ({me['email']}) asked to become an organizer.\n\n"
               f"Message: {body.message.strip() or '(none)'}\n\nReview it in Admin > Role requests.")
    return req


@router.get("/requests/mine")
async def my_requests(user: AuthUser = Depends(require_auth())):
    return await db.fetch("SELECT * FROM role_requests WHERE user_id=$1 ORDER BY created_at DESC", user.user_id)


@router.post("/requests/{request_id}/cancel")
async def cancel_request(request_id: int, user: AuthUser = Depends(require_auth())):
    r = await db.fetchrow(
        """UPDATE role_requests SET status='CANCELLED', decided_at=now()
            WHERE request_id=$1 AND user_id=$2 AND status='PENDING' RETURNING request_id""",
        request_id, user.user_id,
    )
    if not r:
        raise HTTPException(404, "No pending request to cancel")
    return {"ok": True}


# ---- invitee answers a staff invitation ------------------------------------
@router.get("/invitations")
async def my_invitations(user: AuthUser = Depends(require_auth())):
    return await db.fetch(
        """SELECT i.invitation_id, i.message, i.created_at, u.name AS organizer_name, u.email AS organizer_email
             FROM staff_invitations i JOIN users u ON u.user_id = i.organizer_id
            WHERE i.invitee_id=$1 AND i.status='PENDING' ORDER BY i.created_at DESC""",
        user.user_id,
    )


@router.post("/invitations/{invitation_id}/accept")
async def accept_invitation(invitation_id: int, user: AuthUser = Depends(require_auth())):
    async with db.get_pool().acquire() as conn:
        async with conn.transaction():
            inv = await conn.fetchrow(
                """UPDATE staff_invitations SET status='ACCEPTED', responded_at=now()
                    WHERE invitation_id=$1 AND invitee_id=$2 AND status='PENDING' RETURNING *""",
                invitation_id, user.user_id,
            )
            if not inv:
                raise HTTPException(404, "Invitation not found or already answered")
            role = await conn.fetchval("SELECT role FROM users WHERE user_id=$1 FOR UPDATE", user.user_id)
            if role == "CUSTOMER":
                await conn.execute("UPDATE users SET role='STAFF' WHERE user_id=$1", user.user_id)
            elif role != "STAFF":
                raise HTTPException(409, "Organizer and admin accounts can't also be staff")
            await conn.execute(
                "INSERT INTO staff_assignments (staff_id, organizer_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",
                user.user_id, inv["organizer_id"],
            )
            me = await conn.fetchrow("SELECT user_id,name,email,phone,role,created_at FROM users WHERE user_id=$1", user.user_id)
            org = await conn.fetchrow("SELECT name, email FROM users WHERE user_id=$1", inv["organizer_id"])
    notify(org["email"], f"{me['name']} joined your staff", f"{me['name']} accepted your invitation and can now scan tickets for your events.")
    # return a fresh session so the app sees the new role straight away
    return {"user": me, "token": sign_token(me["user_id"], me["role"])}


@router.post("/invitations/{invitation_id}/decline")
async def decline_invitation(invitation_id: int, user: AuthUser = Depends(require_auth())):
    r = await db.fetchrow(
        """UPDATE staff_invitations SET status='DECLINED', responded_at=now()
            WHERE invitation_id=$1 AND invitee_id=$2 AND status='PENDING' RETURNING invitation_id""",
        invitation_id, user.user_id,
    )
    if not r:
        raise HTTPException(404, "Invitation not found or already answered")
    return {"ok": True}


_ = settings  # keep import for future use (public URLs in emails)
