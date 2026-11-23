"""Demo data: python seed.py

WARNING: wipes all tables first (development only; refuses to run when ENV=production).
Users get password "password123".
"""
import asyncio
import datetime as dt

import asyncpg
import json
from pathlib import Path

import bcrypt

from app.config import settings


def photo(photo_id: str, w: int = 1400) -> str:
    return f"https://images.unsplash.com/{photo_id}?w={w}&q=75&auto=format&fit=crop"


# Coordinates and notes for the demo venues. Verified on OpenStreetMap (Nominatim), 2026-11-23:
#   BUBT Rupnagar campus ........ 23.8119187, 90.3571516 (university)
#   International Convention City Bashundhara (ICCB), the real large indoor venue in Bashundhara R/A:
#                                 23.8275970, 90.4271800   ("Dhaka Arena" is a demo name; its pin is placed there)
# The notes are plain demo text, not real gate or parking details.
GEO = {
    "BUBT Auditorium": (23.811919, 90.357152, "Inside the BUBT campus at Rupnagar, Mirpur-2. Demo venue: arrival details are examples."),
    "Dhaka Arena": (23.827597, 90.427180, "Bashundhara R/A. The pin marks the Convention City area. Demo venue: arrival details are examples."),
    "Rupnagar Open Theatre": (23.811919, 90.357152, "On the BUBT Rupnagar campus grounds. Demo venue: arrival details are examples."),
}

# name -> (city, address, description, image, sections[(section, rows, seats per row, seat type)])
VENUES = {
    "BUBT Auditorium": (
        "Dhaka", "Rupnagar, Mirpur-2",
        "A modern 114-seat auditorium with tiered seating, professional lighting and a full sound system. Ideal for talks, plays and recitals.",
        photo("photo-1540575467063-178a50c2df87"),
        [("A", 3, 10, "VIP"), ("B", 4, 12, "REGULAR"), ("C", 3, 12, "REGULAR")],
    ),
    "Dhaka Arena": (
        "Dhaka", "Bashundhara R/A",
        "The city's largest indoor venue, with 216 seats across floor, lower and upper tiers. Built for concerts and festivals.",
        photo("photo-1516450360452-9312f5e86fc7"),
        [("Floor", 4, 14, "VIP"), ("Lower", 5, 16, "PREMIUM"), ("Upper", 5, 16, "REGULAR")],
    ),
    "Rupnagar Open Theatre": (
        "Dhaka", "Rupnagar Campus Grounds",
        "An open-air amphitheatre on the campus grounds. Great for sports finals, comedy nights and evening shows.",
        photo("photo-1470229722913-7c0e2dbbafd3"),
        [("Front", 3, 12, "PREMIUM"), ("Back", 5, 14, "REGULAR")],
    ),
}

# title, category, venue, date, time, image, description, prices per seat type
EVENTS = [
    ("Spring Concert 2026", "Concert", "Dhaka Arena", dt.date(2026, 11, 21), dt.time(18, 30),
     photo("photo-1459749411175-04bf5292ceea"),
     "A night of live music featuring the best student bands and special guest artists. Doors open at 5:30 PM. "
     "Expect a full lighting show, food stalls outside the hall and a surprise closing act.",
     {"VIP": 3000, "PREMIUM": 1800, "REGULAR": 900}),
    ("Tech Talk Night: AI in Bangladesh", "Tech", "BUBT Auditorium", dt.date(2026, 11, 28), dt.time(19, 0),
     photo("photo-1505373877841-8d25f7d46678"),
     "Four industry speakers on how AI is changing software, startups and jobs, followed by a panel Q&A and "
     "networking. Certificates are given to all attendees.",
     {"VIP": 800, "REGULAR": 300}),
    ("Inter-University Futsal Cup Final", "Sports", "Rupnagar Open Theatre", dt.date(2026, 12, 5), dt.time(16, 0),
     photo("photo-1431324155629-1a6deb1dec8d"),
     "The final of this season's inter-university futsal cup. Support your team from the stands, with live "
     "commentary and a trophy ceremony afterwards.",
     {"PREMIUM": 600, "REGULAR": 250}),
    ("The Last Train: A Stage Play", "Theatre", "BUBT Auditorium", dt.date(2026, 12, 12), dt.time(18, 0),
     photo("photo-1503095396549-807759245b35"),
     "An award-winning drama about one night at a small railway station. Runs for about two hours with one "
     "interval. Recommended for ages 12 and over.",
     {"VIP": 1200, "REGULAR": 500}),
    ("Stand-Up Saturday", "Comedy", "Rupnagar Open Theatre", dt.date(2026, 12, 19), dt.time(20, 0),
     photo("photo-1501386761578-eac5c94b800a"),
     "Five of the city's best stand-up comedians in one show. Adult humour, so 16+ only.",
     {"PREMIUM": 700, "REGULAR": 400}),
    ("Winter Cultural Festival", "Festival", "Dhaka Arena", dt.date(2026, 12, 27), dt.time(15, 0),
     photo("photo-1514525253161-7a46d19cd819"),
     "A full-day celebration of music, dance, food and craft from across Bangladesh. One ticket covers every "
     "stage, with reserved seating at the main stage.",
     {"VIP": 2500, "PREMIUM": 1500, "REGULAR": 800}),
]


