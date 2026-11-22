import asyncio
import json
import re
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import APIRouter, Header, Request
from pydantic import BaseModel, Field

from .. import db, ratelimit
from ..config import settings

router = APIRouter(prefix="/api/ai", tags=["ai"])


class ChatTurn(BaseModel):
    role: str = "user"
    text: str = ""


class AiChatBody(BaseModel):
    message: str = Field(min_length=1, max_length=1000)
    history: list[ChatTurn] = Field(default_factory=list)


def _optional_user_id(authorization: str | None) -> int | None:
    if not authorization:
        return None
    token = authorization.removeprefix("Bearer ").strip()
    try:
        data = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
        return int(data["user_id"])
    except Exception:
        return None


def _parse_json_reply(raw: str) -> dict | None:
    try:
        return json.loads(raw)
    except Exception:
        m = re.search(r"\{.*\}", raw, re.S)
        if m:
            try:
                return json.loads(m.group(0))
            except Exception:
                return None
        return None


# Ordered by benchmark (speed + valid JSON). Free models change; keep this list short.
_MODELS = (
    "nvidia/nemotron-3.5-super-vl:free",
    "particle-ai/particle-1:free",
    "recursive/flint-v1.0:free",
    "baidu/ernie-5.5-flash-preview:free",
    "nvidia/nemotron-3-ultra-550b-a55b:free",
)
_COOLDOWN: dict[str, float] = {}  # model -> monotonic time until which it is skipped
_TIMEOUT_S = 10


