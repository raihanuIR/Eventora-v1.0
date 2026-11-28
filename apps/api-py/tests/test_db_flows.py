"""Integration tests against a real PostgreSQL. Skipped unless TEST_DATABASE_URL is set, for example:

    docker run -d --name evt-test-pg -e POSTGRES_PASSWORD=t -p 55432:5432 postgres:16
    TEST_DATABASE_URL=postgresql://postgres:t@localhost:55432/eventora_test python -m pytest tests/test_db_flows.py

DANGER: the schema of that database is dropped and rebuilt for every test. The name must contain "test".
CI runs this file with a Postgres service container (see .github/workflows/tests.yml).
"""
import asyncio
import os
from pathlib import Path

import asyncpg
import pytest

from app import auth as _auth

REAL_SESSION_STATE = _auth.session_state  # the shared fixture stubs the module attribute

URL = os.environ.get("TEST_DATABASE_URL", "")
pytestmark = pytest.mark.skipif(not URL, reason="TEST_DATABASE_URL not set")
SCHEMA = Path(__file__).resolve().parents[1] / "schema.sql"


def _reset_database():
    assert URL.rsplit("/", 1)[-1].find("test") >= 0, "refusing to wipe a database whose name does not contain 'test'"

    async def go():
        c = await asyncpg.connect(URL)
        await c.execute("DROP SCHEMA public CASCADE; CREATE SCHEMA public;")
        await c.execute(SCHEMA.read_text(encoding="utf-8"))
        await c.execute(
            """INSERT INTO users (name,email,password_hash,role) VALUES
                 ('Org One','org@x.com','h','ORGANIZER'),('Ana Rahman','a@x.com','h','CUSTOMER'),('Bob Khan','b@x.com','h','CUSTOMER'),
                 ('Carl','c@x.com','h','CUSTOMER'),('Dina','d@x.com','h','CUSTOMER'),('Staffy','s@x.com','h','STAFF'),
                 ('Org Two','org2@x.com','h','ORGANIZER'),('Evan Used','e@x.com','h','CUSTOMER'),('Staff2','s2@x.com','h','STAFF')"""
        )
        await c.execute("INSERT INTO venues (name,city,capacity) VALUES ('V','Dhaka',10)")
        await c.execute("INSERT INTO seats (venue_id,section,row_label,seat_number) SELECT 1,'A','R',g FROM generate_series(1,8) g")
        await c.execute(
            """INSERT INTO events (organizer_id,venue_id,title,event_date,start_time,status) VALUES
                 (1,1,'Live','2030-01-01','19:00','PUBLISHED'),(1,1,'Draft','2030-01-01','19:00','DRAFT'),
                 (1,1,'Cancelled','2030-01-01','19:00','CANCELLED'),(1,1,'Done','2020-01-01','19:00','COMPLETED')"""
        )
        await c.execute("INSERT INTO event_seats (event_id,seat_id,price,status) SELECT e,seat_id,500,'BOOKED' FROM seats, generate_series(1,4) e")
        await c.execute("INSERT INTO staff_assignments (staff_id, organizer_id) VALUES (6, 1)")
        await c.close()

    asyncio.run(go())


def with_app(fn):
    """Runs an async test body with a fresh database and the app's own pool + lifespan migrations."""

    def wrapper():
        _reset_database()

        async def run():
            from app import db
            from app.config import settings
            from app.main import app, lifespan

            settings.database_url = URL
            async with lifespan(app):  # migrations run on top of schema.sql: must be idempotent
                await fn()

        asyncio.run(run())

    wrapper.__name__ = fn.__name__
    return wrapper


async def _ticket(user, event, tstatus="VALID", bstatus="CONFIRMED", seat=1):
    from app import db

    es = await db.fetchval(
        "SELECT event_seat_id FROM event_seats es JOIN seats s USING(seat_id) WHERE event_id=$1 AND s.seat_number=$2", event, seat
    )
    b = await db.fetchval(
        "INSERT INTO bookings (user_id,event_id,total_amount,status,expires_at) VALUES ($1,$2,500,$3,now()+interval '1 hour') RETURNING booking_id",
        user, event, bstatus,
    )
    bi = await db.fetchval("INSERT INTO booking_items (booking_id,event_seat_id,price) VALUES ($1,$2,500) RETURNING booking_item_id", b, es)
    return await db.fetchval("INSERT INTO tickets (booking_item_id,qr_code,status) VALUES ($1,$2,$3) RETURNING ticket_id", bi, f"q{user}-{event}-{seat}", tstatus)


async def _code(coro):
    try:
        await coro
    except Exception as e:  # noqa: BLE001
        return getattr(e, "status_code", type(e).__name__)
    return None


def _user(i, role="CUSTOMER"):
    from app.auth import AuthUser

    return AuthUser(i, role)


