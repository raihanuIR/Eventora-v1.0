import asyncio
import json
import re
import urllib.request

import jwt
from fastapi import APIRouter, Header
from pydantic import BaseModel, Field

from .. import db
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


def _call_gemini_sync(system_prompt: str, user_prompt: str) -> dict | None:
    if not settings.gemini_api_key:
        return None
    if settings.gemini_api_key.startswith("AQ."):
        url = (
            "https://aiplatform.googleapis.com/v1/publishers/google/models/"
            f"gemini-2.5-flash:generateContent?key={settings.gemini_api_key}"
        )
    else:
        url = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            f"gemini-2.5-flash:generateContent?key={settings.gemini_api_key}"
        )
    payload = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {
            "temperature": 0.35,
            "maxOutputTokens": 500,
            "responseMimeType": "application/json",
        },
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=14) as resp:
            body = json.loads(resp.read().decode("utf-8"))
        text = body["candidates"][0]["content"]["parts"][0]["text"]
        return _parse_json_reply(text)
    except Exception as exc:  # noqa: BLE001
        print("gemini error:", repr(exc))
        return None


def _call_groq_sync(system_prompt: str, user_prompt: str) -> dict | None:
    if not settings.groq_api_key:
        return None
    url = "https://api.groq.com/openai/v1/chat/completions"
    payload = {
        "model": "llama-3.3-70b-versatile",
        "temperature": 0.35,
        "max_tokens": 500,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {settings.groq_api_key}",
            "User-Agent": "curl/8.5.0",
            "Accept": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=14) as resp:
            body = json.loads(resp.read().decode("utf-8"))
        text = body["choices"][0]["message"]["content"]
        return _parse_json_reply(text)
    except Exception as exc:  # noqa: BLE001
        print("groq error:", repr(exc))
        return None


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
async def ai_chat(body: AiChatBody, authorization: str | None = Header(default=None)):
    uid = _optional_user_id(authorization)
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

    if settings.gemini_api_key or settings.groq_api_key:
        catalog_summary = [
            {
                "event_id": e["event_id"],
                "title": e["title"],
                "category": e["category"],
                "date": e["event_date"],
                "time": e["start_time"],
                "venue": f"{e['venue_name']}, {e['city']}",
                "min_price_bdt": e["min_price"],
                "max_price_bdt": e["max_price"],
                "available_seats": e["available_seats"],
                "tiers": tiers_by_event.get(e["event_id"], []),
            }
            for e in events
        ]
        hist_text = "\n".join(f"{t.role}: {t.text}" for t in body.history[-6:])
        system_prompt = (
            "You are Eventora AI, a sharp, friendly, concise concierge for Eventora (event ticketing & 3D seat reservation). "
            "Rules:\n"
            "1. ONLY recommend events, prices, venues, and seat tiers from the LIVE_EVENTS JSON provided. NEVER invent fake events or prices.\n"
            "2. Reply in the SAME language the user writes in (English, Bangla, or Banglish).\n"
            "3. Keep replies concise (2-4 sentences), helpful, and use **bold** for event names, prices, and key numbers.\n"
            "4. Platform facts: seats lock for 10 minutes via Redis during checkout; confirmed orders generate scannable QR tickets "
            "(and printable A4 / 80mm counter passes on Desktop); venues have interactive 3D WebGL auditorium previews; "
            "organizers pay 5% online / 2% box-office platform commission.\n"
            "5. Respond ONLY with valid JSON: {\"reply\": \"...\", \"event_ids\": [up to 3 matching integer event_ids]}."
        )
        user_prompt = (
            f"USER_CONTEXT: {json.dumps(user_info) if user_info else 'Guest'}\n"
            f"LIVE_EVENTS: {json.dumps(catalog_summary)}\n"
            f"RECENT_CHAT:\n{hist_text}\n"
            f"USER_MESSAGE: {body.message}"
        )

        # Primary: Gemini 2.5 Flash; Automatic Backup: Groq Llama 3.3 70B
        provider = "gemini"
        ai_res = await asyncio.to_thread(_call_gemini_sync, system_prompt, user_prompt)
        if not (ai_res and isinstance(ai_res.get("reply"), str)):
            provider = "groq"
            ai_res = await asyncio.to_thread(_call_groq_sync, system_prompt, user_prompt)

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