# gentle bow toward the stage in the two auditoriums; the open-air theatre stays flat
CURVE = {"BUBT Auditorium": 0.3, "Dhaka Arena": 0.3}


def _aisles(per_row: int) -> list[int] | None:
    """Realistic aisles for the demo layouts: one in the middle of mid-size rows, two in long rows."""
    if per_row >= 14:
        return [4, per_row - 4]
    return [per_row // 2] if per_row >= 8 else None


async def main() -> None:
    if settings.is_prod:
        # Demo accounts all share a public password, and this script empties every table: never in production.
        print("Refusing to seed: ENV=production. Demo accounts and table wiping are for development only.")
        return
    conn = await asyncpg.connect(settings.database_url)
    await conn.execute(
        "TRUNCATE staff_assignments, staff_invitations, role_requests, tickets, payments, booking_items, bookings, event_seats, events, seats, venues, users RESTART IDENTITY CASCADE"
    )
    pw = bcrypt.hashpw(b"password123", bcrypt.gensalt(10)).decode()

    async def user(name: str, email: str, role: str) -> int:
        return await conn.fetchval(
            "INSERT INTO users (name,email,password_hash,role) VALUES ($1,$2,$3,$4) RETURNING user_id",
            name, email, pw, role,
        )

    admin = await user("Admin User", "admin@eventora.test", "ADMIN")
    organizer = await user("Olivia Organizer", "organizer@eventora.test", "ORGANIZER")
    sam = await user("Sam Staff", "staff@eventora.test", "STAFF")
    await conn.execute("INSERT INTO staff_assignments (staff_id, organizer_id) VALUES ($1,$2)", sam, organizer)
    await user("Casey Customer", "customer@eventora.test", "CUSTOMER")

    venue_ids: dict[str, int] = {}
    for name, (city, address, description, image, sections) in VENUES.items():
        capacity = sum(r * n for _, r, n, _ in sections)
        vid = await conn.fetchval(
            """INSERT INTO venues (name,address,city,capacity,description,image_url,created_by,latitude,longitude,arrival_notes)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING venue_id""",
            name, address, city, capacity, description, image, admin, *GEO[name],
        )
        await conn.execute("UPDATE venues SET seat_curve = $2 WHERE venue_id = $1", vid, CURVE.get(name, 0))
        venue_ids[name] = vid
        seats = [
            (vid, section, chr(65 + r), n, seat_type, _aisles(per_row))
            for section, rows, per_row, seat_type in sections
            for r in range(rows)
            for n in range(1, per_row + 1)
        ]
        await conn.executemany(
            "INSERT INTO seats (venue_id,section,row_label,seat_number,seat_type,gap_after) VALUES ($1,$2,$3,$4,$5,$6)", seats
        )

    # the owner's own posters: seed_images.json maps an event title to an image address and wins over the built-in picture
    overrides: dict = {}
    img_file = Path(__file__).with_name("seed_images.json")
    if img_file.exists():
        overrides = json.loads(img_file.read_text(encoding="utf-8"))
        print(f"Using {len(overrides)} poster(s) from seed_images.json")
    else:
        print("no seed_images.json: using the built-in pictures")

    for title, category, venue, date, time, image, desc, prices in EVENTS:
        image = overrides.get(title, image)
        event_id = await conn.fetchval(
            """INSERT INTO events (organizer_id,venue_id,title,description,event_date,start_time,status,category,image_url)
               VALUES ($1,$2,$3,$4,$5,$6,'PUBLISHED',$7,$8) RETURNING event_id""",
            organizer, venue_ids[venue], title, desc, date, time, category, image,
        )
        for seat_type, price in prices.items():
            await conn.execute(
                """INSERT INTO event_seats (event_id, seat_id, price)
                   SELECT $1, seat_id, $3 FROM seats WHERE venue_id=$2 AND seat_type=$4""",
                event_id, venue_ids[venue], price, seat_type,
            )
    await conn.close()
    print(f"Seeded {len(VENUES)} venues and {len(EVENTS)} events.")
    print("Log in with customer@eventora.test / password123 (also admin@, organizer@, staff@).")


if __name__ == "__main__":
    asyncio.run(main())
