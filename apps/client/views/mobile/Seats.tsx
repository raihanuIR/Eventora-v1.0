import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { MAX_SEATS_PER_BOOKING, type EventDetail, type EventSeat } from '@eventora/shared';
import { api, ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { formatDate, formatMoney, formatTime } from '../../lib/format';
import { clearSelection, loadSelection, saveSelection } from '../../lib/selection';
import { colors, radius, shadow, tierColorFor } from '../../lib/theme';
import { useSeats } from '../../hooks/useSeats';
import { SeatMap, stageLabelFor } from '../../components/SeatMap';
import { Icon } from '../../components/Icon';
import { BestSeatsPicker, Toast } from '../../components/SeatTools';
import { AppBar } from '../../components/mobile/AppBar';
import { Button, ErrorText, Skeleton } from '../../components/ui';

/** Android app: seat picking. Full-width map on top, a bottom sheet with your seats and the checkout button. */
export default function MobileSeats({ eventId }: { eventId: number }) {
  const router = useRouter();
  const { user } = useAuth();
  const { seats, loading, error: loadError, reload } = useSeats(eventId);
  const [event, setEvent] = useState<EventDetail | null>(null);
  const [selected, setSelected] = useState<Set<number>>(() => new Set(loadSelection(eventId)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mapH, setMapH] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const clearToast = useCallback(() => setToast(null), []);

  useEffect(() => { api.event(eventId).then(setEvent).catch(() => {}); }, [eventId]);

  // drop seats somebody else just took (live updates)
  useEffect(() => {
    if (!seats.length) return;
    setSelected((prev) => {
      const gone = [...prev].map((id) => seats.find((s) => s.event_seat_id === id)).filter((s): s is EventSeat => !!s && s.status !== 'AVAILABLE');
      if (!gone.length) return prev;
      // the others stay chosen; say which seats went
      const names = gone.map((s) => `${s.row_label}${s.seat_number}`).join(', ');
      setToast(gone.length === 1 ? `Seat ${names} was just taken` : `Seats ${names} were just taken`);
      const goneIds = new Set(gone.map((s) => s.event_seat_id));
      return new Set([...prev].filter((id) => !goneIds.has(id)));
    });
  }, [seats]);

  const chosen = useMemo(() => seats.filter((s) => selected.has(s.event_seat_id)), [seats, selected]);
  const total = chosen.reduce((sum, s) => sum + Number(s.price), 0);

  const toggle = useCallback((seat: EventSeat) => {
    setError(null);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(seat.event_seat_id)) next.delete(seat.event_seat_id);
      else if (next.size >= MAX_SEATS_PER_BOOKING) { setError(`You can book up to ${MAX_SEATS_PER_BOOKING} seats at a time.`); return prev; }
      else next.add(seat.event_seat_id);
      return next;
    });
  }, []);

  const remove = (id: number) => setSelected((p) => { const n = new Set(p); n.delete(id); return n; });

  const proceed = async () => {
    saveSelection(eventId, [...selected]);
    if (!user) { router.push({ pathname: '/login', params: { next: `/events/${eventId}/seats` } }); return; }
    setBusy(true); setError(null);
    try {
      const booking = await api.hold(eventId, [...selected]);
      clearSelection(eventId);
      router.replace(`/checkout/${booking.booking_id}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) { setError('Someone just took one of those seats. Please pick again.'); setSelected(new Set()); reload(); }
      else if (e instanceof ApiError && e.status === 403) setError('Only customer accounts can book tickets.');
      else setError((e as Error).message);
    } finally { setBusy(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Toast message={toast} onDone={clearToast} />
      <AppBar title="Choose seats" onBack={() => router.replace(`/events/${eventId}`)} />
      <View style={styles.sub}>
        {event ? (
          <>
            <Text style={styles.subTitle} numberOfLines={1}>{event.title}</Text>
            <Text style={styles.subText} numberOfLines={1}>{formatDate(event.event_date)} · {formatTime(event.start_time)} · {event.venue.name}</Text>
          </>
        ) : <Skeleton height={36} width="70%" />}
      </View>

      <View style={{ flex: 1, paddingHorizontal: 12, paddingBottom: 12 }} onLayout={(e) => setMapH(Math.floor(e.nativeEvent.layout.height) - 12)}>
        <ErrorText>{loadError}</ErrorText>
        {seats.length > 0 ? <View style={{ marginBottom: 8 }}><BestSeatsPicker seats={seats} selected={chosen} onPick={(ids) => { setError(null); setSelected(new Set(ids)); }} /></View> : null}
        {loading && !seats.length ? <Skeleton height={380} style={{ borderRadius: radius.lg }} /> : mapH > 120 ? (
          <SeatMap seats={seats} selected={selected} onToggle={toggle} height={mapH} fill curve={event?.venue.seat_curve} stageLabel={stageLabelFor(event?.category)} seatSize={36} />
        ) : null}
      </View>

      <View style={styles.sheet}>
        <View style={styles.grab} />
        {error ? <View style={{ marginBottom: 8 }}><ErrorText>{error}</ErrorText></View> : null}
        {chosen.length === 0 ? (
          <View style={styles.hint}>
            <Icon name="info" size={16} color={colors.muted} />
            <Text style={styles.hintText}>Tap seats to choose. Up to {MAX_SEATS_PER_BOOKING} per booking.</Text>
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 12 }}>
            {chosen.map((s) => (
              <Pressable key={s.event_seat_id} onPress={() => remove(s.event_seat_id)} style={styles.chip}>
                <View style={[styles.dot, { backgroundColor: tierColorFor(s.seat_type) }]} />
                <Text style={styles.chipText}>{s.section} · {s.row_label}{s.seat_number}</Text>
                <Text style={styles.chipPrice}>{formatMoney(s.price)}</Text>
                <Icon name="x" size={14} color={colors.muted} />
              </Pressable>
            ))}
          </ScrollView>
        )}
        <View style={styles.cta}>
          <View>
            <Text style={styles.count}>{chosen.length} {chosen.length === 1 ? 'seat' : 'seats'}</Text>
            <Text style={styles.total}>{formatMoney(total)}</Text>
          </View>
          <Button title={user ? 'Continue' : 'Log in to continue'} size="lg" onPress={proceed} disabled={chosen.length === 0} loading={busy} iconRight="arrow-right" style={{ flex: 1, marginLeft: 18 }} />
        </View>
        <Text style={styles.note}>We hold your seats for 10 minutes after you continue.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sub: { paddingHorizontal: 20, paddingBottom: 10, gap: 2 },
  subTitle: { fontSize: 20, fontWeight: '600', color: colors.text, letterSpacing: -0.4 },
  subText: { fontSize: 13, color: colors.muted },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, ...shadow.lift },
  grab: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 12 },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 12 },
  hintText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surfaceAlt, paddingHorizontal: 12, paddingVertical: 9, borderRadius: radius.pill },
  dot: { width: 10, height: 10, borderRadius: 4 },
  chipText: { fontWeight: '600', color: colors.text, fontSize: 13 },
  chipPrice: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  cta: { flexDirection: 'row', alignItems: 'center' },
  count: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  total: { fontSize: 24, fontWeight: '700', color: colors.text },
  note: { textAlign: 'center', fontSize: 11, color: colors.muted, marginTop: 8 },
});
