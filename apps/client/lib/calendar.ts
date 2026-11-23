import { Platform, Share } from 'react-native';

export interface CalendarEvent { title: string; date: string; time?: string | null; venue?: string | null; address?: string | null; url?: string }

/** Events run on Dhaka time (UTC+6). */
export function eventStart(date: string, time?: string | null): Date {
  const t = (time ?? '00:00').slice(0, 5);
  return new Date(`${String(date).slice(0, 10)}T${t}:00+06:00`);
}

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** An iCalendar file for one event. No end time is stored, so it runs 3 hours. */
export function buildIcs(e: CalendarEvent): string {
  const start = eventStart(e.date, e.time);
  const end = new Date(start.getTime() + 3 * 3600 * 1000);
  const where = [e.venue, e.address].filter(Boolean).join(', ');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Eventora//Tickets//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${stamp(start)}-${esc(e.title).slice(0, 24).replace(/\W/g, '')}@eventora`,
    `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(e.title)}`, where ? `LOCATION:${esc(where)}` : '', e.url ? `URL:${e.url}` : '',
    'END:VEVENT', 'END:VCALENDAR',
  ].filter(Boolean).join('\r\n');
}

/** Web: downloads the .ics file. Phone: opens the share sheet with the details (no calendar permission needed). */
export async function addToCalendar(e: CalendarEvent): Promise<void> {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const blob = new Blob([buildIcs(e)], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${e.title.replace(/[^\w]+/g, '-').slice(0, 40) || 'event'}.ics`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    return;
  }
  const start = eventStart(e.date, e.time);
  await Share.share({ title: e.title, message: `${e.title}\n${start.toLocaleString()}\n${[e.venue, e.address].filter(Boolean).join(', ')}` });
}

/** "Starts in 5 days 3 hours", "Starting soon", "Today". Under 24 hours is urgent. */
export function countdownText(ms: number): { text: string; urgent: boolean } {
  if (ms <= 0) return { text: 'Happening now', urgent: true };
  const h = Math.floor(ms / 3600000);
  if (h < 1) return { text: 'Starting soon', urgent: true };
  if (h < 24) return { text: `Today, starts in ${h} ${h === 1 ? 'hour' : 'hours'}`, urgent: true };
  const d = Math.floor(h / 24); const hh = h % 24;
  return { text: `Starts in ${d} ${d === 1 ? 'day' : 'days'}${hh ? ` ${hh} ${hh === 1 ? 'hour' : 'hours'}` : ''}`, urgent: false };
}