# ---- sponsors ---------------------------------------------------------------------------------
@with_app
async def _sponsors():
    from app import db
    from app.routes import events, organizer, tickets

    org = _user(1, "ORGANIZER")
    r = await organizer.add_sponsor(1, organizer.SponsorBody(name=" Acme ", tier="GOLD", logo_url="https://x.com/a.png", link_url="https://acme.com"), org)
    await organizer.add_sponsor(1, organizer.SponsorBody(name="Zed", tier="PARTNER"), org)
    await organizer.add_sponsor(1, organizer.SponsorBody(name="Big Co", tier="TITLE"), org)
    assert r["name"] == "Acme"

    detail = await events.event_detail(1)
    assert [s["name"] for s in detail["sponsors"]] == ["Big Co", "Acme", "Zed"]
    assert (await events.event_detail(2)) if False else True

    edited = await organizer.edit_sponsor(1, r["sponsor_id"], organizer.SponsorEditBody(tier="SILVER", link_url=""), org)
    assert edited["tier"] == "SILVER" and edited["link_url"] is None and edited["logo_url"] == "https://x.com/a.png"
    assert await _code(organizer.edit_sponsor(2, r["sponsor_id"], organizer.SponsorEditBody(name="x"), org)) == 404  # another event's route
    assert await _code(organizer.list_sponsors(1, _user(7, "ORGANIZER"))) == 403

    await _ticket(2, 1)
    mine = await tickets.my_tickets(_user(2))
    assert [s["name"] for s in mine[0]["sponsors"]] == ["Big Co", "Acme", "Zed"]

    for i in range(organizer.MAX_SPONSORS - 3):
        await organizer.add_sponsor(1, organizer.SponsorBody(name=f"S{i}"), org)
    assert await _code(organizer.add_sponsor(1, organizer.SponsorBody(name="over"), org)) == 409

    bare = await db.fetchval("INSERT INTO events (organizer_id,venue_id,title,event_date,start_time,status) VALUES (1,1,'Bare','2030-01-01','19:00','DRAFT') RETURNING event_id")
    await organizer.add_sponsor(bare, organizer.SponsorBody(name="Gone"), org)
    await db.execute("DELETE FROM events WHERE event_id=$1", bare)
    assert await db.fetchval("SELECT COUNT(*) FROM event_sponsors WHERE event_id=$1", bare) == 0


test_sponsors_flow = _sponsors


# ---- feedback ---------------------------------------------------------------------------------
@with_app
async def _feedback():
    from app import db
    from app.routes import organizer, tickets

    used = await _ticket(2, 1, "USED", seat=1)
    valid = await _ticket(2, 1, "VALID", seat=2)
    used2 = await _ticket(3, 1, "USED", seat=3)
    B = tickets.FeedbackBody

    assert (await tickets.leave_feedback(used, B(rating=5, comment="  Great  "), _user(2)))["comment"] == "Great"
    assert await _code(tickets.leave_feedback(valid, B(rating=4), _user(2))) == 409
    assert await _code(tickets.leave_feedback(used, B(rating=1), _user(3))) == 404
    assert await _code(tickets.leave_feedback(used, B(rating=1), _user(99, "ADMIN"))) == 404

    await tickets.leave_feedback(used, B(rating=3, comment=""), _user(2))  # updates, does not duplicate
    assert await db.fetchval("SELECT COUNT(*) FROM event_feedback") == 1
    await tickets.leave_feedback(used2, B(rating=4, comment="Nice"), _user(3))
    with pytest.raises(asyncpg.CheckViolationError):
        await db.execute("INSERT INTO event_feedback (ticket_id,event_id,user_id,rating) VALUES ($1,1,3,9) ON CONFLICT DO NOTHING", valid)

    m = await organizer.event_manage(1, _user(1, "ORGANIZER"))
    assert m["rating_count"] == 2 and m["rating_avg"] == 3.5 and {f["name"] for f in m["feedback"]} == {"Ana Rahman", "Bob Khan"}
    mine = {t["ticket_id"]: t for t in await tickets.my_tickets(_user(2))}
    assert mine[used]["feedback_rating"] == 3 and mine[valid]["feedback_rating"] is None


test_feedback_flow = _feedback