def _call_openrouter_sync(system_prompt: str, messages: list[dict]) -> tuple[dict | None, str | None]:
    if not settings.openrouter_api_key:
        return None, None
    now = time.monotonic()
    for model in _MODELS:
        if _COOLDOWN.get(model, 0) > now:
            continue
        payload = {
            "model": model,
            "temperature": 0.3,
            "max_tokens": 700,
            "messages": [{"role": "system", "content": system_prompt}, *messages],
        }
        req = urllib.request.Request(
            "https://openrouter.ai/api/v1/chat/completions",
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {settings.openrouter_api_key}",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=_TIMEOUT_S) as resp:
                body = json.loads(resp.read().decode("utf-8"))
            text = body["choices"][0]["message"]["content"] or ""
            parsed = _parse_json_reply(text)
            if parsed and isinstance(parsed.get("reply"), str):
                return parsed, model
            _COOLDOWN[model] = time.monotonic() + 60  # bad/empty output
        except urllib.error.HTTPError as exc:
            _COOLDOWN[model] = time.monotonic() + (180 if exc.code == 429 else 60)
            print("openrouter error:", model, exc.code)
        except Exception as exc:  # noqa: BLE001
            _COOLDOWN[model] = time.monotonic() + 60
            print("openrouter error:", model, repr(exc))
    return None, None


def _filter_events(message: str, events: list[dict]) -> tuple[list[dict], bool]:
    """Narrow the catalog in code (budget, category, city, date) so the LLM sees only relevant events.
    Returns (events, matched); matched is False when nothing fit and the full list is returned."""
    q = message.lower()
    today = (datetime.now(timezone.utc) + timedelta(hours=6)).date()  # Dhaka time
    events = [e for e in events if e["event_date"] >= today.isoformat()]  # never suggest past events
    out = list(events)

    m = re.search(r"(?:under|below|max|within|upto|up to|less than|<)\s*(\d{2,6})", q) or re.search(
        r"(\d{2,6})\s*(?:bdt|tk|taka|৳)", q
    )
    if m:
        cap = int(m.group(1))
        out = [e for e in out if float(e["min_price"] or 0) <= cap]

    for cat in {str(e["category"]).lower() for e in events if e.get("category")}:
        if cat and cat in q:
            out = [e for e in out if str(e["category"]).lower() == cat]
            break
    for city in {str(e["city"]).lower() for e in events if e.get("city")}:
        if city and city in q:
            out = [e for e in out if str(e["city"]).lower() == city]
            break

    want: set[str] | None = None
    if "tomorrow" in q or re.search(r"kal", q) or "কাল" in q:
        want = {(today + timedelta(days=1)).isoformat()}
    elif "today" in q or "tonight" in q or re.search(r"aj", q) or "আজ" in q:
        want = {today.isoformat()}
    elif "weekend" in q:
        want = {
            (today + timedelta(days=d)).isoformat()
            for d in range(0, 8)
            if (today + timedelta(days=d)).weekday() in (4, 5)  # Fri, Sat
        }
    elif "this week" in q or "next 7" in q:
        want = {(today + timedelta(days=d)).isoformat() for d in range(0, 8)}
    if want is not None:
        out = [e for e in out if e["event_date"] in want]

    if out:
        return out, True
    return events, False


def _smart_fallback(message: str, events: list[dict], user_info: dict | None) -> tuple[str, list[int]]:
    q = message.lower()
    budget_match = re.search(r"(?:under|below|max|less than|<)\s*(\d+)", q)
    max_budget = int(budget_match.group(1)) if budget_match else None

    if any(w in q for w in ("hold", "timer", "10 min", "expire", "lock")):
        return (
            "When you pick seats on Eventora, Redis locks them exclusively for you for **10 minutes** "
            "while you finish checkout. Nobody else can book them during that window — and if you "
            "don't complete payment in time, they release automatically.",
            [],
        )
    if any(w in q for w in ("refund", "cancel", "ticket", "qr", "scan")):
        extra = (
            f" You currently have **{user_info['valid_tickets']}** valid upcoming ticket(s) in your wallet."
            if user_info
            else ""
        )
        return (
            "Every confirmed booking generates a scannable **QR ticket** inside **Tickets** (and printable "
            "as A4 or 80mm thermal pass on Desktop)." + extra,
            [e["event_id"] for e in events[:2]],
        )
    if any(w in q for w in ("organizer", "host", "commission", "fee", "payout", "3d", "venue")):
        return (
            "Organizers can design custom venues with **3D WebGL auditorium previews**, publish events, "
            "and track live sales. Platform commission is **5%** on online bookings and **2%** on box-office sales.",
            [],
        )

    words = [
        w
        for w in re.findall(r"[a-z0-9]+", q)
        if len(w) > 2
        and w
        not in {
            "find",
            "show",
            "events",
            "event",
            "tickets",
            "with",
            "under",
            "below",
            "best",
            "seat",
            "seats",
            "for",
            "the",
            "and",
        }
    ]
    scored: list[tuple[int, dict]] = []
    for ev in events:
        if max_budget is not None and float(ev["min_price"] or 0) > max_budget:
            continue
        hay = f"{ev['title']} {ev['category']} {ev['venue_name']} {ev['city']} {ev['description']}".lower()
        score = sum(2 for w in words if w in hay)
        if int(ev["available_seats"] or 0) > 0:
            score += 1
        scored.append((score, ev))

    scored.sort(key=lambda item: (-item[0], float(item[1]["min_price"] or 0)))
    picked = [ev for _, ev in scored[:3]]
    if not picked:
        return (
            f"I couldn't find an upcoming event matching that filter right now ({len(events)} active events total). "
            "Try asking without a price cap or browse **Explore**!",
            [e["event_id"] for e in events[:2]],
        )
    names = ", ".join(f"**{e['title']}** (from {int(float(e['min_price']))} BDT)" for e in picked)
    return (
        f"Here are the best matching events right now: {names}. Tap any card below to view live seats & 3D venue preview!",
        [e["event_id"] for e in picked],
    )


@router.post("/chat")
async def ai_chat(body: AiChatBody, request: Request, authorization: str | None = Header(default=None)):
    uid = _optional_user_id(authorization)
    # The shared free-tier model key is the scarce resource: cap each caller, and everyone together.
    await ratelimit.hit("ai-user", f"u{uid}" if uid else f"ip{ratelimit.client_ip(request)}", 20, 600)
    await ratelimit.hit("ai-all", "global", 400, 3600)
    rows = await db.fetch(
        """SELECT e.event_id, e.title, e.category, e.description,
                  e.event_date::text AS event_date, e.start_time::text AS start_time,
                  v.name AS venue_name, v.city,
                  COALESCE(MIN(es.price), 0)::float AS min_price,
                  COALESCE(MAX(es.price), 0)::float AS max_price,
                  COUNT(es.event_seat_id) FILTER (WHERE es.status = 'AVAILABLE')::int AS available_seats
             FROM events e
             JOIN venues v ON v.venue_id = e.venue_id
             LEFT JOIN event_seats es ON es.event_id = e.event_id
            WHERE e.status = 'PUBLISHED'
            GROUP BY e.event_id, v.name, v.city
            ORDER BY e.event_date ASC, e.start_time ASC
            LIMIT 20"""
    )
    events = [dict(r) for r in rows]

    # Fetch per-tier availability & prices for each published event
    tier_rows = await db.fetch(
        """SELECT es.event_id, s.seat_type AS tier,
                  MIN(es.price)::float AS price,
                  COUNT(*) FILTER (WHERE es.status = 'AVAILABLE')::int AS available
             FROM event_seats es
             JOIN seats s ON s.seat_id = es.seat_id
             JOIN events e ON e.event_id = es.event_id
            WHERE e.status = 'PUBLISHED'
            GROUP BY es.event_id, s.seat_type"""
    )
    tiers_by_event: dict[int, list[dict]] = {}
    for tr in tier_rows:
        tiers_by_event.setdefault(tr["event_id"], []).append(
            {"tier": tr["tier"], "price_bdt": tr["price"], "available": tr["available"]}
        )

    user_info = None
    if uid:
        u = await db.fetchrow("SELECT name, role FROM users WHERE user_id=$1", uid)
        my_tickets = await db.fetch(
            """SELECT e.title, e.event_date::text AS event_date, s.row_label, s.seat_number, s.seat_type AS tier
                 FROM tickets t
                 JOIN booking_items bi ON bi.booking_item_id = t.booking_item_id
                 JOIN bookings b ON b.booking_id = bi.booking_id
                 JOIN events e ON e.event_id = b.event_id
                 JOIN event_seats es ON es.event_seat_id = bi.event_seat_id
                 JOIN seats s ON s.seat_id = es.seat_id
                WHERE b.user_id=$1 AND t.status='VALID'
                ORDER BY e.event_date ASC
                LIMIT 10""",
            uid,
        )
        if u:
            user_info = {
                "name": u["name"],
                "role": u["role"],
                "valid_tickets": len(my_tickets),
                "upcoming_seats": [
                    f"{t['title']} ({t['event_date']}): {t['tier']} {t['row_label']}{t['seat_number']}"
                    for t in my_tickets
                ],
            }

    if settings.openrouter_api_key:
        shortlist, matched = _filter_events(body.message, events)
        shortlist = shortlist[:8]
        catalog_summary = [
            {
                "id": e["event_id"],
                "title": e["title"],
                "cat": e["category"],
                "date": e["event_date"],
                "time": e["start_time"][:5],
                "venue": f"{e['venue_name']}, {e['city']}",
                "min": e["min_price"],
                "left": e["available_seats"],
                "tiers": [
                    f"{t['tier']} {int(t['price_bdt'])} BDT ({t['available']} left)"
                    for t in tiers_by_event.get(e["event_id"], [])
                ],
            }
            for e in shortlist
        ]
        today_str = (datetime.now(timezone.utc) + timedelta(hours=6)).strftime("%A %Y-%m-%d")
        system_prompt = (
            "You are Eventora AI, a concise concierge for Eventora (event ticketing & 3D seat reservation).\n"
            "Rules:\n"
            "1. Use ONLY the LIVE_EVENTS provided. Never invent events, prices, dates or seats.\n"
            "2. Reply in the user's language (English, Bangla or Banglish), 2-4 sentences, **bold** event names and prices (BDT).\n"
            "3. Platform facts: seats lock 10 minutes during checkout; confirmed orders give scannable QR tickets; "
            "venues have 3D seat previews; organizers pay 5% online / 2% box-office commission.\n"
            "4. If NO_EXACT_MATCH is true, say nothing matched exactly and suggest the closest events.\n"
            '5. Output ONLY JSON: {"reply": "...", "event_ids": [up to 3 ids from LIVE_EVENTS]}.'
        )
        context = (
            f"TODAY: {today_str}\n"
            f"USER: {json.dumps(user_info) if user_info else 'Guest'}\n"
            f"NO_EXACT_MATCH: {str(not matched).lower()}\n"
            f"LIVE_EVENTS: {json.dumps(catalog_summary, ensure_ascii=False)}"
        )
        messages = [
            {"role": "assistant" if t.role in ("assistant", "ai", "bot", "model") else "user", "content": t.text[:500]}
            for t in body.history[-4:]
            if t.text
        ]
        messages.append({"role": "user", "content": f"{context}\n\nQUESTION: {body.message}"})

        # OpenRouter (free models, benchmarked order) -> built-in matcher
        t0 = time.monotonic()
        ai_res, provider = await asyncio.to_thread(_call_openrouter_sync, system_prompt, messages)
        print(f"ai: model={provider} ms={int((time.monotonic() - t0) * 1000)} shortlist={len(shortlist)}")
        provider = provider or "openrouter"

        if ai_res and isinstance(ai_res.get("reply"), str):
            raw_ids = ai_res.get("event_ids") or []
            picked_ids = [int(i) for i in raw_ids if isinstance(i, (int, float, str)) and str(i).isdigit()][:3]
            by_id = {e["event_id"]: e for e in events}
            return {
                "reply": ai_res["reply"],
                "events": [by_id[i] for i in picked_ids if i in by_id],
                "powered_by": provider,
            }

    reply, picked_ids = _smart_fallback(body.message, events, user_info)
    by_id = {e["event_id"]: e for e in events}
    return {
        "reply": reply,
        "events": [by_id[i] for i in picked_ids if i in by_id],
        "powered_by": "eventora-smart",
    }
