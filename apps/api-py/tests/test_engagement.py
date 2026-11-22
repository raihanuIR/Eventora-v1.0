"""Polls / Q&A: auth and wiring checks that need no database."""
import re
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import constants
from app.main import app

client = TestClient(app)


def test_every_engagement_route_requires_login():
    calls = [
        ("get", "/api/events/1/engage", None),
        ("post", "/api/events/1/polls", {"question": "Q?", "options": ["a", "b"]}),
        ("patch", "/api/events/1/polls/1", {"status": "CLOSED"}),
        ("delete", "/api/events/1/polls/1", None),
        ("post", "/api/events/1/polls/1/vote", {"option_id": 1}),
        ("post", "/api/events/1/questions", {"body": "hi"}),
        ("post", "/api/events/1/questions/1/upvote", None),
        ("patch", "/api/events/1/questions/1", {"hidden": True}),
        ("delete", "/api/events/1/questions/1", None),
    ]
    for method, url, body in calls:
        r = getattr(client, method)(url, **({"json": body} if body is not None else {}))
        assert r.status_code == 401, (method, url, r.status_code)


def test_socket_event_names_match_the_shared_typescript():
    candidates = [p / "packages" / "shared" / "src" / "index.ts" for p in Path(__file__).resolve().parents]
    found = next((p for p in candidates if p.exists()), None)
    if found is None:
        pytest.skip("shared TypeScript package is not next to the API (API-only checkout)")
    ts = found.read_text(encoding="utf-8")
    assert f"ENGAGE_UPDATE: '{constants.SOCKET_ENGAGE_UPDATE}'" in ts
    assert f"SEAT_UPDATE: '{constants.SOCKET_SEAT_UPDATE}'" in ts
    assert re.search(r"export interface Engagement\b", ts)