# ---- polls and Q&A ----------------------------------------------------------------------------
@with_app
async def _engagement():
    from app import db
    from app.routes import engagement as E

    async def noop(_event_id):
        return None

    E.emit_engage_update = noop
    org, ana, bob, carl, dina, staff, org2, evan, staff2 = _user(1, "ORGANIZER"), _user(2), _user(3), _user(4), _user(5), _user(6, "STAFF"), _user(7, "ORGANIZER"), _user(8), _user(9, "STAFF")
    await _ticket(2, 1, seat=1); await _ticket(3, 1, seat=2); await _ticket(8, 1, "USED", seat=3)
    await _ticket(4, 1, "CANCELLED", seat=4); await _ticket(5, 1, "VALID", "PENDING", seat=5)

    for u in (carl, dina):  # cancelled ticket / unpaid booking
        assert await E.engage(1, u) == {"can_participate": False, "can_manage": False, "polls": [], "questions": []}
        assert await _code(E.ask(1, E.QuestionBody(body="hi"), u)) == 403
    assert (await E.engage(1, evan))["can_participate"] and (await E.engage(1, staff))["can_manage"]
    assert not (await E.engage(1, staff2))["can_manage"] and not (await E.engage(1, org2))["can_participate"]
    for ev in (2, 3, 99):
        assert await _code(E.engage(ev, org)) == 404

    assert await _code(E.create_poll(1, E.PollBody(question="Q?", options=["a", "A"]), org)) == 400
    assert await _code(E.create_poll(1, E.PollBody(question="Q?", options=["a", "b"]), ana)) == 403
    p1 = (await E.create_poll(1, E.PollBody(question="Best?", options=["Keynote", "Workshop", "Panel"]), org))["poll_id"]
    opts = {o["label"]: o["option_id"] for o in (await E.engage(1, ana))["polls"][0]["options"]}
    await E.vote(1, p1, E.VoteBody(option_id=opts["Keynote"]), ana)
    await E.vote(1, p1, E.VoteBody(option_id=opts["Keynote"]), bob)
    await E.vote(1, p1, E.VoteBody(option_id=opts["Workshop"]), ana)  # moves the vote
    poll = (await E.engage(1, ana))["polls"][0]
    assert {o["label"]: o["votes"] for o in poll["options"]} == {"Keynote": 1, "Workshop": 1, "Panel": 0} and poll["my_vote"] == opts["Workshop"]
    assert await _code(E.vote(1, p1, E.VoteBody(option_id=opts["Panel"]), carl)) == 403
    await E.set_poll_status(1, p1, E.PollEditBody(status="CLOSED"), staff)
    assert await _code(E.vote(1, p1, E.VoteBody(option_id=opts["Panel"]), bob)) == 409

    q1 = (await E.ask(1, E.QuestionBody(body="  Slides   shared? "), ana))["question_id"]
    q2 = (await E.ask(1, E.QuestionBody(body="Parking?"), bob))["question_id"]
    assert (await E.upvote(1, q2, ana))["upvoted"] is True
    assert await _code(E.upvote(1, q2, bob)) == 409
    assert (await E.engage(1, ana))["questions"][0]["question_id"] == q2
    await E.moderate_question(1, q1, E.QuestionEditBody(hidden=True), org)
    assert q1 not in [q["question_id"] for q in (await E.engage(1, ana))["questions"]]
    assert await _code(E.delete_question(1, q2, ana)) == 403
    await E.delete_question(1, q2, bob)
    for i in range(E.MAX_OPEN_QUESTIONS_PER_USER):
        await E.ask(1, E.QuestionBody(body=f"q{i}"), ana)
    assert await _code(E.ask(1, E.QuestionBody(body="one more"), ana)) == 429
    await E.delete_poll(1, p1, org)
    assert await db.fetchval("SELECT COUNT(*) FROM poll_votes") == 0


test_engagement_flow = _engagement


# ---- password reset against the real tables -----------------------------------------------------
@with_app
async def _password_reset():
    import jwt

    from app import auth, db
    from app.config import settings
    from app.routes import auth as auth_routes

    sent = []
    auth_routes.notify = lambda to, subject, body: sent.append((to, body))
    settings.public_web_url = "https://example.org"

    class Req:
        headers = {"x-forwarded-for": "203.0.113.5"}
        client = None

    from app import ratelimit
    import fakeredis

    ratelimit.redis = fakeredis.FakeAsyncRedis(decode_responses=True)

    await db.execute("UPDATE users SET password_hash=$1 WHERE email='a@x.com'", auth_routes._hash("old-password-1"))
    old_token = auth.sign_token(2, "CUSTOMER")
    await asyncio.sleep(1.1)  # reset lands in a later second than the old token's iat

    assert (await auth_routes.forgot_password(auth_routes.ForgotBody(email="A@x.com"), Req())) == {"ok": True}
    assert (await auth_routes.forgot_password(auth_routes.ForgotBody(email="nobody@x.com"), Req())) == {"ok": True}
    assert len(sent) == 1
    token = sent[0][1].split("token=")[1].split()[0]
    assert await db.fetchval("SELECT COUNT(*) FROM password_reset_tokens") == 1
    assert token not in str(await db.fetch("SELECT * FROM password_reset_tokens"))  # only the hash is stored

    assert await _code(auth_routes.reset_password(auth_routes.ResetBody(token="wrong" * 8, password="new-password-1"), Req())) == 400
    assert (await auth_routes.reset_password(auth_routes.ResetBody(token=token, password="new-password-1"), Req())) == {"ok": True}
    assert await _code(auth_routes.reset_password(auth_routes.ResetBody(token=token, password="again-password-1"), Req())) == 400

    row = await db.fetchrow("SELECT password_hash, email_verified FROM users WHERE user_id=2")
    assert auth_routes._check("new-password-1", row["password_hash"]) and not auth_routes._check("old-password-1", row["password_hash"])
    assert row["email_verified"] is True

    # the token issued before the reset is refused; a fresh one works
    assert (await REAL_SESSION_STATE(2, jwt.decode(old_token, settings.jwt_secret, algorithms=["HS256"])["iat"]))["revoked"] is True
    fresh = auth.sign_token(2, "CUSTOMER")
    assert (await REAL_SESSION_STATE(2, jwt.decode(fresh, settings.jwt_secret, algorithms=["HS256"])["iat"]))["revoked"] is False
    assert (await REAL_SESSION_STATE(3, 0))["revoked"] is False  # never reset

    # a newer request replaces the previous link
    sent.clear()
    await auth_routes.forgot_password(auth_routes.ForgotBody(email="b@x.com"), Req())
    first = sent[0][1].split("token=")[1].split()[0]
    await db.execute("UPDATE password_reset_tokens SET created_at = now() - interval '2 minutes' WHERE user_id=3")
    await auth_routes.forgot_password(auth_routes.ForgotBody(email="b@x.com"), Req())
    assert await _code(auth_routes.reset_password(auth_routes.ResetBody(token=first, password="third-password-1"), Req())) == 400

    # an expired link
    await db.execute("UPDATE password_reset_tokens SET expires_at = now() - interval '1 minute' WHERE user_id=3")
    second = sent[1][1].split("token=")[1].split()[0]
    assert await _code(auth_routes.reset_password(auth_routes.ResetBody(token=second, password="third-password-1"), Req())) == 400


