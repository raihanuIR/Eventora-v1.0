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


def _call_gemini_sync(prompt: str) -> dict | None:
    if not settings.gemini_api_key:
        return None
    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"gemini-2.5-flash:generateContent?key={settings.gemini_api_key}"
    )
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.4,
            "maxOutputTokens": 450,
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
        with urllib.request.urlopen(req, timeout=15) as resp:
            body = json.loads(resp.read().decode("utf-8"))
        text = body["candidates"][0]["content"]["parts"][0]["text"]
        return json.loads(text)
    except Exception as exc:  # noqa: BLE001
        print("gemini error:", repr(exc))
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

    words = [w for w in re.findall(r"[a-z0-9]+", q) if len(w) > 2 and w not in {"find", "show", "events", "event", "tickets", "with", "under", "below", "best", "seat", "seats", "for", "the", "and"}]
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

    user_info = None
    if uid:
        u = await db.fetchrow("SELECT name, role FROM users WHERE user_id=$1", uid)
        t_cnt = await db.fetchval(
            """SELECT COUNT(*) FROM tickets t
                 JOIN bookings b ON b.booking_id = t.booking_id
                WHERE b.user_id=$1 AND t.status='VALID'""",
            uid,
        )
        if u:
            user_info = {"name": u["name"], "role": u["role"], "valid_tickets": int(t_cnt or 0)}

    if settings.gemini_api_key:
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
            }
            for e in events
        ]
        hist_text = "\n".join(f"{t.role}: {t.text}" for t in body.history[-6:])
        prompt = (
            "You are Eventora AI, a concise, friendly event concierge for Eventora (event ticketing & 3D seat booking). "
            "Platform facts: seats lock for 10 minutes via Redis during checkout; QR tickets are generated on confirmation; "
            "organizers get 3D WebGL venue previews and pay 5% online / 2% box-office fee.\n"
            f"User context: {json.dumps(user_info) if user_info else 'Guest'}\n"
            f"Live published events: {json.dumps(catalog_summary)}\n"
            f"Recent chat:\n{hist_text}\n"
            f"User question: {body.message}\n\n"
            'Respond ONLY with valid JSON: {"reply": "short helpful answer (2-4 sentences)", "event_ids": [matching integer event_ids, max 3]}.'
        )
        ai_res = await asyncio.to_thread(_call_gemini_sync, prompt)
        if ai_res and isinstance(ai_res.get("reply"), str):
            raw_ids = ai_res.get("event_ids") or []
            picked_ids = [int(i) for i in raw_ids if isinstance(i, (int, float, str)) and str(i).isdigit()][:3]
            by_id = {e["event_id"]: e for e in events}
            return {
                "reply": ai_res["reply"],
                "events": [by_id[i] for i in picked_ids if i in by_id],
                "powered_by": "gemini",
            }

    reply, picked_ids = _smart_fallback(body.message, events, user_info)
    by_id = {e["event_id"]: e for e in events}
    return {
        "reply": reply,
        "events": [by_id[i] for i in picked_ids if i in by_id],
        "powered_by": "eventora-smart",
    }
