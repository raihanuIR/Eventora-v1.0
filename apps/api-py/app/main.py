import asyncio
from contextlib import asynccontextmanager

import socketio
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import db
from .config import settings
from .jobs import expire_holds_loop, reminders_loop
from .routes import admin, ai, auth, bookings, downloads, engagement, events, gate, organizer, payments, roles, staff, tickets, venues
from .sockets import sio


ADMIN_MIGRATION = """-- Admin tools: when a person was last active, suspension, and when an event went on sale.
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS suspended_by INT REFERENCES users(user_id) ON DELETE SET NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;
UPDATE events SET published_at = terms_accepted_at
 WHERE published_at IS NULL AND terms_accepted_at IS NOT NULL AND status IN ('PUBLISHED','COMPLETED');
"""

VENUE_MIGRATION = """-- Venue map: where the venue is and how to get in. Both coordinates are set, or neither.
ALTER TABLE venues ADD COLUMN IF NOT EXISTS latitude NUMERIC(9,6);
ALTER TABLE venues ADD COLUMN IF NOT EXISTS longitude NUMERIC(9,6);
ALTER TABLE venues ADD COLUMN IF NOT EXISTS arrival_notes TEXT;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'venues_lat_chk') THEN
    ALTER TABLE venues ADD CONSTRAINT venues_lat_chk CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'venues_lng_chk') THEN
    ALTER TABLE venues ADD CONSTRAINT venues_lng_chk CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'venues_pair_chk') THEN
    ALTER TABLE venues ADD CONSTRAINT venues_pair_chk CHECK ((latitude IS NULL) = (longitude IS NULL));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'venues_notes_chk') THEN
    ALTER TABLE venues ADD CONSTRAINT venues_notes_chk CHECK (arrival_notes IS NULL OR char_length(arrival_notes) <= 500);
  END IF;
END $$;
"""

ORG_MIGRATION = """-- Organizer home: remember when an event's link was first copied or shared (the "share it" checklist step).
ALTER TABLE events ADD COLUMN IF NOT EXISTS shared_at TIMESTAMPTZ;
"""

SEAT_MIGRATION = """-- Seat map shape: optional aisles (seat numbers after which a gap is drawn) and how much the rows curve toward the stage.
ALTER TABLE seats ADD COLUMN IF NOT EXISTS gap_after INT[];
ALTER TABLE venues ADD COLUMN IF NOT EXISTS seat_curve NUMERIC(3,2) NOT NULL DEFAULT 0;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'venues_curve_chk') THEN
    ALTER TABLE venues ADD CONSTRAINT venues_curve_chk CHECK (seat_curve >= 0 AND seat_curve <= 1);
  END IF;
END $$;
"""

AUTH_MIGRATION = """CREATE TABLE IF NOT EXISTS password_reset_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_password_reset_user ON password_reset_tokens(user_id);
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;
"""

REMINDER_MIGRATION = """DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='events' AND column_name='followup_sent_at') THEN
    ALTER TABLE events ADD COLUMN reminder_sent_at TIMESTAMPTZ, ADD COLUMN followup_sent_at TIMESTAMPTZ;
    UPDATE events SET reminder_sent_at = now()
     WHERE ((event_date + start_time) AT TIME ZONE 'Asia/Dhaka') <= now();
    UPDATE events SET followup_sent_at = now()
     WHERE ((event_date + start_time) AT TIME ZONE 'Asia/Dhaka') + interval '6 hours' <= now();
  END IF;
END $$;
CREATE TABLE IF NOT EXISTS event_notifications (
  event_id INT NOT NULL REFERENCES events(event_id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('reminder','followup')),
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, user_id, kind)
);
CREATE INDEX IF NOT EXISTS idx_event_notifications_sent ON event_notifications(sent_at);

CREATE TABLE IF NOT EXISTS event_sponsors (
  sponsor_id SERIAL PRIMARY KEY,
  event_id INT NOT NULL REFERENCES events(event_id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  tier TEXT NOT NULL DEFAULT 'PARTNER' CHECK (tier IN ('TITLE','GOLD','SILVER','BRONZE','PARTNER')),
  logo_url TEXT,
  link_url TEXT,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_event_sponsors_event ON event_sponsors(event_id);
CREATE TABLE IF NOT EXISTS event_feedback (
  ticket_id INT PRIMARY KEY REFERENCES tickets(ticket_id) ON DELETE CASCADE,
  event_id INT NOT NULL REFERENCES events(event_id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_event_feedback_event ON event_feedback(event_id);
CREATE TABLE IF NOT EXISTS polls (
  poll_id SERIAL PRIMARY KEY,
  event_id INT NOT NULL REFERENCES events(event_id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','CLOSED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_polls_event ON polls(event_id);
CREATE TABLE IF NOT EXISTS poll_options (
  option_id SERIAL PRIMARY KEY,
  poll_id INT NOT NULL REFERENCES polls(poll_id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  position INT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_poll_options_poll ON poll_options(poll_id);
CREATE TABLE IF NOT EXISTS poll_votes (
  poll_id INT NOT NULL REFERENCES polls(poll_id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  option_id INT NOT NULL REFERENCES poll_options(option_id) ON DELETE CASCADE,
  voted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (poll_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_poll_votes_option ON poll_votes(option_id);
CREATE TABLE IF NOT EXISTS questions (
  question_id SERIAL PRIMARY KEY,
  event_id INT NOT NULL REFERENCES events(event_id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  answered BOOLEAN NOT NULL DEFAULT FALSE,
  hidden BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_questions_event ON questions(event_id);
CREATE TABLE IF NOT EXISTS question_upvotes (
  question_id INT NOT NULL REFERENCES questions(question_id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  PRIMARY KEY (question_id, user_id)
);
"""