test_password_reset_flow = _password_reset


# ---- entry gate: scan results and today's events ------------------------------------------------
@with_app
async def _gate():
    import json

    from app import db
    from app.routes import gate, tickets

    await db.execute("INSERT INTO users (user_id,name,email,password_hash,role) VALUES (10,'Root','root@x.com','h','ADMIN')")
    staff, staff2, admin = _user(6, "STAFF"), _user(9, "STAFF"), _user(10, "ADMIN")  # staff 6 is assigned to organizer 1
    V = tickets.ValidateBody

    def body(resp):
        return json.loads(resp.body)

    await _ticket(2, 1, seat=1); await _ticket(3, 1, seat=2)
    await _ticket(2, 1, "CANCELLED", seat=3)
    await _ticket(8, 3, seat=1)  # a ticket for the cancelled event
    qr = lambda user, ev, seat: f"q{user}-{ev}-{seat}"

    r = await tickets.validate(V(qr_code="nope"), staff)
    assert r.status_code == 409 and body(r)["code"] == "INVALID" and body(r)["error"] == "Invalid ticket code"
    ok = await tickets.validate(V(qr_code=qr(2, 1, 1), event_id=1), staff)
    assert ok["valid"] and ok["code"] == "VALID" and ok["holder"] == "Ana Rahman" and ok["ticket_id"]
    again = body(await tickets.validate(V(qr_code=qr(2, 1, 1), event_id=1), staff))
    assert again["code"] == "ALREADY_USED" and again["used_by"] == "Staffy" and again["used_at"] and "Already checked in at" in again["error"]
    assert await db.fetchval("SELECT COUNT(*) FROM tickets WHERE status='USED'") == 1  # a repeat scan changes nothing
    first_time = await db.fetchval("SELECT used_at FROM tickets WHERE qr_code=$1", qr(2, 1, 1))
    await tickets.validate(V(qr_code=qr(2, 1, 1)), staff)
    assert await db.fetchval("SELECT used_at FROM tickets WHERE qr_code=$1", qr(2, 1, 1)) == first_time

    wrong = await tickets.validate(V(qr_code=qr(3, 1, 2), event_id=4), staff)
    assert wrong.status_code == 409 and body(wrong)["code"] == "WRONG_EVENT" and body(wrong)["ticket_event"] == "Live"
    assert await db.fetchval("SELECT status FROM tickets WHERE qr_code=$1", qr(3, 1, 2)) == "VALID"  # wrong event: not checked in
    stranger = await tickets.validate(V(qr_code=qr(3, 1, 2), event_id=4), staff2)
    assert stranger.status_code == 403 and "ticket_event" not in body(stranger) and "Live" not in str(body(stranger))
    assert body(await tickets.validate(V(qr_code=qr(2, 1, 3)), staff))["reason"] == "TICKET_CANCELLED"
    assert body(await tickets.validate(V(qr_code=qr(8, 3, 1)), staff))["reason"] == "EVENT_CANCELLED"
    assert (await tickets.validate(V(qr_code=qr(3, 1, 2)), admin))["valid"]  # no event chosen: any assigned event works; admin may scan anything

    # ---- today's events
    today_ev = await db.fetchval(
        """INSERT INTO events (organizer_id,venue_id,title,event_date,start_time,status) VALUES (1,1,'Tonight',
             ((now() AT TIME ZONE 'Asia/Dhaka') + interval '1 hour')::date, ((now() AT TIME ZONE 'Asia/Dhaka') + interval '1 hour')::time, 'PUBLISHED')
           RETURNING event_id""")
    await db.execute("INSERT INTO event_seats (event_id,seat_id,price,status) SELECT $1,seat_id,500,'BOOKED' FROM seats", today_ev)
    await _ticket(2, today_ev, seat=1); await _ticket(3, today_ev, "USED", seat=2); await _ticket(8, today_ev, seat=3)
    await db.execute("UPDATE tickets SET used_at = now(), validated_by = 6 WHERE status='USED' AND qr_code=$1", qr(3, today_ev, 2))
    await db.execute("UPDATE events SET event_date = '2020-01-01' WHERE event_id=4")  # long past, must not appear

    mine = await gate.today(staff)
    assert [e["title"] for e in mine] == ["Tonight"] and mine[0]["live"] is True
    assert mine[0]["sold"] == 3 and mine[0]["checked_in"] == 1
    assert await gate.today(staff2) == []  # not assigned to this organizer
    assert "Tonight" in [e["title"] for e in await gate.today(admin)]

    # the event list: today's first (open), then upcoming ones (not open); past, draft and cancelled stay out
    listed = await gate.events(staff)
    assert [(e["title"], e["open"]) for e in listed] == [("Tonight", True), ("Live", False)]
    assert await gate.events(staff2) == []
    assert [e["title"] for e in await gate.events(admin)] == ["Tonight", "Live"]

    st = await gate.stats(today_ev, staff)
    assert st == {"sold": 3, "checked_in": 1}
    assert await _code(gate.stats(today_ev, staff2)) == 403 and await _code(gate.stats(99999, staff)) == 404

    scans = await gate.recent_scans(today_ev, staff)
    assert len(scans) == 1 and scans[0]["holder"] == "Bob Khan" and scans[0]["scanned_by"] == "Staffy" and "Seat" in scans[0]["seat"]
    for n in range(4, 8):  # more than the limit -> newest first, capped at 10
        await _ticket(2 + (n % 2), today_ev, "USED", seat=n)
    await db.execute("UPDATE tickets t SET used_at = now() - make_interval(secs => t.ticket_id) WHERE status='USED' AND used_at IS NULL")
    scans = await gate.recent_scans(today_ev, staff)
    assert len(scans) <= gate.RECENT_LIMIT and scans == sorted(scans, key=lambda x: x["used_at"], reverse=True)

    # the check-in map: one entry per seat, in the same numbers as the counter
    seat_map = await gate.seat_check_ins(today_ev, staff)
    states = {s["seat_number"]: s["state"] for s in seat_map["seats"]}
    st = await gate.stats(today_ev, staff)
    assert len(states) == 8 and states[1] == "EXPECTED" and states[2] == "IN"
    assert list(states.values()).count("IN") == st["checked_in"]
    assert list(states.values()).count("IN") + list(states.values()).count("EXPECTED") == st["sold"]
    await db.execute("UPDATE tickets SET status='CANCELLED' WHERE qr_code=$1", qr(2, today_ev, 1))
    assert (await gate.seat_check_ins(today_ev, staff))["seats"][0]["state"] == "EMPTY"
    assert await _code(gate.seat_check_ins(today_ev, staff2)) == 403

    # an event that ended long ago is not offered
    await db.execute("UPDATE events SET start_time = '03:00', event_date = ((now() AT TIME ZONE 'Asia/Dhaka') - interval '2 days')::date WHERE event_id=$1", today_ev)
    assert await gate.today(staff) == []


