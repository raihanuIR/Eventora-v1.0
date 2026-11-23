import type { EventSummary } from '@eventora/shared';
import { eventStart } from './calendar';

/** Today's date in Dhaka (events run on Dhaka time), as YYYY-MM-DD. */
export const dhakaToday = (now = Date.now()) => new Date(now + 6 * 3600 * 1000).toISOString().slice(0, 10);

const ymd = (e: EventSummary) => String(e.event_date).slice(0, 10);
const addDays = (date: string, n: number) => new Date(new Date(`${date}T12:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);
const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay(); // 0 Sunday

/** Events that have not finished (a show is counted as running for 3 hours), soonest first. */
export function upcoming(events: EventSummary[], now = Date.now()): EventSummary[] {
  return events
    .filter((e) => eventStart(ymd(e), e.start_time).getTime() + 3 * 3600000 > now)
    .sort((a, b) => eventStart(ymd(a), a.start_time).getTime() - eventStart(ymd(b), b.start_time).getTime());
}

/** The coming Friday to Sunday (today counts when it is already Friday, Saturday or Sunday). */
export function weekendRange(now = Date.now()): [string, string] {
  const today = dhakaToday(now);
  const wd = weekday(today);
  const start = wd === 5 || wd === 6 || wd === 0 ? today : addDays(today, (5 - wd + 7) % 7);
  const end = wd === 0 ? today : addDays(start, wd === 6 ? 1 : wd === 5 ? 2 : 2);
  return [start, end];
}

export const thisWeekend = (events: EventSummary[], now = Date.now()) => {
  const [a, b] = weekendRange(now);
  return upcoming(events, now).filter((e) => ymd(e) >= a && ymd(e) <= b);
};
export const next30Days = (events: EventSummary[], now = Date.now()) => {
  const end = addDays(dhakaToday(now), 30);
  return upcoming(events, now).filter((e) => ymd(e) <= end);
};
export const under500 = (events: EventSummary[], now = Date.now()) => upcoming(events, now).filter((e) => Number(e.min_price) > 0 && Number(e.min_price) <= 500);

/** The soonest event that still has seats: the one the home page features. */
export const featuredEvent = (events: EventSummary[], now = Date.now()) =>
  upcoming(events, now).find((e) => (e.available_seats ?? 1) > 0) ?? upcoming(events, now)[0] ?? null;

/** A headline that says what is actually on, never a fixed slogan. */
export function homeHeadline(events: EventSummary[], now = Date.now()): string {
  const list = upcoming(events, now);
  if (!list.length) return 'Events are coming soon';
  const today = dhakaToday(now);
  const tonight = list.find((e) => ymd(e) === today);
  if (tonight) return `Tonight in ${tonight.venue.city || 'Dhaka'}`;
  const weekend = thisWeekend(events, now)[0];
  if (weekend) return `This weekend in ${weekend.venue.city || 'Dhaka'}`;
  return `${list.length} ${list.length === 1 ? 'event' : 'events'} coming up`;
}

/** Categories that have at least one upcoming event, with counts. */
export function liveCategories(events: EventSummary[], now = Date.now()): { category: string; count: number }[] {
  const m = new Map<string, number>();
  upcoming(events, now).forEach((e) => m.set(e.category, (m.get(e.category) ?? 0) + 1));
  return [...m.entries()].map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count);
}

export interface Suggestion { kind: 'event' | 'venue' | 'category'; id: string | number; label: string; sub?: string }

/** Matches while typing: events by title, venues by name, categories. Done on the data the page already has. */
export function suggest(query: string, events: EventSummary[], venues: { venue_id: number; name: string; city: string }[], limit = 8): Suggestion[] {
  const q = query.trim().toLowerCase();
  if (q.length < 1) return [];
  const out: Suggestion[] = [];
  upcoming(events).filter((e) => e.title.toLowerCase().includes(q)).slice(0, 4)
    .forEach((e) => out.push({ kind: 'event', id: e.event_id, label: e.title, sub: `${ymd(e)} · ${e.venue.name}` }));
  venues.filter((v) => v.name.toLowerCase().includes(q)).slice(0, 3)
    .forEach((v) => out.push({ kind: 'venue', id: v.venue_id, label: v.name, sub: v.city }));
  [...new Set(events.map((e) => e.category))].filter((c) => c.toLowerCase().includes(q)).slice(0, 2)
    .forEach((c) => out.push({ kind: 'category', id: c, label: c, sub: 'Category' }));
  return out.slice(0, limit);
}
