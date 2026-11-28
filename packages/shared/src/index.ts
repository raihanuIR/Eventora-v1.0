export type Role = 'CUSTOMER' | 'ORGANIZER' | 'ADMIN' | 'STAFF';
export type EventStatus = 'DRAFT' | 'PUBLISHED' | 'CANCELLED' | 'COMPLETED';
export type SeatStatus = 'AVAILABLE' | 'HELD' | 'BOOKED';
export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'EXPIRED' | 'CANCELLED';
export type PaymentStatus = 'INITIATED' | 'SUCCESS' | 'FAILED' | 'REFUNDED';
export type TicketStatus = 'VALID' | 'USED' | 'CANCELLED';

export interface User {
  user_id: number;
  name: string;
  email: string;
  phone?: string;
  role: Role;
  /** false until the email link is opened (or Google sign-in). Absent on older sessions. */
  email_verified?: boolean;
}

export interface Venue {
  venue_id: number;
  name: string;
  address: string;
  city: string;
  capacity: number;
  description?: string | null;
  image_url?: string | null;
  upcoming_events?: number;
  /** where the venue is on the map; both set or both missing */
  latitude?: number | null;
  longitude?: number | null;
  /** gate, parking, landmark, nearest bus stop (up to 500 characters) */
  arrival_notes?: string | null;
  /** how much seat rows bow toward the stage: 0 flat, 1 strongly curved */
  seat_curve?: number | null;
}

export interface VenueDetail extends Venue {
  sections: { section: string; seat_type: string; seats: number; rows?: number; seats_per_row?: number }[];
  events: EventSummary[];
}

export interface EventSummary {
  event_id: number;
  title: string;
  description: string;
  event_date: string; // YYYY-MM-DD
  start_time: string; // HH:mm
  status: EventStatus;
  venue: Venue;
  category: string;
  image_url?: string | null;
  min_price?: number | null;
  max_price?: number | null;
  available_seats?: number;
  total_seats?: number;
}

export interface PriceTier {
  seat_type: string;
  min_price: number;
  max_price: number;
  total: number;
  available: number;
}

export type SponsorTier = 'TITLE' | 'GOLD' | 'SILVER' | 'BRONZE' | 'PARTNER';

export interface Sponsor {
  sponsor_id: number;
  name: string;
  tier: SponsorTier;
  logo_url?: string | null;
  link_url?: string | null;
  sort_order?: number;
}

export interface EventDetail extends EventSummary {
  organizer_name: string;
  tiers: PriceTier[];
  sponsors?: Sponsor[];
}

export interface EventSeat {
  event_seat_id: number;
  seat_id: number;
  section: string;
  row_label: string;
  seat_number: number;
  seat_type: string;
  price: number;
  status: SeatStatus;
  /** Optional aisles: seat numbers in this row after which the map leaves a gap. */
  gap_after?: number[] | null;
}

export interface Booking {
  booking_id: number;
  event_id: number;
  total_amount: number;
  status: BookingStatus;
  created_at: string;
  expires_at: string;
  /** latest payment status; REFUNDED once a cancelled booking's money is recorded as returned */
  payment_status?: PaymentStatus | null;
  // present on the order endpoints
  event_title?: string;
  event_date?: string;
  start_time?: string;
  category?: string;
  image_url?: string | null;
  venue_name?: string;
  venue_address?: string | null;
  venue_lat?: number | null;
  venue_lng?: number | null;
  venue_notes?: string | null;
  venue_city?: string;
  seat_count?: number;
  seats?: { event_seat_id: number; section: string; row_label: string; seat_number: number; seat_type: string; price: number; attendee_name?: string | null }[];
}

export interface Ticket {
  ticket_id: number;
  booking_item_id: number;
  qr_code: string;
  status: TicketStatus;
  issued_at: string;
  used_at?: string | null;
  booking_id?: number;
  section?: string;
  row_label?: string;
  seat_number?: number;
  seat_type?: string;
  event_title?: string;
  event_date?: string;
  start_time?: string;
  category?: string;
  venue_name?: string;
  venue_address?: string | null;
  venue_city?: string | null;
  venue_lat?: number | null;
  venue_lng?: number | null;
  /** name printed on the badge; set at checkout or edited on the ticket */
  attendee_name?: string | null;
  /** the account holder (staff lookups only) */
  customer_name?: string;
  /** the holder's own rating/comment for the event (set after check-in) */
  feedback_rating?: number | null;
  feedback_comment?: string | null;
  /** the event's sponsors, printed at the foot of tickets */
  sponsors?: { name: string; tier: SponsorTier; logo_url?: string | null }[];
}

/** How long a seat stays held during checkout (seconds). FR6 / FR8 */
export const SEAT_HOLD_SECONDS = 600;
/** Max seats per booking. */
export const MAX_SEATS_PER_BOOKING = 8;

/** Socket.IO event names (NFR4: real-time seat map). */
export const SOCKET_EVENTS = {
  JOIN_EVENT: 'event:join',
  LEAVE_EVENT: 'event:leave',
  SEAT_UPDATE: 'seat:update',
  ENGAGE_UPDATE: 'engage:update',
  GATE_UPDATE: 'gate:update',
} as const;

export interface SeatUpdatePayload {
  event_id: number;
  event_seat_ids: number[];
  status: SeatStatus;
}

/** Redis key used for the temporary seat lock. */
export const seatLockKey = (eventId: number, eventSeatId: number) =>
  `lock:event:${eventId}:seat:${eventSeatId}`;

/** Live Q&A and polls (GET /events/:id/engage). */
export interface PollOption { option_id: number; label: string; votes: number }
export interface Poll {
  poll_id: number;
  question: string;
  status: 'OPEN' | 'CLOSED';
  options: PollOption[];
  my_vote: number | null;
  total_votes: number;
}
export interface LiveQuestion {
  question_id: number;
  body: string;
  answered: boolean;
  created_at: string;
  author: string;
  mine: boolean;
  upvotes: number;
  i_upvoted: boolean;
}
export interface Engagement {
  can_participate: boolean;
  can_manage: boolean;
  polls: Poll[];
  questions: LiveQuestion[];
}
