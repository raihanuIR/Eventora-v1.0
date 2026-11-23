import { Platform, Share } from 'react-native';
import { API_URL } from './config';

/** The public address of an event page, on the website. */
export function eventUrl(eventId: number): string {
  const origin = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : (API_URL || '').replace(/\/$/, '');
  return `${origin}/events/${eventId}`;
}

/** Copies text on the web; opens the share sheet on a phone. Returns what happened, so the screen can say so. */
export async function copyOrShare(text: string, title = 'Eventora'): Promise<'copied' | 'shared' | 'failed'> {
  try {
    if (Platform.OS === 'web') {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        return 'copied';
      }
      return 'failed';
    }
    await Share.share({ title, message: text });
    return 'shared';
  } catch {
    return 'failed';
  }
}

/** Opens the system share dialog when there is one (phones, and some browsers); otherwise copies the link. */
export async function shareLink(url: string, title = 'Eventora'): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (Platform.OS === 'web') {
      const nav: any = typeof navigator !== 'undefined' ? navigator : null;
      if (nav?.share) { await nav.share({ title, url }); return 'shared'; }
      const r = await copyOrShare(url, title);
      return r === 'copied' ? 'copied' : 'failed';
    }
    await Share.share({ title, message: url });
    return 'shared';
  } catch (e) {
    return (e as Error)?.name === 'AbortError' ? 'shared' : 'failed'; // closing the share dialog is not an error
  }
}

/** Shares a group of tickets as plain text: event, seats and codes. */
export async function shareTickets(tickets: { event_title?: string; section?: string; row_label?: string; seat_number?: number; ticket_id: number; qr_code: string }[]): Promise<void> {
  if (!tickets.length) return;
  const lines = tickets.map((t) => `${t.section ? `${t.section} Row ${t.row_label} Seat ${t.seat_number}` : `Ticket #${t.ticket_id}`}: ${t.qr_code}`);
  const title = tickets[0].event_title ?? 'Eventora tickets';
  await copyOrShare(`${title}\n${lines.join('\n')}`, title);
}
