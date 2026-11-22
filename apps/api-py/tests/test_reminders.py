"""Reminder / follow-up emails. No database: pure text builders and the 'no SMTP' guard."""
import asyncio

from app import jobs
from app.config import settings
from app.services import mailer


def test_reminder_text_has_when_where_and_seats():
    subject, body = mailer.reminder_text(
        "Ana", "Tech Talk", "2026-12-05", "19:00:00", "BUBT Auditorium", "Rupnagar", "Dhaka",
        ["Section A, Row B, Seat 3", "Section A, Row B, Seat 4"], "https://example.com/", True,
    )
    assert subject == "Reminder: Tech Talk"
    assert "2026-12-05 19:00" in body and "BUBT Auditorium, Rupnagar, Dhaka" in body
    assert "Seat 3" in body and "Seat 4" in body
    assert "attached" in body and "https://example.com" in body


def test_reminder_text_without_qr_points_to_the_app():
    _, body = mailer.reminder_text("Ana", "T", "d", "19:00:00", "V", None, None, ["Section A, Row B, Seat 1"], "https://x", False)
    assert "My tickets" in body and "attached" not in body


def test_followup_text():
    subject, body = mailer.followup_text("Ana", "Tech Talk", "2026-12-05", "https://example.com/")
    assert subject == "Thanks for joining Tech Talk" and "Hi Ana" in body


def test_qr_attachments_one_per_ticket_and_empty_on_failure(monkeypatch):
    tickets = [{"section": "A", "row": "B", "seat": n, "qr": f"q{n}"} for n in (1, 2)]
    out = asyncio.run(mailer.qr_attachments(tickets))
    assert len(out) == 2 and out[0][0] == "ticket-A-B1.png" and out[0][1].startswith(b"\x89PNG")

    def boom(_v):
        raise RuntimeError("no lib")

    monkeypatch.setattr(mailer, "qr_png", boom)
    assert asyncio.run(mailer.qr_attachments(tickets)) == []


def test_job_does_nothing_without_smtp(monkeypatch):
    monkeypatch.setattr(settings, "smtp_host", "")

    async def must_not_run(*_a, **_k):
        raise AssertionError("database touched although SMTP is not configured")

    monkeypatch.setattr(jobs.db, "fetchval", must_not_run)
    monkeypatch.setattr(jobs.db, "fetch", must_not_run)
    assert asyncio.run(jobs.run_reminders_once()) == 0