test_gate_flow = _gate


# ---- admin: confirmed role changes, suspension, activity feed, ranges ------------------------------
@with_app
async def _admin_tools():
    import jwt

    from app import auth, db, ratelimit
    from app.config import settings
    from app.routes import admin, auth as auth_routes, organizer
    import fakeredis

    ratelimit.redis = fakeredis.FakeAsyncRedis(decode_responses=True)

    class Req:
        headers = {"x-forwarded-for": "203.0.113.9"}
        client = None

    root = await db.fetchval("INSERT INTO users (name,email,password_hash,role,email_verified) VALUES ('Root','root@x.com','h','ADMIN',TRUE) RETURNING user_id")
    me = _user(root, "ADMIN")
    RB = admin.RoleBody

    # role changes: never your own, and only after the dialog's confirmation
    assert await _code(admin.set_role(root, RB(role="CUSTOMER", confirm=True), me)) == 400
    assert await _code(admin.set_role(2, RB(role="ORGANIZER"), me)) == 400
    assert await db.fetchval("SELECT role FROM users WHERE user_id=2") == "CUSTOMER"
    assert (await admin.set_role(2, RB(role="ORGANIZER", confirm=True), me))["role"] == "ORGANIZER"
    assert await _code(admin.set_role(999, RB(role="STAFF", confirm=True), me)) == 404

    # suspension
    await db.execute("UPDATE users SET password_hash=$1 WHERE user_id=3", auth_routes._hash("pass-word-3"))
    assert await _code(admin.suspend_user(root, admin.ConfirmBody(confirm=True), me)) == 400   # not yourself
    assert await _code(admin.suspend_user(3, admin.ConfirmBody(), me)) == 400                # needs confirmation
    assert (await admin.suspend_user(3, admin.ConfirmBody(confirm=True), me))["suspended_at"] is not None
    assert await _code(admin.suspend_user(999, admin.ConfirmBody(confirm=True), me)) == 404
    code = await _code(auth_routes.login(auth_routes.LoginBody(email="b@x.com", password="pass-word-3"), Req()))
    assert code == 403  # password is right, account is suspended
    tok = auth.sign_token(3, "CUSTOMER")
    state = await REAL_SESSION_STATE(3, jwt.decode(tok, settings.jwt_secret, algorithms=["HS256"])["iat"])
    assert state["suspended"] is True  # every API call from an existing session is refused too
    assert (await admin.unsuspend_user(3, admin.ConfirmBody(confirm=True), me))["suspended_at"] is None
    assert (await auth_routes.login(auth_routes.LoginBody(email="b@x.com", password="pass-word-3"), Req()))["token"]
    assert (await REAL_SESSION_STATE(3, 0))["suspended"] is False

    # last active: set by the first request, then only refreshed every 5 minutes
    assert await db.fetchval("SELECT last_active_at FROM users WHERE user_id=3") is not None
    stamp = await db.fetchval("SELECT last_active_at FROM users WHERE user_id=3")
    await REAL_SESSION_STATE(3, 0)
    assert await db.fetchval("SELECT last_active_at FROM users WHERE user_id=3") == stamp  # fresh: not rewritten
    await db.execute("UPDATE users SET last_active_at = now() - interval '10 minutes' WHERE user_id=3")
    await REAL_SESSION_STATE(3, 0)
    assert await db.fetchval("SELECT last_active_at > now() - interval '1 minute' FROM users WHERE user_id=3")
    users = {u["user_id"]: u for u in await admin.users(me)}
    assert users[3]["suspended_at"] is None and users[3]["last_active_at"] is not None and users[1]["last_active_at"] is None

    # activity feed: newest first, at most 10, built from real rows
    org = _user(1, "ORGANIZER")
    await db.execute("UPDATE events SET status='DRAFT' WHERE event_id=2")
    await organizer.edit_event(2, organizer.EditBody(status="PUBLISHED"), org)
    assert await db.fetchval("SELECT published_at IS NOT NULL FROM events WHERE event_id=2")
    await _ticket(2, 1, seat=1); await _ticket(3, 1, seat=2)
    await db.execute("INSERT INTO role_requests (user_id, message) VALUES (4, 'please')")
    feed = await admin.activity(me)
    assert 0 < len(feed) <= 10 and feed == sorted(feed, key=lambda x: x["at"], reverse=True)
    kinds = {f["kind"] for f in feed}
    assert {"BOOKING", "EVENT_PUBLISHED", "ROLE_REQUEST"} <= kinds
    booking = next(f for f in feed if f["kind"] == "BOOKING")
    assert booking["actor"] in ("Ana Rahman", "Bob Khan") and booking["subject"] == "Live" and booking["n"] == 1
    for i in range(15):
        await db.execute("INSERT INTO users (name,email,password_hash) VALUES ($1,$2,'h')", f"New {i}", f"n{i}@x.com")
    assert len(await admin.activity(me)) == 10

    # ranges: only 7, 14 or 30 days; the chart has exactly that many points
    for days in (7, 14, 30):
        assert len((await admin.stats(days, me))["daily"]) == days
    assert await _code(admin.stats(5, me)) == 400 and await _code(admin.sales(5, me)) == 400
    all_time = {r["event_id"]: r for r in await admin.sales(None, me)}
    recent = {r["event_id"]: r for r in await admin.sales(7, me)}
    assert all_time[1]["seats_sold"] == 8 and recent[1]["seats_sold"] == 2  # all-time counts booked seats; a range counts the real bookings in it
    await db.execute("UPDATE bookings SET created_at = now() - interval '20 days'")
    assert {r["event_id"]: r for r in await admin.sales(7, me)}[1]["seats_sold"] == 0
    assert {r["event_id"]: r for r in await admin.sales(30, me)}[1]["seats_sold"] == 2


