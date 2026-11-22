import type { BookingStatus, PaymentStatus } from '@eventora/shared';

type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'dark';

const TONE: Record<BookingStatus, Tone> = { CONFIRMED: 'success', PENDING: 'warning', EXPIRED: 'neutral', CANCELLED: 'danger' };
const LABEL: Record<BookingStatus, string> = { CONFIRMED: 'Confirmed', PENDING: 'Awaiting payment', EXPIRED: 'Expired', CANCELLED: 'Cancelled' };

/** Badge text + colour for an order. A cancelled order whose payment was refunded reads "Refunded". */
export function bookingBadge(b: { status: BookingStatus; payment_status?: PaymentStatus | null }): { label: string; tone: Tone } {
  if (b.status === 'CANCELLED' && b.payment_status === 'REFUNDED') return { label: 'Refunded', tone: 'warning' };
  return { label: LABEL[b.status], tone: TONE[b.status] };
}
