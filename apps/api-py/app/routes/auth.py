import asyncio

import asyncpg
import bcrypt
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr, Field

from .. import db
from ..auth import AuthUser, require_auth, sign_token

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


# FR1: customers self-register; other roles are assigned by an admin.
@router.post("/register", status_code=201)
async def register(body: RegisterBody):
    email = body.email.strip().lower()
    hashed = await asyncio.to_thread(_hash, body.password)  # bcrypt is CPU-bound
    try:
        user = await db.fetchrow(
            """INSERT INTO users (name,email,password_hash,phone) VALUES ($1,$2,$3,$4)
               RETURNING user_id,name,email,phone,role""",
            body.name.strip(), email, hashed, body.phone,
        )
    except asyncpg.UniqueViolationError:
        raise HTTPException(409, "Email already registered")
    return {"user": user, "token": sign_token(user["user_id"], user["role"])}


@router.post("/login")
async def login(body: LoginBody):
    row = await db.fetchrow("SELECT * FROM users WHERE lower(email)=lower($1)", body.email.strip())
    if not row or not await asyncio.to_thread(_check, body.password, row["password_hash"]):
        raise HTTPException(401, "Invalid email or password")
    user = {k: v for k, v in row.items() if k != "password_hash"}
    return {"user": user, "token": sign_token(row["user_id"], row["role"])}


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