@asynccontextmanager
async def lifespan(_: FastAPI):
    await db.init()
    await db.execute("ALTER TABLE venues ADD COLUMN IF NOT EXISTS created_by INT REFERENCES users(user_id) ON DELETE SET NULL")
    await db.execute(
        """UPDATE venues
              SET created_by = (SELECT user_id FROM users WHERE role='ADMIN' ORDER BY user_id ASC LIMIT 1)
            WHERE created_by IS NULL"""
    )
    await db.execute("ALTER TABLE events ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ")
    await db.execute(AUTH_MIGRATION)
    await db.execute(ADMIN_MIGRATION)
    await db.execute(VENUE_MIGRATION)
    await db.execute(ORG_MIGRATION)
    await db.execute(SEAT_MIGRATION)
    await db.execute("ALTER TABLE events ADD COLUMN IF NOT EXISTS terms_version TEXT")
    await db.execute("ALTER TABLE payments ADD COLUMN IF NOT EXISTS platform_fee NUMERIC(10,2) NOT NULL DEFAULT 0")
    await db.execute(
        """UPDATE payments
              SET platform_fee = ROUND(amount * CASE WHEN COALESCE(method,'') LIKE 'BOX_OFFICE_%' THEN $1::numeric ELSE $2::numeric END, 2)
            WHERE status='SUCCESS' AND platform_fee = 0 AND amount > 0""",
        settings.box_office_commission_rate,
        settings.online_commission_rate,
    )
    await db.execute(
        """CREATE TABLE IF NOT EXISTS payouts (
             payout_id SERIAL PRIMARY KEY,
             organizer_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
             amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
             method TEXT NOT NULL DEFAULT 'BANK',
             reference TEXT NOT NULL DEFAULT '',
             note TEXT NOT NULL DEFAULT '',
             recorded_by INT REFERENCES users(user_id) ON DELETE SET NULL,
             created_at TIMESTAMPTZ NOT NULL DEFAULT now()
           )"""
    )
    # Same migrations as schema.sql, so a plain `uvicorn` start also works on an older database.
    for stmt in (
        "ALTER TABLE payments ADD COLUMN IF NOT EXISTS refunded_at TIMESTAMPTZ",
        "ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_status_check",
        "ALTER TABLE payments ADD CONSTRAINT payments_status_check CHECK (status IN ('INITIATED','SUCCESS','FAILED','REFUNDED'))",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE booking_items ADD COLUMN IF NOT EXISTS attendee_name TEXT",
        "ALTER TABLE tickets ADD COLUMN IF NOT EXISTS attendee_name TEXT",
        """CREATE TABLE IF NOT EXISTS email_verification_tokens (
             token_hash TEXT PRIMARY KEY,
             user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
             expires_at TIMESTAMPTZ NOT NULL,
             used_at TIMESTAMPTZ,
             created_at TIMESTAMPTZ NOT NULL DEFAULT now()
           )""",
    ):
        await db.execute(stmt)
    await db.execute(REMINDER_MIGRATION)
    if settings.admin_email:
        # Only a VERIFIED account may be promoted, so nobody can claim the admin email by registering with it.
        await db.execute(
            "UPDATE users SET role='ADMIN' WHERE lower(email)=lower($1) AND role <> 'ADMIN' AND email_verified",
            settings.admin_email,
        )
    tasks = [asyncio.create_task(expire_holds_loop()), asyncio.create_task(reminders_loop())]
    print(f"API ready (payments: {settings.payment_provider})")
    try:
        yield
    finally:
        for t in tasks:
            t.cancel()
        await db.close()


app = FastAPI(title="Eventora API", version="0.1.0", lifespan=lifespan)
# Auth uses bearer tokens (no cookies), so a wildcard origin is safe by default; set CORS_ORIGINS=a,b to restrict it.
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_methods=["*"], allow_headers=["*"])


# The client expects errors as {"error": "message"} (same as the Node API).
@app.exception_handler(HTTPException)
async def http_error(_: Request, exc: HTTPException):
    return JSONResponse(status_code=exc.status_code, content={"error": exc.detail}, headers=exc.headers)


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError):
    field_errors: dict[str, list[str]] = {}
    for err in exc.errors():
        field_errors.setdefault(str(err["loc"][-1]), []).append(err["msg"])
    return JSONResponse(status_code=400, content={"error": {"fieldErrors": field_errors, "formErrors": []}})


@app.exception_handler(Exception)
async def unhandled(_: Request, exc: Exception):
    print("unhandled error:", repr(exc))
    return JSONResponse(status_code=500, content={"error": "Internal server error"})


@app.get("/api/health")
async def health():
    return {"ok": True}


for module in (auth, events, venues, bookings, payments, tickets, roles, organizer, staff, admin, ai, engagement, downloads, gate):
    app.include_router(module.router)

# Run this one: it serves the REST API and Socket.IO on the same port.
asgi = socketio.ASGIApp(sio, other_asgi_app=app)
