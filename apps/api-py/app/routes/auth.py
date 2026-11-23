import asyncio
import base64
import hashlib
import hmac
import html
import json
import secrets
import time
import urllib.error
import urllib.parse
import urllib.request

import asyncpg
import bcrypt
import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import HTMLResponse, RedirectResponse
from pydantic import BaseModel, EmailStr, Field

from .. import db, ratelimit
from ..auth import SUSPENDED_MESSAGE, AuthUser, require_auth, sign_token
from ..config import settings
from ..ratelimit import client_ip
from .roles import notify

router = APIRouter(prefix="/api/auth", tags=["auth"])


class RegisterBody(BaseModel):
    name: str = Field(min_length=1)
    email: EmailStr
    password: str = Field(min_length=8)
    phone: str | None = None


class ForgotBody(BaseModel):
    email: str = Field(default="", max_length=254)


class ResetBody(BaseModel):
    token: str = Field(min_length=10, max_length=200)
    password: str = Field(min_length=8, max_length=200)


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


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


async def _send_verification(user_id: int, name: str, email: str) -> None:
    """Email a one-time link (valid 24 h). Only the hash of the token is stored.
    The link uses the configured PUBLIC_WEB_URL, never the request's Host header (which an attacker controls)."""
    token = secrets.token_urlsafe(32)
    await db.execute(
        """INSERT INTO email_verification_tokens (token_hash, user_id, expires_at)
           VALUES ($1, $2, now() + interval '24 hours')""",
        _token_hash(token), user_id,
    )
    link = f"{settings.public_web_url.rstrip('/')}/api/auth/verify-email?token={token}"
    notify(
        email,
        "Verify your Eventora email",
        f"Hi {name},\n\nConfirm your email address to finish setting up your Eventora account:\n{link}\n\n"
        "This link works for 24 hours. If you did not create an Eventora account, you can ignore this email.\n",
    )


# FR1: customers self-register. Nobody becomes ADMIN here: the designated ADMIN_EMAIL is promoted
# only after it proves it owns the address (verification link or Google sign-in).
@router.post("/register", status_code=201)
async def register(body: RegisterBody, request: Request):
    await ratelimit.hit("register", client_ip(request), 10, 3600)
    email = body.email.strip().lower()
    hashed = await asyncio.to_thread(_hash, body.password)  # bcrypt is CPU-bound
    try:
        user = await db.fetchrow(
            """INSERT INTO users (name,email,password_hash,phone,role) VALUES ($1,$2,$3,$4,'CUSTOMER')
               RETURNING user_id,name,email,phone,role,email_verified""",
            body.name.strip(), email, hashed, body.phone,
        )
    except asyncpg.UniqueViolationError:
        raise HTTPException(409, "Email already registered")
    try:
        await _send_verification(user["user_id"], user["name"], user["email"])
    except Exception as e:  # noqa: BLE001 - a mail problem must not block sign-up
        print("verification email failed:", e)
    return {"user": user, "token": sign_token(user["user_id"], user["role"])}


