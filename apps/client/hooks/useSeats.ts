import { useCallback, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { SOCKET_EVENTS, type EventSeat, type SeatUpdatePayload } from '@eventora/shared';
import { api } from '../lib/api';
import { API_URL } from '../lib/config';

/** Loads the seat map and keeps it live over a WebSocket (FR4, NFR4). */
export function useSeats(eventId: number | null) {
  const [seats, setSeats] = useState<EventSeat[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (eventId == null) return;
    setLoading(true);
    try {
      setSeats(await api.seats(eventId));
      setError(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    setSeats([]);
    if (eventId == null) return;
    reload();

    const socket = io(API_URL, { transports: ['websocket'] });
    socket.on('connect', () => socket.emit(SOCKET_EVENTS.JOIN_EVENT, eventId));
    socket.on(SOCKET_EVENTS.SEAT_UPDATE, (p: SeatUpdatePayload) => {
      if (p.event_id !== eventId) return;
      const ids = new Set(p.event_seat_ids);
      setSeats((prev) => prev.map((s) => (ids.has(s.event_seat_id) ? { ...s, status: p.status } : s)));
    });
    return () => {
      socket.emit(SOCKET_EVENTS.LEAVE_EVENT, eventId);
      socket.disconnect();
    };
  }, [eventId, reload]);

  return { seats, loading, error, reload };
}