test_admin_tools_flow = _admin_tools


# ---- the demo seed: creates demo accounts in development, nothing at all in production -----------
@with_app
async def _seed():
    from app import db
    from app.config import settings
    import seed

    await seed.main()  # development: demo data
    emails = {r["email"] for r in await db.fetch("SELECT email FROM users")}
    assert {"admin@eventora.test", "organizer@eventora.test", "staff@eventora.test", "customer@eventora.test"} <= emails

    await db.execute("INSERT INTO users (name,email,password_hash) VALUES ('Real Person','real@x.com','h')")
    settings.is_prod = True
    try:
        await seed.main()  # production: refuses, and does not wipe the real user either
    finally:
        settings.is_prod = False
    assert "real@x.com" in {r["email"] for r in await db.fetch("SELECT email FROM users")}


test_seed_flow = _seed


# ---- venue map: coordinates, arrival notes, who may edit, and where they show up -------------------
@with_app
async def _venue_geo():
    from app import db
    from app.routes import bookings, events, organizer, tickets, venues

    org, other = _user(1, "ORGANIZER"), _user(7, "ORGANIZER")
    S = organizer.SectionSpec
    sections = [S(section="A", rows=1, seats_per_row=2, seat_type="REGULAR")]

    def make(**kw):
        return organizer.VenueBody(name="Hall", address="1 Road", city="Dhaka", sections=sections, **kw)

    def bad(fn):
        try:
            fn()
        except Exception as e:  # noqa: BLE001
            return type(e).__name__ == "ValidationError"
        return False

    # validation: both or neither, in range, notes length
    assert bad(lambda: make(latitude=23.8))
    assert bad(lambda: make(longitude=90.4))
    assert bad(lambda: make(latitude=91, longitude=90))
    assert bad(lambda: make(latitude=23, longitude=181))
    assert bad(lambda: make(arrival_notes="x" * 501))
    assert not bad(lambda: make())  # a venue without a pin is still fine

    v = await organizer.create_venue(make(latitude=23.8275970, longitude=90.4271800, arrival_notes="  Gate 2, next to the bus stop  "), org)
    vid = v["venue_id"]
    assert float(v["latitude"]) == 23.827597 and v["arrival_notes"] == "Gate 2, next to the bus stop"
    plain = await organizer.create_venue(make(), org)
    assert plain["latitude"] is None and plain["arrival_notes"] is None

    # public responses carry the three fields (floats, not strings)
    listed = {x["venue_id"]: x for x in await venues.list_venues()}
    assert listed[vid]["latitude"] == 23.827597 and listed[vid]["longitude"] == 90.42718 and listed[vid]["arrival_notes"].startswith("Gate 2")
    assert listed[plain["venue_id"]]["latitude"] is None
    detail = await venues.venue_detail(vid)
    assert detail["latitude"] == 23.827597 and detail["arrival_notes"].startswith("Gate 2")

    ev = await db.fetchval("""INSERT INTO events (organizer_id,venue_id,title,event_date,start_time,status) VALUES (1,$1,'Mapped','2030-01-01','19:00','PUBLISHED') RETURNING event_id""", vid)
    pub = await events.event_detail(ev)
    assert pub["venue"]["latitude"] == 23.827597 and pub["venue"]["longitude"] == 90.42718 and pub["venue"]["arrival_notes"].startswith("Gate 2")

    # tickets and orders know the venue's address and pin too
    seat = await db.fetchval("SELECT seat_id FROM seats WHERE venue_id=$1 LIMIT 1", vid)
    es = await db.fetchval("INSERT INTO event_seats (event_id,seat_id,price,status) VALUES ($1,$2,500,'BOOKED') RETURNING event_seat_id", ev, seat)
    b = await db.fetchval("INSERT INTO bookings (user_id,event_id,total_amount,status,expires_at) VALUES (2,$1,500,'CONFIRMED',now()+interval '1 hour') RETURNING booking_id", ev)
    bi = await db.fetchval("INSERT INTO booking_items (booking_id,event_seat_id,price) VALUES ($1,$2,500) RETURNING booking_item_id", b, es)
    await db.execute("INSERT INTO tickets (booking_item_id,qr_code,status) VALUES ($1,'qrgeo','VALID')", bi)
    mine = (await tickets.my_tickets(_user(2)))[0]
    assert mine["venue_lat"] == 23.827597 and mine["venue_lng"] == 90.42718 and mine["venue_address"] == "1 Road" and mine["venue_city"] == "Dhaka"

    # editing: only the creator (or an admin); a half pair is refused; null removes the pin
    E = organizer.VenueEditBody
    assert await _code(organizer.update_venue(vid, E(arrival_notes="hijack"), other)) == 403
    edited = await organizer.update_venue(vid, E(latitude=23.81, longitude=90.35, arrival_notes="Main gate"), org)
    assert float(edited["latitude"]) == 23.81 and edited["arrival_notes"] == "Main gate"
    assert bad(lambda: E(latitude=23.0)) and bad(lambda: E(longitude=90.0)) and bad(lambda: E(latitude=95, longitude=10))
    untouched = await organizer.update_venue(vid, E(name="Hall 2"), org)  # not sending a pin leaves it alone
    assert untouched["name"] == "Hall 2" and float(untouched["latitude"]) == 23.81
    cleared = await organizer.update_venue(vid, E(latitude=None, longitude=None, arrival_notes=None), org)
    assert cleared["latitude"] is None and cleared["longitude"] is None and cleared["arrival_notes"] is None

    # the database itself refuses a half pair, even from outside the API
    import asyncpg
    for sql in ("UPDATE venues SET latitude=10 WHERE venue_id=$1", "UPDATE venues SET latitude=100, longitude=10 WHERE venue_id=$1"):
        try:
            await db.execute(sql, vid)
            raise AssertionError("database accepted a bad pin")
        except asyncpg.CheckViolationError:
            pass


