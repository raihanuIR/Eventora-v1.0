"""Live Q&A and polls for an event. Only holders of a VALID or USED ticket take part; the organizer (and admins /
assigned staff) moderate. Realtime is a nudge: the server tells the event room "something changed" and clients
re-fetch through the authenticated API, so no poll or question data is ever broadcast."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from .. import db
from ..auth import AuthUser, require_auth
from ..sockets import emit_engage_update

router = APIRouter(prefix="/api/events", tags=["engagement"])

MAX_POLLS = 10
MAX_OPEN_QUESTIONS_PER_USER = 5


async def _event(event_id: int) -> dict:
    e = await db.fetchrow("SELECT event_id, organizer_id, status FROM events WHERE event_id=$1", event_id)
    if not e or e["status"] not in ("PUBLISHED", "COMPLETED"):
        raise HTTPException(404, "Event not found")
    return e


async def _can_manage(e: dict, user: AuthUser) -> bool:
    if user.role == "ADMIN" or e["organizer_id"] == user.user_id:
        return True
    if user.role == "STAFF":
        return bool(await db.fetchval(
            "SELECT EXISTS(SELECT 1 FROM staff_assignments WHERE staff_id=$1 AND (organizer_id IS NULL OR organizer_id=$2))",
            user.user_id, e["organizer_id"],
        ))
    return False


async def _is_holder(event_id: int, user_id: int) -> bool:
    return bool(await db.fetchval(
        """SELECT EXISTS(
             SELECT 1 FROM tickets t JOIN booking_items bi USING (booking_item_id) JOIN bookings b USING (booking_id)
              WHERE b.event_id=$1 AND b.user_id=$2 AND b.status='CONFIRMED' AND t.status IN ('VALID','USED'))""",
        event_id, user_id,
    ))


async def _ctx(event_id: int, user: AuthUser, *, need_manage: bool = False, need_open_event: bool = True) -> dict:
    e = await _event(event_id)
    manage = await _can_manage(e, user)
    if need_manage:
        if not manage:
            raise HTTPException(403, "Only the organizer can do this")
    elif not manage and not await _is_holder(event_id, user.user_id):
        raise HTTPException(403, "Only ticket holders can take part")
    if need_open_event and e["status"] != "PUBLISHED":
        raise HTTPException(409, "This event is over")
    return e


# ---- read -------------------------------------------------------------------
@router.get("/{event_id}/engage")
async def engage(event_id: int, user: AuthUser = Depends(require_auth())):
    e = await _event(event_id)
    manage = await _can_manage(e, user)
    holder = manage or await _is_holder(event_id, user.user_id)
    if not holder:
        return {"can_participate": False, "can_manage": False, "polls": [], "questions": []}

    polls = await db.fetch(
        """SELECT p.poll_id, p.question, p.status,
                  (SELECT v.option_id FROM poll_votes v WHERE v.poll_id = p.poll_id AND v.user_id = $2) AS my_vote,
                  COALESCE((SELECT json_agg(json_build_object(
                              'option_id', o.option_id, 'label', o.label,
                              'votes', (SELECT COUNT(*) FROM poll_votes v WHERE v.option_id = o.option_id)::int)
                            ORDER BY o.position, o.option_id)
                              FROM poll_options o WHERE o.poll_id = p.poll_id), '[]'::json) AS options
             FROM polls p WHERE p.event_id=$1 ORDER BY (p.status = 'OPEN') DESC, p.poll_id DESC""",
        event_id, user.user_id,
    )
    for p in polls:
        p["total_votes"] = sum(o["votes"] for o in p["options"])

    questions = await db.fetch(
        """SELECT q.question_id, q.body, q.answered, q.created_at,
                  split_part(u.name, ' ', 1) AS author, (q.user_id = $2) AS mine,
                  (SELECT COUNT(*) FROM question_upvotes x WHERE x.question_id = q.question_id)::int AS upvotes,
                  EXISTS(SELECT 1 FROM question_upvotes x WHERE x.question_id = q.question_id AND x.user_id = $2) AS i_upvoted
             FROM questions q JOIN users u ON u.user_id = q.user_id
            WHERE q.event_id=$1 AND NOT q.hidden
            ORDER BY q.answered ASC, upvotes DESC, q.created_at ASC
            LIMIT 200""",
        event_id, user.user_id,
    )
    return {"can_participate": True, "can_manage": manage, "polls": polls, "questions": questions}


# ---- polls (organizer) ------------------------------------------------------
class PollBody(BaseModel):
    question: str = Field(min_length=1, max_length=200)
    options: list[str] = Field(min_length=2, max_length=6)


@router.post("/{event_id}/polls", status_code=201)
async def create_poll(event_id: int, body: PollBody, user: AuthUser = Depends(require_auth())):
    await _ctx(event_id, user, need_manage=True)
    labels = [" ".join(o.split())[:100] for o in body.options]
    if any(not o for o in labels) or len({o.lower() for o in labels}) != len(labels):
        raise HTTPException(400, "Each option needs different, non-empty text")
    if await db.fetchval("SELECT COUNT(*) FROM polls WHERE event_id=$1", event_id) >= MAX_POLLS:
        raise HTTPException(409, f"An event can have at most {MAX_POLLS} polls")
    poll_id = await db.fetchval(
        "INSERT INTO polls (event_id, question) VALUES ($1,$2) RETURNING poll_id", event_id, " ".join(body.question.split())
    )
    for i, label in enumerate(labels):
        await db.execute("INSERT INTO poll_options (poll_id, label, position) VALUES ($1,$2,$3)", poll_id, label, i)
    await emit_engage_update(event_id)
    return {"poll_id": poll_id}


class PollEditBody(BaseModel):
    status: str = Field(pattern="^(OPEN|CLOSED)$")


@router.patch("/{event_id}/polls/{poll_id}")
async def set_poll_status(event_id: int, poll_id: int, body: PollEditBody, user: AuthUser = Depends(require_auth())):
    await _ctx(event_id, user, need_manage=True, need_open_event=False)
    done = await db.fetchval(
        "UPDATE polls SET status=$3, closed_at=CASE WHEN $3='CLOSED' THEN now() ELSE NULL END "
        "WHERE poll_id=$1 AND event_id=$2 RETURNING poll_id",
        poll_id, event_id, body.status,
    )
    if not done:
        raise HTTPException(404, "Poll not found")
    await emit_engage_update(event_id)
    return {"ok": True}


@router.delete("/{event_id}/polls/{poll_id}")
async def delete_poll(event_id: int, poll_id: int, user: AuthUser = Depends(require_auth())):
    await _ctx(event_id, user, need_manage=True, need_open_event=False)
    done = await db.fetchval("DELETE FROM polls WHERE poll_id=$1 AND event_id=$2 RETURNING poll_id", poll_id, event_id)
    if not done:
        raise HTTPException(404, "Poll not found")
    await emit_engage_update(event_id)
    return {"ok": True}


# ---- voting -----------------------------------------------------------------
class VoteBody(BaseModel):
    option_id: int


@router.post("/{event_id}/polls/{poll_id}/vote")
async def vote(event_id: int, poll_id: int, body: VoteBody, user: AuthUser = Depends(require_auth())):
    await _ctx(event_id, user)
    poll = await db.fetchrow("SELECT status FROM polls WHERE poll_id=$1 AND event_id=$2", poll_id, event_id)
    if not poll:
        raise HTTPException(404, "Poll not found")
    if poll["status"] != "OPEN":
        raise HTTPException(409, "This poll is closed")
    if not await db.fetchval("SELECT EXISTS(SELECT 1 FROM poll_options WHERE option_id=$1 AND poll_id=$2)", body.option_id, poll_id):
        raise HTTPException(400, "Unknown option")
    # one vote per person per poll; voting again while the poll is open moves the vote
    await db.execute(
        """INSERT INTO poll_votes (poll_id, user_id, option_id) VALUES ($1,$2,$3)
           ON CONFLICT (poll_id, user_id) DO UPDATE SET option_id = EXCLUDED.option_id""",
        poll_id, user.user_id, body.option_id,
    )
    await emit_engage_update(event_id)
    return {"ok": True}


# ---- questions --------------------------------------------------------------
class QuestionBody(BaseModel):
    body: str = Field(min_length=1, max_length=300)


@router.post("/{event_id}/questions", status_code=201)
async def ask(event_id: int, body: QuestionBody, user: AuthUser = Depends(require_auth())):
    await _ctx(event_id, user)
    text = " ".join(body.body.split())
    if not text:
        raise HTTPException(400, "Write a question first")
    pending = await db.fetchval(
        "SELECT COUNT(*) FROM questions WHERE event_id=$1 AND user_id=$2 AND NOT answered AND NOT hidden", event_id, user.user_id
    )
    if pending >= MAX_OPEN_QUESTIONS_PER_USER:
        raise HTTPException(429, f"You already have {MAX_OPEN_QUESTIONS_PER_USER} unanswered questions")
    qid = await db.fetchval(
        "INSERT INTO questions (event_id, user_id, body) VALUES ($1,$2,$3) RETURNING question_id", event_id, user.user_id, text
    )
    await emit_engage_update(event_id)
    return {"question_id": qid}


@router.post("/{event_id}/questions/{question_id}/upvote")
async def upvote(event_id: int, question_id: int, user: AuthUser = Depends(require_auth())):
    await _ctx(event_id, user)
    q = await db.fetchrow("SELECT user_id FROM questions WHERE question_id=$1 AND event_id=$2 AND NOT hidden", question_id, event_id)
    if not q:
        raise HTTPException(404, "Question not found")
    if q["user_id"] == user.user_id:
        raise HTTPException(409, "You can't upvote your own question")
    removed = await db.fetchval(
        "DELETE FROM question_upvotes WHERE question_id=$1 AND user_id=$2 RETURNING question_id", question_id, user.user_id
    )
    if not removed:  # toggle
        await db.execute("INSERT INTO question_upvotes (question_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING", question_id, user.user_id)
    await emit_engage_update(event_id)
    return {"upvoted": not removed}


class QuestionEditBody(BaseModel):
    answered: bool | None = None
    hidden: bool | None = None


@router.patch("/{event_id}/questions/{question_id}")
async def moderate_question(event_id: int, question_id: int, body: QuestionEditBody, user: AuthUser = Depends(require_auth())):
    await _ctx(event_id, user, need_manage=True, need_open_event=False)
    changes = body.model_dump(exclude_none=True)
    if not changes:
        raise HTTPException(400, "Nothing to change")
    sets = ", ".join(f"{k}=${i + 3}" for i, k in enumerate(changes))  # keys come from the model, not the client
    done = await db.fetchval(
        f"UPDATE questions SET {sets} WHERE question_id=$1 AND event_id=$2 RETURNING question_id",
        question_id, event_id, *changes.values(),
    )
    if not done:
        raise HTTPException(404, "Question not found")
    await emit_engage_update(event_id)
    return {"ok": True}


@router.delete("/{event_id}/questions/{question_id}")
async def delete_question(event_id: int, question_id: int, user: AuthUser = Depends(require_auth())):
    """The author can withdraw their own question; moderators can remove any."""
    e = await _event(event_id)
    q = await db.fetchrow("SELECT user_id FROM questions WHERE question_id=$1 AND event_id=$2", question_id, event_id)
    if not q:
        raise HTTPException(404, "Question not found")
    if q["user_id"] != user.user_id and not await _can_manage(e, user):
        raise HTTPException(403, "Forbidden")
    await db.execute("DELETE FROM questions WHERE question_id=$1", question_id)
    await emit_engage_update(event_id)
    return {"ok": True}
