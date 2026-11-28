import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../lib/api';
import { loadMuted, setMuted as saveMuted, signal, type ScanKind } from '../lib/scanFeedback';
import { getItem, setItem } from '../lib/storage';

export interface GateEvent {
  event_id: number; title: string; event_date: string; start_time: string; venue_name: string;
  live: boolean;
  /** on today or running now: only these can be checked into */
  open: boolean;
  sold: number; checked_in: number;
}
export interface GateScan { ticket_id: number; used_at: string; holder: string; seat: string; seat_type: string; scanned_by?: string | null }
export interface ScanOutcome {
  id: number;
  kind: ScanKind;
  code: string;
  /** the big word on the result screen */
  title: string;
  /** who / what, readable from arm's length */
  subtitle?: string;
  detail?: string;
  at: Date;
}

const clockOf = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

/** Turns an API reply (or error) into what the gate screen shows. */
export function classify(code: string, res: any | null, err: ApiError | null): Omit<ScanOutcome, 'id' | 'at' | 'code'> {
  if (res?.valid) {
    return {
      kind: 'VALID', title: 'VALID',
      subtitle: res.holder || res.attendee_name || res.customer_name || undefined,
      detail: [res.seat, res.seat_type].filter(Boolean).join(' · ') || undefined,
    };
  }
  const body = err?.body ?? {};
  switch (body.code) {
    case 'ALREADY_USED':
      return {
        kind: 'ALREADY_USED', title: 'ALREADY USED',
        subtitle: [body.holder, body.used_at ? `First scan ${clockOf(body.used_at)}` : ''].filter(Boolean).join(' · ') || undefined,
        detail: body.used_by ? `Scanned by ${body.used_by}` : undefined,
      };
    case 'WRONG_EVENT':
      return { kind: 'WRONG_EVENT', title: 'WRONG EVENT', subtitle: body.ticket_event ? `This ticket is for ${body.ticket_event}` : err?.message };
    default:
      return { kind: 'INVALID', title: 'INVALID', subtitle: err?.message ?? 'Not a valid ticket' };
  }
}

const CHOICE_KEY = 'eventora.gateEvent';
const today = () => new Date().toDateString();

/** The event this device was set to earlier today, if any. */
async function rememberedChoice(): Promise<number | null> {
  try {
    const saved = JSON.parse((await getItem(CHOICE_KEY)) ?? 'null');
    return saved?.day === today() ? saved.id : null;
  } catch { return null; }
}

/**
 * Everything the gate screens share: the staff member's events, the live check-in count, the latest scans, scanning itself
 * (with a queue for when the network drops) and sound/vibration feedback.
 */
