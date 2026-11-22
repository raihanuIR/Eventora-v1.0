import time
from dataclasses import dataclass

import jwt
from fastapi import Header, HTTPException

from . import db
from .config import settings


@dataclass
class AuthUser:
    user_id: int
    role: str


def sign_token(user_id: int, role: str) -> str:
    now = int(time.time())
    payload = {"user_id": user_id, "role": role, "iat": now, "exp": now + 7 * 24 * 3600}
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")


async def current_role(user_id: int) -> str | None:
    """The role stored in the database right now (so promotions and removals apply immediately)."""
    row = await db.fetchrow("SELECT role FROM users WHERE user_id=$1", user_id)
    return row["role"] if row else None


async def password_changed_since(user_id: int, issued_at: int) -> bool:
    """True if the password was reset after this token was issued (so old sessions die after a reset)."""
    return bool(await db.fetchval(
        "SELECT date_trunc('second', password_changed_at) > to_timestamp($2) FROM users WHERE user_id=$1", user_id, issued_at
    ))


def require_auth(*roles: str):
    """FastAPI dependency: `user: AuthUser = Depends(require_auth("ADMIN"))`."""

    async def dependency(authorization: str | None = Header(default=None)) -> AuthUser:
        if not authorization:
            raise HTTPException(401, "Not authenticated")
        token = authorization.removeprefix("Bearer ").strip()
        try:
            data = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
            user = AuthUser(user_id=int(data["user_id"]), role=str(data["role"]))
            issued_at = int(data.get("iat", 0))
        except Exception:
            raise HTTPException(401, "Invalid token")
        role = await current_role(user.user_id)
        if role is None:
            raise HTTPException(401, "Account no longer exists")
        if await password_changed_since(user.user_id, issued_at):
            raise HTTPException(401, "Your password was changed. Please sign in again.")
        user.role = role
        if roles and user.role not in roles:
            raise HTTPException(403, "Forbidden")
        return user

    return dependency