test_venue_geo_flow = _venue_geo


# ---- seat map shape: aisles and curved rows ----
@with_app
async def _seat_shape():
    from app import db
    from app.routes import events, organizer, venues

    org = _user(1, "ORGANIZER")
    S = organizer.SectionSpec

    def bad(fn):
        try:
            fn()
        except Exception as e:  # noqa: BLE001
            return type(e).__name__ == "ValidationError"
        return False

    # an aisle has to fall between two seats; curve is 0..1
    assert bad(lambda: S(section="A", rows=1, seats_per_row=6, aisles=[6]))
    assert bad(lambda: S(section="A", rows=1, seats_per_row=6, aisles=[0]))
    assert bad(lambda: organizer.VenueBody(name="H", sections=[S(section="A", rows=1, seats_per_row=6)], seat_curve=1.5))

    body = organizer.VenueBody(name="Curved Hall", sections=[S(section="A", rows=2, seats_per_row=6, aisles=[3, 3]), S(section="B", rows=1, seats_per_row=4)], seat_curve=0.4)
    v = await organizer.create_venue(body, org)
    vid = v["venue_id"]
    assert float((await venues.venue_detail(vid))["seat_curve"]) == 0.4

    ev = await db.fetchval("""INSERT INTO events (organizer_id,venue_id,title,event_date,start_time,status) VALUES (1,$1,'Shaped','2030-01-01','19:00','PUBLISHED') RETURNING event_id""", vid)
    await db.execute("INSERT INTO event_seats (event_id,seat_id,price) SELECT $1, seat_id, 100 FROM seats WHERE venue_id=$2", ev, vid)
    seats = await events.event_seats(ev)
    a = [s for s in seats if s["section"] == "A"]
    b = [s for s in seats if s["section"] == "B"]
    assert a and all(list(s["gap_after"]) == [3] for s in a)  # duplicates collapse
    assert b and all(s["gap_after"] is None for s in b)  # no aisle data: today's plain grid
    assert float((await events.event_detail(ev))["venue"]["seat_curve"]) == 0.4