def _result_page(title: str, message: str, ok: bool) -> str:
    color = "#16a34a" if ok else "#dc2626"
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" /><title>{html.escape(title)}</title>
<style>body{{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#09090b;color:#f4f4f5;font-family:-apple-system,Segoe UI,Roboto,sans-serif;padding:24px;text-align:center}}
.card{{max-width:360px;background:#18181b;border:1px solid #27272a;border-radius:16px;padding:28px 22px}}
h1{{font-size:20px;margin:0 0 8px;color:{color}}}p{{font-size:14px;color:#a1a1aa;margin:0}}</style></head>
<body><div class="card"><h1>{html.escape(title)}</h1><p>{html.escape(message)}</p></div></body></html>"""


@router.get("/verify-email", response_class=HTMLResponse)
async def verify_email(token: str = ""):
    row = await db.fetchrow(
        """UPDATE email_verification_tokens SET used_at = now()
            WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now() RETURNING user_id""",
        _token_hash(token[:200]),
    )
    if not row:
        return HTMLResponse(
            _result_page("Link expired", "This verification link is invalid, already used, or has expired. "
                         "Request a new one from the app.", False),
            status_code=400,
        )
    user = await db.fetchrow("UPDATE users SET email_verified = TRUE WHERE user_id = $1 RETURNING user_id, email", row["user_id"])
    if user and settings.admin_email and user["email"].lower() == settings.admin_email:
        await db.execute("UPDATE users SET role='ADMIN' WHERE user_id=$1 AND role <> 'ADMIN'", user["user_id"])
    return HTMLResponse(_result_page("Email verified", "Thanks! You can close this page and return to Eventora.", True))


@router.post("/resend-verification")
async def resend_verification(user: AuthUser = Depends(require_auth())):
    row = await db.fetchrow("SELECT name, email, email_verified FROM users WHERE user_id=$1", user.user_id)
    if not row:
        raise HTTPException(401, "Account no longer exists")
    if row["email_verified"]:
        return {"ok": True, "already_verified": True}
    recent = await db.fetchrow(
        "SELECT 1 FROM email_verification_tokens WHERE user_id=$1 AND created_at > now() - interval '60 seconds'",
        user.user_id,
    )
    if recent:
        raise HTTPException(429, "Please wait a minute before requesting another email")
    await _send_verification(user.user_id, row["name"], row["email"])
    return {"ok": True}


@router.post("/login")
async def login(body: LoginBody, request: Request):
    ip = client_ip(request)
    acct = f"{ip}:{body.email.strip().lower()[:254]}"
    await ratelimit.hit("login-ip", ip, 40, 900)    # one address trying many accounts
    await ratelimit.hit("login-acct", acct, 8, 900)  # one address hammering one account
    row = await db.fetchrow("SELECT * FROM users WHERE lower(email)=lower($1)", body.email.strip())
    if not row or not await asyncio.to_thread(_check, body.password, row["password_hash"]):
        raise HTTPException(401, "Invalid email or password")
    await ratelimit.reset("login-acct", acct)
    if row.get("suspended_at"):
        raise HTTPException(403, SUSPENDED_MESSAGE)  # last_active_at is refreshed by the first request after sign-in
    if (settings.admin_email and row["email"].lower() == settings.admin_email
            and row["role"] != "ADMIN" and row["email_verified"]):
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

    user = await db.fetchrow("SELECT user_id,name,email,phone,role,suspended_at FROM users WHERE lower(email)=lower($1)", email)
    if user and user["suspended_at"]:
        raise HTTPException(403, SUSPENDED_MESSAGE)
    if user:
        await db.execute("UPDATE users SET email_verified=TRUE WHERE user_id=$1 AND NOT email_verified", user["user_id"])
        if is_designated_admin and user["role"] != "ADMIN":
            user = await db.fetchrow(
                "UPDATE users SET role='ADMIN' WHERE user_id=$1 RETURNING user_id,name,email,phone,role",
                user["user_id"],
            )
    else:
        pw_hash = await asyncio.to_thread(_hash, secrets.token_urlsafe(24))
        role = "ADMIN" if is_designated_admin else "CUSTOMER"
        user = await db.fetchrow(
            """INSERT INTO users (name,email,password_hash,role,email_verified)
               VALUES ($1,$2,$3,$4,TRUE)
               RETURNING user_id,name,email,phone,role""",
            name, email, pw_hash, role,
        )
    return {"user": user, "token": sign_token(user["user_id"], user["role"])}


_STATE_TTL_S = 600
_OAUTH_COOKIE = "eventora_oauth"


def _client_id() -> str:
    return settings.google_client_id or "868415687430-7d3bucbgsbecskhmq5pmmsbiiqr9tjms.apps.googleusercontent.com"


def _sign_state(nonce: str, desktop_port: int) -> str:
    """state = signed {nonce, desktop port, issue time}. Signed so it cannot be tampered with in the browser."""
    body = base64.urlsafe_b64encode(json.dumps({"n": nonce, "p": desktop_port, "t": int(time.time())}).encode()).decode().rstrip("=")
    sig = hmac.new(settings.jwt_secret.encode(), f"oauth-state.{body}".encode(), hashlib.sha256).hexdigest()
    return f"{body}.{sig}"


def _read_state(state: str) -> dict | None:
    try:
        body, sig = state.rsplit(".", 1)
        expected = hmac.new(settings.jwt_secret.encode(), f"oauth-state.{body}".encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected):
            return None
        data = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
        if int(time.time()) - int(data["t"]) > _STATE_TTL_S:
            return None
        return data
    except Exception:  # noqa: BLE001
        return None


def _callback_url() -> str:
    # Built from configuration, never from request headers (those can be forged).
    return f"{settings.public_web_url.rstrip('/')}/api/auth/google/callback"


@router.get("/google/mobile-start")
async def google_mobile_start(request: Request, desktop_port: int | None = None):
    port = desktop_port if desktop_port and 1024 <= desktop_port <= 65535 else 0
    if not settings.google_client_secret:
        return _legacy_google_start(request, port)  # old implicit flow until GOOGLE_CLIENT_SECRET is configured
    nonce = secrets.token_urlsafe(16)
    params = urllib.parse.urlencode({
        "client_id": _client_id(),
        "redirect_uri": _callback_url(),
        "response_type": "code",  # authorization code: Google returns a one-time code, never a token in the address
        "scope": "openid email profile",
        "prompt": "select_account",
        "state": _sign_state(nonce, port),
    })
    resp = RedirectResponse(f"https://accounts.google.com/o/oauth2/v2/auth?{params}")
    # Ties the sign-in to THIS browser, so an attacker cannot push their own Google login into someone else's app.
    resp.set_cookie(_OAUTH_COOKIE, nonce, max_age=_STATE_TTL_S, httponly=True, samesite="lax",
                    secure=settings.public_web_url.startswith("https://"), path="/api/auth/google")
    return resp


def _oauth_result_page(title: str, message: str, target: str | None) -> HTMLResponse:
    """Plain server-rendered page: no script reads anything from the address. The target is built by the server."""
    link = (f'<a class="btn" href="{html.escape(target, quote=True)}">Open Eventora</a>' if target else
            '<a class="btn" href="eventora://login">Open Eventora</a>')
    redirect = ("<script>window.location.replace(" + json.dumps(target).replace("</", "<\\/") + ");</script>") if target else ""
    page = f"""<!doctype html><html lang="en"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" /><title>{html.escape(title)}</title>
<style>body{{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#09090b;color:#f4f4f5;font-family:-apple-system,Segoe UI,Roboto,sans-serif;text-align:center;padding:24px}}
.card{{max-width:340px;width:100%;background:#18181b;border:1px solid #27272a;border-radius:16px;padding:28px 22px}}
h1{{font-size:19px;margin:0 0 8px}}p{{font-size:13px;color:#a1a1aa;margin:0 0 18px}}
a.btn{{display:inline-block;padding:12px 22px;border-radius:10px;background:#ec4899;color:#fff;text-decoration:none;font-weight:700;font-size:14px}}</style></head>
<body><div class="card"><h1>{html.escape(title)}</h1><p>{html.escape(message)}</p>{link}</div>{redirect}</body></html>"""
    resp = HTMLResponse(page, headers={"Cache-Control": "no-store", "Referrer-Policy": "no-referrer"})
    resp.delete_cookie(_OAUTH_COOKIE, path="/api/auth/google")
    return resp


async def _exchange_code(code: str) -> str:
    """Server-to-server: trade the one-time code (plus our client secret) for the user's Google access token."""
    async with httpx.AsyncClient(timeout=15) as client:
        r = await client.post("https://oauth2.googleapis.com/token", data={
            "code": code,
            "client_id": _client_id(),
            "client_secret": settings.google_client_secret,
            "redirect_uri": _callback_url(),
            "grant_type": "authorization_code",
        })
    if r.status_code != 200 or not r.json().get("access_token"):
        raise ValueError("Google did not accept the sign-in code")
    return r.json()["access_token"]


@router.get("/google/callback", response_class=HTMLResponse)
async def google_callback(request: Request, code: str = "", state: str = "", error: str = ""):
    if not settings.google_client_secret:
        raise HTTPException(404, "Not found")
    data = _read_state(state)
    cookie = request.cookies.get(_OAUTH_COOKIE, "")
    if not data or not cookie or not hmac.compare_digest(str(data.get("n", "")).encode(), cookie.encode()):
        return _oauth_result_page("Sign-in expired", "Please start the Google sign-in again from the Eventora app.", None)
    port = int(data.get("p") or 0)

    def target_for(**q) -> str:
        qs = urllib.parse.urlencode(q)
        return f"http://127.0.0.1:{port}/__google_cb?{qs}" if port else f"eventora://google-auth?{qs}"

    if error or not code:
        return _oauth_result_page("Sign-in cancelled", "Tap below to return to Eventora.", target_for(error=error or "cancelled"))
    try:
        token = await _exchange_code(code)
    except Exception as exc:  # noqa: BLE001
        print("google sign-in: code exchange failed:", exc)
        return _oauth_result_page("Sign-in failed", "Google did not complete the sign-in. Please try again.", target_for(error="exchange_failed"))
    return _oauth_result_page("Returning to Eventora…", "Completing your Google sign-in.", target_for(access_token=token))


def _legacy_google_start(request: Request, desktop_port: int):
    client_id = settings.google_client_id or "868415687430-7d3bucbgsbecskhmq5pmmsbiiqr9tjms.apps.googleusercontent.com"
    proto = request.headers.get("x-forwarded-proto") or request.url.scheme or "https"
    host = request.headers.get("x-forwarded-host") or request.headers.get("host") or request.url.netloc
    redirect_uri = f"{proto}://{host}/api/auth/google/mobile-callback"
    q = {
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "response_type": "token",
        "scope": "openid email profile",
        "prompt": "select_account",
    }
    if desktop_port:
        q["state"] = f"desktop:{desktop_port}"
    params = urllib.parse.urlencode(q)
    return RedirectResponse(f"https://accounts.google.com/o/oauth2/v2/auth?{params}")


@router.get("/google/mobile-callback", response_class=HTMLResponse)
async def google_mobile_callback():
    if settings.google_client_secret:  # the code flow is active: this old token-relay page is switched off
        raise HTTPException(404, "Not found")
    return r"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Signing in to Eventora…</title>
  <style>
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#09090b;color:#f4f4f5;font-family:-apple-system,Segoe UI,Roboto,sans-serif;text-align:center;padding:24px}
    .card{max-width:340px;width:100%;background:#18181b;border:1px solid #27272a;border-radius:16px;padding:28px 22px}
    h1{font-size:19px;margin:0 0 8px}
    p{font-size:13px;color:#a1a1aa;margin:0 0 18px}
    a.btn{display:inline-block;padding:12px 22px;border-radius:10px;background:#ec4899;color:#fff;text-decoration:none;font-weight:700;font-size:14px}
  </style>
</head>
<body>
  <div class="card">
    <h1 id="title">Returning to Eventora…</h1>
    <p id="msg">Completing your Google Sign-In.</p>
    <a id="btn" class="btn" href="eventora://login">Open Eventora</a>
  </div>
  <script>
    (function () {
      var hash = new URLSearchParams((window.location.hash || '').replace(/^#/, ''));
      var query = new URLSearchParams(window.location.search || '');
      var token = hash.get('access_token') || query.get('access_token');
      var err = hash.get('error') || query.get('error');
      var state = hash.get('state') || query.get('state') || '';
      var dm = /^desktop:(\d{4,5})$/.exec(state);
      var target;
      if (dm) {
        var port = dm[1];
        target = token
          ? 'http://127.0.0.1:' + port + '/__google_cb?access_token=' + encodeURIComponent(token)
          : 'http://127.0.0.1:' + port + '/__google_cb?error=' + encodeURIComponent(err || 'cancelled');
      } else {
        target = token
          ? 'eventora://google-auth?access_token=' + encodeURIComponent(token)
          : 'eventora://google-auth?error=' + encodeURIComponent(err || 'cancelled');
      }
      document.getElementById('btn').href = target;
      if (!token) {
        document.getElementById('title').textContent = 'Sign-in cancelled';
        document.getElementById('msg').textContent = 'Tap below to return to Eventora.';
      }
      window.location.replace(target);
    })();
  </script>
</body>
</html>"""


@router.get("/me")
async def me(user: AuthUser = Depends(require_auth())):
    row = await db.fetchrow("SELECT user_id,name,email,phone,role,email_verified,created_at FROM users WHERE user_id=$1", user.user_id)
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
           RETURNING user_id,name,email,phone,role,email_verified,created_at""",
        user.user_id, body.name, body.phone,
    )


class PasswordBody(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8)


# Forgot password: always answers the same way, so it cannot be used to find out who has an account.
@router.post("/forgot-password")
async def forgot_password(body: ForgotBody, request: Request):
    ip = client_ip(request)
    email = body.email.strip().lower()
    await ratelimit.hit("forgot-ip", ip, 10, 3600)
    if email:
        await ratelimit.hit("forgot-acct", email, 3, 3600)
    row = await db.fetchrow("SELECT user_id, name, email FROM users WHERE lower(email)=$1", email) if email else None
    if row:
        token = secrets.token_urlsafe(32)
        await db.execute("UPDATE password_reset_tokens SET used_at = now() WHERE user_id=$1 AND used_at IS NULL", row["user_id"])
        await db.execute(
            "INSERT INTO password_reset_tokens (token_hash, user_id, expires_at) VALUES ($1,$2, now() + interval '1 hour')",
            _token_hash(token), row["user_id"],
        )
        link = f"{settings.public_web_url.rstrip('/')}/reset-password?token={token}"
        notify(
            row["email"],
            "Reset your Eventora password",
            f"Hi {row['name']},\n\nSomeone asked to reset the password for this Eventora account. Choose a new one here:\n{link}\n\n"
            "This link works for 1 hour and only once. If it was not you, ignore this email and your password stays the same.\n",
        )
    return {"ok": True}


@router.post("/reset-password")
async def reset_password(body: ResetBody, request: Request):
    await ratelimit.hit("reset-ip", client_ip(request), 20, 3600)
    token_hash = _token_hash(body.token)
    row = await db.fetchrow(
        "SELECT user_id FROM password_reset_tokens WHERE token_hash=$1 AND used_at IS NULL AND expires_at > now()", token_hash
    )
    if not row:
        raise HTTPException(400, "This reset link is invalid or has expired. Request a new one.")
    hashed = await asyncio.to_thread(_hash, body.password)
    # one atomic claim of the token, so two parallel requests cannot both use it
    claimed = await db.fetchval(
        "UPDATE password_reset_tokens SET used_at = now() WHERE token_hash=$1 AND used_at IS NULL RETURNING user_id", token_hash
    )
    if not claimed:
        raise HTTPException(400, "This reset link is invalid or has expired. Request a new one.")
    # following the emailed link proves the mailbox is theirs; every older session is signed out
    await db.execute(
        "UPDATE users SET password_hash=$2, password_changed_at=now(), email_verified=TRUE WHERE user_id=$1", claimed, hashed
    )
    await db.execute("UPDATE password_reset_tokens SET used_at = now() WHERE user_id=$1 AND used_at IS NULL", claimed)
    return {"ok": True}


@router.post("/change-password")
async def change_password(body: PasswordBody, user: AuthUser = Depends(require_auth())):
    row = await db.fetchrow("SELECT password_hash FROM users WHERE user_id=$1", user.user_id)
    if not row or not await asyncio.to_thread(_check, body.current_password, row["password_hash"]):
        raise HTTPException(400, "Current password is incorrect")
    await db.execute("UPDATE users SET password_hash=$2 WHERE user_id=$1",
                     user.user_id, await asyncio.to_thread(_hash, body.new_password))
    return {"ok": True}
