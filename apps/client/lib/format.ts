const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Accepts "2026-12-20" or a full ISO timestamp; reads only the date part (no timezone shifts). */
export function parseDate(value: string): Date {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

export const formatMoney = (n: number | string | null | undefined) =>
  n == null ? '' : `৳${Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;

export function formatDate(value: string) {
  const d = parseDate(value);
  return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function dayMonth(value: string) {
  const d = parseDate(value);
  return { day: String(d.getDate()), month: MONTHS[d.getMonth()].toUpperCase() };
}

/** "18:30:00" -> "6:30 PM" */
export function formatTime(value?: string | null) {
  if (!value) return '';
  const [h, m] = value.split(':').map(Number);
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

export const isPast = (dateValue: string) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return parseDate(dateValue) < today;
};

/** "3 hours ago", "yesterday", "Never" for a missing value. */
export function timeAgo(value?: string | null): string {
  if (!value) return 'Never';
  const then = new Date(value).getTime(); // a full timestamp, not just the date
  if (Number.isNaN(then)) return 'Never';
  const mins = Math.floor((Date.now() - then) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} ${hrs === 1 ? 'hour' : 'hours'} ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days} days ago`;
  return formatDate(value);
}

export const seatLabel = (s: { section: string; row_label: string; seat_number: number }) =>
  `${s.section} · Row ${s.row_label} · Seat ${s.seat_number}`;
