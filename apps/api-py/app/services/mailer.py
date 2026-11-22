import asyncio
import io
import re
import smtplib
from email.message import EmailMessage

from .. import db
from ..config import settings

# (filename, raw bytes, mime subtype) e.g. ("ticket.png", b"...", "png")
Attachment = tuple[str, bytes, str]


def _send_sync(to: str, subject: str, body: str, attachments: list[Attachment] | None = None) -> None:
    msg = EmailMessage()
    msg["From"] = settings.mail_from
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(body)
    for filename, data, subtype in attachments or []:
        msg.add_attachment(data, maintype="image", subtype=subtype, filename=filename)
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as smtp:
        smtp.starttls()
        if settings.smtp_user:
            smtp.login(settings.smtp_user, settings.smtp_pass)
        smtp.send_message(msg)


async def send_mail(to: str, subject: str, body: str, attachments: list[Attachment] | None = None) -> None:
    if not settings.smtp_host:
        files = f"Attachments: {', '.join(a[0] for a in attachments)}\n" if attachments else ""
        print(f"[mail:console] To: {to}\nSubject: {subject}\n{files}{body}\n")
        return
    await asyncio.to_thread(_send_sync, to, subject, body, attachments)


def qr_png(value: str) -> bytes:
    """PNG image of a QR code for `value` (the same string the app and the scanner use)."""
    import qrcode  # imported here so a missing library only disables the QR attachment

    img = qrcode.make(value, box_size=8, border=3)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _safe(text: str) -> str:
    return re.sub(r"[^A-Za-z0-9_-]+", "", str(text)) or "x"


async def send_booking_confirmation(booking_id: int) -> None:
    """FR16. Never raises, so a mail failure cannot undo a paid booking."""
    try:
        rows = await db.fetch(
            """SELECT u.name, u.email, e.title, e.event_date, e.start_time, b.total_amount,
                      s.section, s.row_label, s.seat_number, t.qr_code
                 FROM bookings b
                 JOIN users u USING (user_id)
                 JOIN events e USING (event_id)
                 JOIN booking_items bi ON bi.booking_id = b.booking_id
                 JOIN event_seats es ON es.event_seat_id = bi.event_seat_id
                 JOIN seats s ON s.seat_id = es.seat_id
                 LEFT JOIN tickets t ON t.booking_item_id = bi.booking_item_id
                WHERE b.booking_id = $1 ORDER BY s.section, s.row_label, s.seat_number""",
            booking_id,
        )
        if not rows:
            return
        r = rows[0]
        seat_lines = "\n".join(
            f"  - Section {x['section']}, Row {x['row_label']}, Seat {x['seat_number']}" for x in rows
        )

        attachments: list[Attachment] = []
        try:
            for x in rows:
                if x["qr_code"]:
                    png = await asyncio.to_thread(qr_png, x["qr_code"])
                    name = f"ticket-{_safe(x['section'])}-{_safe(x['row_label'])}{_safe(x['seat_number'])}.png"
                    attachments.append((name, png, "png"))
        except Exception as e:  # noqa: BLE001 - send the email without QR images rather than not at all
            print("QR generation failed:", e)
            attachments = []

        qr_note = (
            "Your QR ticket for each seat is attached to this email. Show it at the entrance.\n\n"
            if attachments
            else 'Open the Eventora app and go to "My tickets" to show your QR codes at the entrance.\n'
        )
        await send_mail(
            r["email"],
            f"Your tickets for {r['title']}",
            f"Hi {r['name']},\n\nYour booking #{booking_id} is confirmed.\n\n"
            f"Event: {r['title']}\nDate: {r['event_date']} {str(r['start_time'])[:5]}\n"
            f"Seats:\n{seat_lines}\nTotal paid: {r['total_amount']}\n\n"
            f"{qr_note}"
            'You can also find your tickets any time in the Eventora app under "My tickets".\n',
            attachments,
        )
    except Exception as e:  # noqa: BLE001
        print("confirmation email failed:", e)


def cancellation_text(
    name: str, title: str, event_date, booking_id: int, amount: float | None, reason: str
) -> tuple[str, str]:
    """Subject and body of the cancellation email. `amount` is the refund recorded (None/0 = nothing was paid)."""
    if amount and float(amount) > 0:
        refund = (
            f"A refund of {float(amount):.2f} {settings.currency.upper()} has been recorded for this booking. "
            "It will be returned to your original payment method; this can take a few business days to appear.\n"
        )
    else:
        refund = "No payment was taken for this booking, so there is nothing to refund.\n"
    subject = f"Cancelled: {title}"
    body = (
        f"Hi {name},\n\n"
        f"Your booking #{booking_id} for {title} ({event_date}) has been cancelled: {reason}.\n\n"
        f"{refund}\n"
        "Your tickets for this booking are no longer valid and will not be accepted at the entrance.\n"
        "We're sorry for the inconvenience.\n"
    )
    return subject, body


async def build_cancellation_mails(
    booking_ids: list[int], refunds: dict[int, float], reason: str
) -> list[tuple[str, str, str]]:
    """(to, subject, body) for each cancelled booking. Never raises."""
    if not booking_ids:
        return []
    try:
        rows = await db.fetch(
            """SELECT b.booking_id, u.name, u.email, e.title, e.event_date
                 FROM bookings b JOIN users u USING (user_id) JOIN events e USING (event_id)
                WHERE b.booking_id = ANY($1::int[])""",
            booking_ids,
        )
        out = []
        for r in rows:
            subject, body = cancellation_text(
                r["name"], r["title"], r["event_date"], r["booking_id"], refunds.get(r["booking_id"]), reason
            )
            out.append((r["email"], subject, body))
        return out
    except Exception as e:  # noqa: BLE001
        print("cancellation mail build failed:", e)
        return []
