import asyncio
import smtplib
from email.message import EmailMessage

from .. import db
from ..config import settings


def _send_sync(to: str, subject: str, body: str) -> None:
    msg = EmailMessage()
    msg["From"] = settings.mail_from
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(body)
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as smtp:
        smtp.starttls()
        if settings.smtp_user:
            smtp.login(settings.smtp_user, settings.smtp_pass)
        smtp.send_message(msg)


async def send_mail(to: str, subject: str, body: str) -> None:
    if not settings.smtp_host:
        print(f"[mail:console] To: {to}\nSubject: {subject}\n{body}\n")
        return
    await asyncio.to_thread(_send_sync, to, subject, body)


async def send_booking_confirmation(booking_id: int) -> None:
    """FR16. Never raises, so a mail failure cannot undo a paid booking."""
    try:
        rows = await db.fetch(
            """SELECT u.name, u.email, e.title, e.event_date, e.start_time, b.total_amount,
                      s.section, s.row_label, s.seat_number
                 FROM bookings b
                 JOIN users u USING (user_id)
                 JOIN events e USING (event_id)
                 JOIN booking_items bi ON bi.booking_id = b.booking_id
                 JOIN event_seats es ON es.event_seat_id = bi.event_seat_id
                 JOIN seats s ON s.seat_id = es.seat_id
                WHERE b.booking_id = $1 ORDER BY s.section, s.row_label, s.seat_number""",
            booking_id,
        )
        if not rows:
            return
        r = rows[0]
        seat_lines = "\n".join(
            f"  - Section {x['section']}, Row {x['row_label']}, Seat {x['seat_number']}" for x in rows
        )
        await send_mail(
            r["email"],
            f"Your tickets for {r['title']}",
            f"Hi {r['name']},\n\nYour booking #{booking_id} is confirmed.\n\n"
            f"Event: {r['title']}\nDate: {r['event_date']} {str(r['start_time'])[:5]}\n"
            f"Seats:\n{seat_lines}\nTotal paid: {r['total_amount']}\n\n"
            'Open the Eventora app and go to "My tickets" to show your QR codes at the entrance.\n',
        )
    except Exception as e:  # noqa: BLE001
        print("confirmation email failed:", e)
