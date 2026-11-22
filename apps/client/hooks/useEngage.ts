import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { SOCKET_EVENTS, type Engagement } from '@eventora/shared';
import { api } from '../lib/api';
import { API_URL } from '../lib/config';

/**
 * Polls and Q&A for an event. The socket only says "something changed"; the data itself is re-fetched through the
 * authenticated API. A slow timer also refreshes it, so it still updates if the socket is blocked.
 */
export function useEngage(eventId: number | null, enabled = true) {
  const [data, setData] = useState<Engagement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reload = useCallback(async () => {
    if (eventId == null) return;
    try {
      setData(await api.engage(eventId));
      setError(null);
    } catch (e: any) {
      setError(e.message ?? 'Could not load');
    }
  }, [eventId]);

  useEffect(() => {
    if (eventId == null || !enabled) return;
    reload();
    // several changes in a row (votes!) collapse into one fetch
    const nudge = () => {
      if (timer.current) return;
      timer.current = setTimeout(() => { timer.current = null; reload(); }, 400);
    };
    const socket = io(API_URL, { transports: ['websocket'] });
    socket.on('connect', () => socket.emit(SOCKET_EVENTS.JOIN_EVENT, eventId));
    socket.on(SOCKET_EVENTS.ENGAGE_UPDATE, (p: { event_id: number }) => { if (p.event_id === eventId) nudge(); });
    const interval = setInterval(reload, 20000);
    return () => {
      clearInterval(interval);
      if (timer.current) { clearTimeout(timer.current); timer.current = null; }
      socket.emit(SOCKET_EVENTS.LEAVE_EVENT, eventId);
      socket.disconnect();
    };
  }, [eventId, enabled, reload]);

  return { data, error, reload };
}