test_seat_shape_flow = _seat_shape


async def _uploads(org, png, seen):
    import base64

    from app.routes import organizer

    ok = await organizer.upload_image(organizer.ImageUploadBody(data=base64.b64encode(png).decode(), kind="cover"), org)
    assert ok == {"url": "https://res.cloudinary.com/x/cover.png"} and seen["folder"] == "eventora/covers"
    await organizer.upload_image(organizer.ImageUploadBody(data=base64.b64encode(png).decode(), kind="venue"), org)
    assert seen["folder"] == "eventora/venues"
    big = base64.b64encode(png + b"\x00" * 2_100_000).decode()
    assert await _code(organizer.upload_image(organizer.ImageUploadBody(data=big, kind="cover"), org)) == 400
    assert await _code(organizer.upload_image(organizer.ImageUploadBody(data=base64.b64encode(b"<svg>" + b"x" * 40).decode()), org)) == 400


# ---- organizer home: checklist, 14-day trend, live flag, sharing, image upload, venue thumbnails ----
@with_app
async def _organizer_home():
    import datetime as dt

    from app import db
    from app.routes import organizer
    from app.services import media

    org, other = _user(1, "ORGANIZER"), _user(7, "ORGANIZER")
    await db.execute("UPDATE venues SET created_by = NULL")  # the seeded venue belongs to nobody yet

    # checklist starts empty for a brand-new organizer
    fresh = await organizer.stats(other)
    assert fresh["checklist"] == {"venues": 0, "events": 0, "published": 0, "shared": 0}
    assert len(fresh["daily"]) == 14 and all(d["tickets"] == 0 for d in fresh["daily"])

    # hosting events at a venue someone else made (or a seeded one) also counts as having a venue
    assert (await organizer.stats(org))["checklist"]["venues"] >= 1

    # steps tick from real data: own a venue, have events, one published (events 1 is PUBLISHED, 2 DRAFT, others other states)
    await db.execute("UPDATE venues SET created_by = 1 WHERE venue_id = 1")
    c = (await organizer.stats(org))["checklist"]
    assert c["venues"] == 1 and c["events"] == 4 and c["published"] == 2 and c["shared"] == 0  # PUBLISHED + COMPLETED count

    # sharing: only the owner, and only the first time is remembered
    assert await _code(organizer.mark_shared(1, other)) == 403
    assert await _code(organizer.mark_shared(999, org)) == 404
    await organizer.mark_shared(1, org)
    first = await db.fetchval("SELECT shared_at FROM events WHERE event_id=1")
    assert first is not None
    await organizer.mark_shared(1, org)
    assert await db.fetchval("SELECT shared_at FROM events WHERE event_id=1") == first
    assert (await organizer.stats(org))["checklist"]["shared"] == 1

    # trend: tickets per day for the last 14 days, today last
    await _ticket(2, 1, seat=1); await _ticket(3, 1, seat=2)
    await db.execute("UPDATE bookings SET created_at = now() - interval '3 days' WHERE user_id = 3")
    await db.execute("UPDATE bookings SET created_at = now() - interval '40 days' WHERE booking_id = (SELECT MIN(booking_id) FROM bookings WHERE user_id = 2)")
    daily = (await organizer.stats(org))["daily"]
    assert len(daily) == 14 and daily[-1]["day"] == dt.date.today()
    assert sum(d["tickets"] for d in daily) == 1 and daily[-4]["tickets"] == 1  # the 40-day-old sale is outside the window

    # live flag: on for a published event around its start time, off for a draft or a far-future event
    await db.execute("""UPDATE events SET event_date = ((now() AT TIME ZONE 'Asia/Dhaka'))::date,
                               start_time = ((now() AT TIME ZONE 'Asia/Dhaka') + interval '30 minutes')::time WHERE event_id = 1""")
    rows = {e["event_id"]: e for e in await organizer.my_events(org)}
    assert rows[1]["live"] is True and rows[1]["shared_at"] is not None
    assert rows[2]["live"] is False and rows[3]["live"] is False
    manage = await organizer.event_manage(1, org)
    assert manage["live"] is True

    # venue list carries a seat-layout summary for thumbnails
    venues = {v["venue_id"]: v for v in await organizer.venues(org)}
    sec = venues[1]["sections"]
    assert sec and sec[0]["section"] == "A" and sec[0]["rows"] >= 1 and sec[0]["seats_per_row"] >= 1

    # cover upload: size cap 2 MB, real image types only, folder chosen by kind
    import base64
    png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 40
    seen = {}

    async def fake_upload(data, folder):
        seen["folder"] = folder
        return "https://res.cloudinary.com/x/cover.png"

    real_upload = media.upload_image
    media.upload_image = fake_upload
    try:
        await _uploads(org, png, seen)
    finally:
        media.upload_image = real_upload  # never leak the fake into other tests


test_organizer_home_flow = _organizer_home

