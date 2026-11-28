import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { SOCKET_EVENTS } from '@eventora/shared';
import { api } from '../lib/api';
import { API_URL } from '../lib/config';

export type DoorState = 'IN' | 'EXPECTED' | 'EMPTY';
export interface GateSeat {
  event_seat_id: number;
  section: string;
  row_label: string;
  seat_number: number;
  seat_type: string;
  gap_after?: number[] | null;
  price: number;
  state: DoorState;
  used_at: string | null;
}
export interface GateSeatMap { category: string | null; seat_curve: number | null; seats: GateSeat[] }

const FRESH_MS = 6000;

/**
 * The check-in state of every seat, kept live: a scan at any gate sends a signal over the WebSocket and the map is
 * fetched again. A slow poll covers a socket that is down. `fresh` holds the seats that just walked in.
 */
export function useGateMap(eventId: number | null, onChange?: () => void) {
  // both are tagged with their event, so switching events never shows the previous room
  const [loaded, setLoaded] = useState<{ eventId: number; map: GateSeatMap } | null>(null);
  const [failed, setFailed] = useState<number | null>(null);
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  const seen = useRef<Set<number> | null>(null);
  const request = useRef(0);
  const changed = useRef(onChange);
  useEffect(() => { changed.current = onChange; }, [onChange]);

  const load = useCallback(async () => {
    if (eventId == null) return;
    const mine = ++request.current;
    try {
      const next = await api.gateSeats(eventId);
      if (mine !== request.current) return; // a newer request answered, or the event changed
      const inside = new Set(next.seats.filter((s) => s.state === 'IN').map((s) => s.event_seat_id));
      const before = seen.current;
      seen.current = inside;
      if (before) {
        const arrived = [...inside].filter((id) => !before.has(id));
        if (arrived.length) setFresh(new Set(arrived));
      }
      setLoaded({ eventId, map: next });
      setFailed(null);
    } catch {
      if (mine === request.current) setFailed(eventId); // keep showing the last map, but say it is old
    }
  }, [eventId]);

  useEffect(() => {
    if (!fresh.size) return;
    const t = setTimeout(() => setFresh(new Set()), FRESH_MS);
    return () => clearTimeout(t);
  }, [fresh]);

  useEffect(() => {
    seen.current = null;
    if (eventId == null) return;
    void load();

    let wait: ReturnType<typeof setTimeout> | undefined;
    const soon = () => { // several scans in a row become one fetch
      clearTimeout(wait);
      wait = setTimeout(() => { void load(); changed.current?.(); }, 300);
    };
    const socket = io(API_URL, { transports: ['websocket'] });
    socket.on('connect', () => { socket.emit(SOCKET_EVENTS.JOIN_EVENT, eventId); void load(); });
    socket.on(SOCKET_EVENTS.GATE_UPDATE, (p: { event_id: number }) => { if (p.event_id === eventId) soon(); });
    const poll = setInterval(load, 15000);
    return () => {
      request.current += 1;
      clearTimeout(wait);
      clearInterval(poll);
      socket.emit(SOCKET_EVENTS.LEAVE_EVENT, eventId);
      socket.disconnect();
    };
  }, [eventId, load]);

  const map = loaded && loaded.eventId === eventId ? loaded.map : null;
  return { map, stale: eventId != null && failed === eventId, fresh };
}
