import asyncio
import json
import secrets
import urllib.error
import urllib.parse
import urllib.request

import asyncpg
import bcrypt
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr, Field

from .. import db
from ..auth import AuthUser, require_auth, sign_token
from ..config import settings

router = APIRouter(prefix="/api/auth", tags=["auth"])


class RegisterBody(BaseModel):
    name: str = Field(min_length=1)
    email: EmailStr
    password: str = Field(min_length=8)
    phone: str | None = None


class LoginBody(BaseModel):
    email: str = ""
    password: str = ""


def _hash(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt(10)).decode()


def _check(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode(), hashed.encode())
    except ValueError:
        return False


# FR1: customers self-register; designated ADMIN_EMAIL is auto-promoted to ADMIN.
@router.post("/register", status_code=201)
async def register(body: RegisterBody):
    email = body.email.strip().lower()
    role = "ADMIN" if (settings.admin_email and email == settings.admin_email) else "CUSTOMER"
    hashed = await asyncio.to_thread(_hash, body.password)  # bcrypt is CPU-bound
    try:
        user = await db.fetchrow(
            """INSERT INTO users (name,email,password_hash,phone,role) VALUES ($1,$2,$3,$4,$5)
               RETURNING user_id,name,email,phone,role""",
            body.name.strip(), email, hashed, body.phone, role,
        )
    except asyncpg.UniqueViolationError:
        raise HTTPException(409, "Email already registered")
    return {"user": user, "token": sign_token(user["user_id"], user["role"])}


@router.post("/login")
async def login(body: LoginBody):
    row = await db.fetchrow("SELECT * FROM users WHERE lower(email)=lower($1)", body.email.strip())
    if not row or not await asyncio.to_thread(_check, body.password, row["password_hash"]):
        raise HTTPException(401, "Invalid email or password")
    if settings.admin_email and row["email"].lower() == settings.admin_email and row["role"] != "ADMIN":
        row = await db.fetchrow("UPDATE users SET role='ADMIN' WHERE user_id=$1 RETURNING *", row["user_id"])
    user = {k: v for k, v in row.items() if k != "password_hash"}
    return {"user": user, "token": sign_token(row["user_id"], row["role"])}


class GoogleAuthBody(BaseModel):
    access_token: str | None = None
    id_token: str | None = None


def _verify_google_sync(access_token: str | None, id_token: str | None) -> dict:
    if access_token:
        req = urllib.request.Request(
            "https://www.googleapis.com/oauth2/v3/userinfo",
            headers={"Authorization": f"Bearer {access_token}"},
        )
        try:
            with urllib.request.urlopen(req, timeout=8) as resp:
                data = json.loads(resp.read().decode())
        except Exception as exc:  # noqa: BLE001
            raise ValueError("Invalid Google access token") from exc
    elif id_token:
        url = "https://oauth2.googleapis.com/tokeninfo?" + urllib.parse.urlencode({"id_token": id_token})
        try:
            with urllib.request.urlopen(url, timeout=8) as resp:
                data = json.loads(resp.read().decode())
        except Exception as exc:  # noqa: BLE001
            raise ValueError("Invalid Google ID token") from exc
        if settings.google_client_id and data.get("aud") != settings.google_client_id:
            raise ValueError("Google token client ID mismatch")
    else:
        raise ValueError("Missing Google token")

    email = str(data.get("email") or "").strip().lower()
    if not email or str(data.get("email_verified", "true")).lower() == "false":
        raise ValueError("Google account does not have a verified email")
    name = str(data.get("name") or email.split("@")[0]).strip()
    return {"email": email, "name": name}


@router.post("/google")
async def google_login(body: GoogleAuthBody):
    try:
        info = await asyncio.to_thread(_verify_google_sync, body.access_token, body.id_token)
    except ValueError as e:
        raise HTTPException(401, str(e))

    email = info["email"]
    name = info["name"]
    is_designated_admin = bool(settings.admin_email and email == settings.admin_email)

    user = await db.fetchrow("SELECT user_id,name,email,phone,role FROM users WHERE lower(email)=lower($1)", email)
    if user:
        if is_designated_admin and user["role"] != "ADMIN":
            user = await db.fetchrow(
                "UPDATE users SET role='ADMIN' WHERE user_id=$1 RETURNING user_id,name,email,phone,role",
                user["user_id"],
            )
    else:
        pw_hash = await asyncio.to_thread(_hash, secrets.token_urlsafe(24))
        role = "ADMIN" if is_designated_admin else "CUSTOMER"
        user = await db.fetchrow(
            """INSERT INTO users (name,email,password_hash,role)
               VALUES ($1,$2,$3,$4)
               RETURNING user_id,name,email,phone,role""",
            name, email, pw_hash, role,
        )
    return {"user": user, "token": sign_token(user["user_id"], user["role"])}


@router.get("/me")
async def me(user: AuthUser = Depends(require_auth())):
    row = await db.fetchrow("SELECT user_id,name,email,phone,role,created_at FROM users WHERE user_id=$1", user.user_id)
    if not row:
        raise HTTPException(401, "Account no longer exists")
    return row


class ProfileBody(BaseModel):
    name: str | None = Field(default=None, min_length=1)
    phone: str | None = None


@router.patch("/me")
async def update_me(body: ProfileBody, user: AuthUser = Depends(require_auth())):
    return await db.fetchrow(
        """UPDATE users SET name=COALESCE($2,name), phone=COALESCE($3,phone) WHERE user_id=$1
           RETURNING user_id,name,email,phone,role,created_at""",
        user.user_id, body.name, body.phone,
    )


class PasswordBody(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8)


@router.post("/change-password")
async def change_password(body: PasswordBody, user: AuthUser = Depends(require_auth())):
    row = await db.fetchrow("SELECT password_hash FROM users WHERE user_id=$1", user.user_id)
    if not row or not await asyncio.to_thread(_check, body.current_password, row["password_hash"]):
        raise HTTPException(400, "Current password is incorrect")
    await db.execute("UPDATE users SET password_hash=$2 WHERE user_id=$1",
                     user.user_id, await asyncio.to_thread(_hash, body.new_password))
    return {"ok": True}