export function useGate() {
  const [events, setEvents] = useState<GateEvent[] | null>(null);
  const [eventId, setEventId] = useState<number | null>(null);
  const [stats, setStats] = useState<{ sold: number; checked_in: number } | null>(null);
  const [recent, setRecent] = useState<GateScan[]>([]);
  const [outcomes, setOutcomes] = useState<ScanOutcome[]>([]);
  const [pending, setPending] = useState(0);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [muted, setMutedState] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const seq = useRef(0);
  const last = useRef({ code: '', t: 0 });
  const queue = useRef<{ code: string; eventId: number | null }[]>([]);
  const eventRef = useRef<number | null>(null);
  eventRef.current = eventId;
  const openRef = useRef(false);
  const isOpen = events?.find((e) => e.event_id === eventId)?.open ?? false;
  useEffect(() => { openRef.current = isOpen; }, [isOpen]);
  const picked = useRef<number | null>(null); // chosen by the person, not by default

  useEffect(() => { loadMuted().then(setMutedState); }, []);
  const toggleMute = useCallback(() => { setMutedState((m) => { void saveMuted(!m); return !m; }); }, []);

  const loadEvents = useCallback(async () => {
    try {
      const list = await api.gateEvents();
      picked.current ??= await rememberedChoice();
      setEvents(list); setOffline(false); setError(null);
      const choice = list.find((e) => e.event_id === picked.current);
      // keep the person's choice, then an event that is open now; otherwise show the first (today's come first)
      setEventId((cur) => (choice ?? list.find((e) => e.event_id === cur && e.open) ?? list[0])?.event_id ?? null);
    } catch (e) {
      if ((e as ApiError).status === 0) setOffline(true); else setError((e as Error).message);
      setEvents((cur) => cur ?? []);
    }
  }, []);

  const refresh = useCallback(async () => {
    const id = eventRef.current;
    if (id == null) return;
    try {
      const [s, r] = await Promise.all([api.gateStats(id), api.gateScans(id)]);
      if (eventRef.current === id) { setStats(s); setRecent(r); }
      setOffline(false);
    } catch (e) { if ((e as ApiError).status === 0) setOffline(true); }
  }, []);

  useEffect(() => { loadEvents(); const t = setInterval(loadEvents, 60000); return () => clearInterval(t); }, [loadEvents]);
  useEffect(() => { setStats(null); setRecent([]); refresh(); const t = setInterval(refresh, 10000); return () => clearInterval(t); }, [eventId, refresh]);

  /** Switches the gate to another event. Only a choice of an open event is remembered, so a reload never lands
      on a day that can't be scanned. */
  const selectEvent = useCallback((id: number) => {
    picked.current = id;
    setEventId(id);
    if (events?.find((e) => e.event_id === id)?.open) void setItem(CHOICE_KEY, JSON.stringify({ id, day: today() }));
  }, [events]);

  const record = useCallback((code: string, fields: Omit<ScanOutcome, 'id' | 'at' | 'code'>) => {
    const outcome: ScanOutcome = { id: ++seq.current, code, at: new Date(), ...fields };
    setOutcomes((o) => [outcome, ...o].slice(0, 50));
    void signal(outcome.kind);
    return outcome;
  }, []);

  /** Checks one code. Returns the outcome to show, or null when it was ignored (blank, the camera re-read it, or
      the selected event is not open: a ticket must never be used up days early by mistake). */
  const validate = useCallback(async (raw: string): Promise<ScanOutcome | null> => {
    const code = raw.trim();
    if (!code || !openRef.current) return null;
    const now = Date.now();
    if (last.current.code === code && now - last.current.t < 4000) return null; // a camera reads the same QR many times
    last.current = { code, t: now };
    setBusy(true);
    try {
      const res = await api.validateTicket(code, eventRef.current ?? undefined);
      setOffline(false);
      const out = record(code, classify(code, res, null));
      void refresh();
      return out;
    } catch (e) {
      const err = e as ApiError;
      if (err.status === 0) {
        // No network: never claim the ticket is valid. Keep the code and check it as soon as we are back online.
        setOffline(true);
        queue.current.push({ code, eventId: eventRef.current });
        setPending(queue.current.length);
        return record(code, { kind: 'PENDING', title: 'PENDING', subtitle: 'No connection. Saved, will be checked when back online.' });
      }
      const out = record(code, classify(code, null, err));
      void refresh();
      return out;
    } finally { setBusy(false); }
  }, [record, refresh]);

  // Replay the saved codes, in order, while the network is back.
  useEffect(() => {
    if (pending === 0) return;
    let alive = true;
    const t = setInterval(async () => {
      if (!alive || queue.current.length === 0) return;
      const item = queue.current[0];
      try {
        const res = await api.validateTicket(item.code, item.eventId ?? undefined);
        queue.current.shift(); setOffline(false);
        record(item.code, { ...classify(item.code, res, null), subtitle: `Checked after reconnecting · ${res.holder ?? ''}`.replace(/ · $/, '') });
      } catch (e) {
        const err = e as ApiError;
        if (err.status === 0) return; // still offline: try again on the next tick
        queue.current.shift(); setOffline(false);
        record(item.code, classify(item.code, null, err));
      }
      setPending(queue.current.length);
      void refresh();
    }, 5000);
    return () => { alive = false; clearInterval(t); };
  }, [pending, record, refresh]);

  const current = events?.find((e) => e.event_id === eventId) ?? null;
  return { events, current, eventId, selectEvent, stats, recent, outcomes, pending, offline, busy, muted, toggleMute, error, validate, refresh, reload: loadEvents };
}
