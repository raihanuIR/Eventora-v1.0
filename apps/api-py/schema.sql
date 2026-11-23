-- Eventora schema (matches Database_Design_with_ER_Diagram.pdf)
CREATE TABLE IF NOT EXISTS users (
  user_id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'CUSTOMER' CHECK (role IN ('CUSTOMER','ORGANIZER','ADMIN','STAFF')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Email verification: the admin email is only promoted once it is verified.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS email_verification_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_email_verification_user ON email_verification_tokens(user_id);
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_password_reset_user ON password_reset_tokens(user_id);
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;
-- Admin tools: when a person was last active, suspension, and when an event went on sale.
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS suspended_by INT REFERENCES users(user_id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS venues (
  venue_id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  address TEXT,
  city TEXT,
  capacity INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS events (
  event_id SERIAL PRIMARY KEY,
  organizer_id INT NOT NULL REFERENCES users(user_id),
  venue_id INT NOT NULL REFERENCES venues(venue_id),
  title TEXT NOT NULL,
  description TEXT,
  event_date DATE NOT NULL,
  start_time TIME NOT NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PUBLISHED','CANCELLED','COMPLETED'))
);

CREATE TABLE IF NOT EXISTS seats (
  seat_id SERIAL PRIMARY KEY,
  venue_id INT NOT NULL REFERENCES venues(venue_id),
  section TEXT NOT NULL,
  row_label TEXT NOT NULL,
  seat_number INT NOT NULL,
  seat_type TEXT NOT NULL DEFAULT 'REGULAR',
  UNIQUE (venue_id, section, row_label, seat_number)
);

CREATE TABLE IF NOT EXISTS event_seats (
  event_seat_id SERIAL PRIMARY KEY,
  event_id INT NOT NULL REFERENCES events(event_id),
  seat_id INT NOT NULL REFERENCES seats(seat_id),
  price NUMERIC(10,2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN ('AVAILABLE','HELD','BOOKED')),
  UNIQUE (event_id, seat_id)
);

CREATE TABLE IF NOT EXISTS bookings (
  booking_id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(user_id),
  event_id INT NOT NULL REFERENCES events(event_id),
  total_amount NUMERIC(10,2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','CONFIRMED','EXPIRED','CANCELLED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS booking_items (
  booking_item_id SERIAL PRIMARY KEY,
  booking_id INT NOT NULL REFERENCES bookings(booking_id),
  event_seat_id INT NOT NULL REFERENCES event_seats(event_seat_id),
  price NUMERIC(10,2) NOT NULL
);

CREATE TABLE IF NOT EXISTS payments (
  payment_id SERIAL PRIMARY KEY,
  booking_id INT NOT NULL REFERENCES bookings(booking_id),
  transaction_ref TEXT UNIQUE,
  amount NUMERIC(10,2) NOT NULL,
  method TEXT,
  status TEXT NOT NULL DEFAULT 'INITIATED' CHECK (status IN ('INITIATED','SUCCESS','FAILED','REFUNDED')),
  paid_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS tickets (
  ticket_id SERIAL PRIMARY KEY,
  booking_item_id INT NOT NULL UNIQUE REFERENCES booking_items(booking_item_id),
  qr_code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'VALID' CHECK (status IN ('VALID','USED','CANCELLED')),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  used_at TIMESTAMPTZ,
  validated_by INT REFERENCES users(user_id)
);

CREATE INDEX IF NOT EXISTS idx_event_seats_event ON event_seats(event_id);
CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings(user_id);
CREATE INDEX IF NOT EXISTS idx_bookings_expiry ON bookings(status, expires_at);

-- Added for the richer event pages (safe to re-run)
ALTER TABLE events ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'Other';
ALTER TABLE events ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE venues ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE venues ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE venues ADD COLUMN IF NOT EXISTS created_by INT REFERENCES users(user_id) ON DELETE SET NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ;
ALTER TABLE events ADD COLUMN IF NOT EXISTS terms_version TEXT;

-- Reminders / follow-ups (one email per ticket holder per event, tracked so batches can resume)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='events' AND column_name='followup_sent_at') THEN
    ALTER TABLE events ADD COLUMN reminder_sent_at TIMESTAMPTZ, ADD COLUMN followup_sent_at TIMESTAMPTZ;
    UPDATE events SET reminder_sent_at = now()
     WHERE ((event_date + start_time) AT TIME ZONE 'Asia/Dhaka') <= now();
    UPDATE events SET followup_sent_at = now()
     WHERE ((event_date + start_time) AT TIME ZONE 'Asia/Dhaka') + interval '6 hours' <= now();
  END IF;
END $$;
CREATE TABLE IF NOT EXISTS event_notifications (
  event_id INT NOT NULL REFERENCES events(event_id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('reminder','followup')),
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, user_id, kind)
);
CREATE INDEX IF NOT EXISTS idx_event_notifications_sent ON event_notifications(sent_at);

CREATE TABLE IF NOT EXISTS event_sponsors (
  sponsor_id SERIAL PRIMARY KEY,
  event_id INT NOT NULL REFERENCES events(event_id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  tier TEXT NOT NULL DEFAULT 'PARTNER' CHECK (tier IN ('TITLE','GOLD','SILVER','BRONZE','PARTNER')),
  logo_url TEXT,
  link_url TEXT,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_event_sponsors_event ON event_sponsors(event_id);
CREATE TABLE IF NOT EXISTS event_feedback (
  ticket_id INT PRIMARY KEY REFERENCES tickets(ticket_id) ON DELETE CASCADE,
  event_id INT NOT NULL REFERENCES events(event_id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_event_feedback_event ON event_feedback(event_id);
CREATE TABLE IF NOT EXISTS polls (
  poll_id SERIAL PRIMARY KEY,
  event_id INT NOT NULL REFERENCES events(event_id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','CLOSED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_polls_event ON polls(event_id);
CREATE TABLE IF NOT EXISTS poll_options (
  option_id SERIAL PRIMARY KEY,
  poll_id INT NOT NULL REFERENCES polls(poll_id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  position INT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_poll_options_poll ON poll_options(poll_id);
CREATE TABLE IF NOT EXISTS poll_votes (
  poll_id INT NOT NULL REFERENCES polls(poll_id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  option_id INT NOT NULL REFERENCES poll_options(option_id) ON DELETE CASCADE,
  voted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (poll_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_poll_votes_option ON poll_votes(option_id);
CREATE TABLE IF NOT EXISTS questions (
  question_id SERIAL PRIMARY KEY,
  event_id INT NOT NULL REFERENCES events(event_id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  answered BOOLEAN NOT NULL DEFAULT FALSE,
  hidden BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_questions_event ON questions(event_id);
CREATE TABLE IF NOT EXISTS question_upvotes (
  question_id INT NOT NULL REFERENCES questions(question_id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  PRIMARY KEY (question_id, user_id)
);

-- Attendee names for printed badges: entered at checkout (booking_items), copied to the ticket on payment,
-- and editable on the ticket afterwards.
ALTER TABLE booking_items ADD COLUMN IF NOT EXISTS attendee_name TEXT;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS attendee_name TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS platform_fee NUMERIC(10,2) NOT NULL DEFAULT 0;
-- Refunds are recorded in the app: REFUNDED status + when it happened.
ALTER TABLE payments ADD COLUMN IF NOT EXISTS refunded_at TIMESTAMPTZ;
ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_status_check;
ALTER TABLE payments ADD CONSTRAINT payments_status_check CHECK (status IN ('INITIATED','SUCCESS','FAILED','REFUNDED'));

CREATE TABLE IF NOT EXISTS payouts (
  payout_id SERIAL PRIMARY KEY,
  organizer_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL DEFAULT 'BANK',
  reference TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  recorded_by INT REFERENCES users(user_id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Role requests and staff invitations
CREATE TABLE IF NOT EXISTS role_requests (
  request_id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  requested_role TEXT NOT NULL DEFAULT 'ORGANIZER' CHECK (requested_role IN ('ORGANIZER')),
  message TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED','CANCELLED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at TIMESTAMPTZ,
  decided_by INT REFERENCES users(user_id) ON DELETE SET NULL,
  decision_note TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_role_request_pending ON role_requests(user_id) WHERE status = 'PENDING';

CREATE TABLE IF NOT EXISTS staff_invitations (
  invitation_id SERIAL PRIMARY KEY,
  organizer_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  invitee_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  message TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ACCEPTED','DECLINED','CANCELLED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  responded_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_invite_pending ON staff_invitations(organizer_id, invitee_id) WHERE status = 'PENDING';

-- Which organizers a staff member works for. organizer_id NULL = all events (set by an admin).
CREATE TABLE IF NOT EXISTS staff_assignments (
  assignment_id SERIAL PRIMARY KEY,
  staff_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  organizer_id INT REFERENCES users(user_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (staff_id, organizer_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_staff_global ON staff_assignments(staff_id) WHERE organizer_id IS NULL;

-- When an event went on sale (used by the admin activity feed). After the events table exists.
ALTER TABLE events ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;
UPDATE events SET published_at = terms_accepted_at
 WHERE published_at IS NULL AND terms_accepted_at IS NOT NULL AND status IN ('PUBLISHED','COMPLETED');

-- Venue map: where the venue is and how to get in. Both coordinates are set, or neither.
ALTER TABLE venues ADD COLUMN IF NOT EXISTS latitude NUMERIC(9,6);
ALTER TABLE venues ADD COLUMN IF NOT EXISTS longitude NUMERIC(9,6);
ALTER TABLE venues ADD COLUMN IF NOT EXISTS arrival_notes TEXT;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'venues_lat_chk') THEN
    ALTER TABLE venues ADD CONSTRAINT venues_lat_chk CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'venues_lng_chk') THEN
    ALTER TABLE venues ADD CONSTRAINT venues_lng_chk CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'venues_pair_chk') THEN
    ALTER TABLE venues ADD CONSTRAINT venues_pair_chk CHECK ((latitude IS NULL) = (longitude IS NULL));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'venues_notes_chk') THEN
    ALTER TABLE venues ADD CONSTRAINT venues_notes_chk CHECK (arrival_notes IS NULL OR char_length(arrival_notes) <= 500);
  END IF;
END $$;

-- Organizer home: remember when an event's link was first copied or shared (the "share it" checklist step).
ALTER TABLE events ADD COLUMN IF NOT EXISTS shared_at TIMESTAMPTZ;

-- Seat map shape: optional aisles (seat numbers after which a gap is drawn) and how much the rows curve toward the stage.
ALTER TABLE seats ADD COLUMN IF NOT EXISTS gap_after INT[];
ALTER TABLE venues ADD COLUMN IF NOT EXISTS seat_curve NUMERIC(3,2) NOT NULL DEFAULT 0;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'venues_curve_chk') THEN
    ALTER TABLE venues ADD CONSTRAINT venues_curve_chk CHECK (seat_curve >= 0 AND seat_curve <= 1);
  END IF;
END $$;
