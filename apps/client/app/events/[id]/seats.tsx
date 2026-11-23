import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MAX_SEATS_PER_BOOKING, type EventDetail, type EventSeat } from '@eventora/shared';
import { api, ApiError } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { formatDate, formatMoney, formatTime } from '../../../lib/format';
import { clearSelection, loadSelection, saveSelection } from '../../../lib/selection';
import { colors, font, radius, shadow, tierColorFor } from '../../../lib/theme';
import { Perforation } from '../../../components/Perforation';
import { WhereCard } from '../../../components/WhereCard';
import { useBreakpoint } from '../../../hooks/useBreakpoint';
import { useSeats } from '../../../hooks/useSeats';
import { Container, Page } from '../../../components/Layout';
import { SeatMap, stageLabelFor } from '../../../components/SeatMap';
import { Stepper } from '../../../components/Stepper';
import { BestSeatsPicker, Toast } from '../../../components/SeatTools';
import { Button, Card, ErrorText, Skeleton } from '../../../components/ui';

function WebSeatsPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const eventId = Number(id);
  const router = useRouter();
  const { user } = useAuth();
  const { isDesktop, isPhone } = useBreakpoint();
  const { seats, loading, error: loadError, reload } = useSeats(eventId);
  const [event, setEvent] = useState<EventDetail | null>(null);
  const [selected, setSelected] = useState<Set<number>>(() => new Set(loadSelection(eventId)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const clearToast = useCallback(() => setToast(null), []);

  useEffect(() => { api.event(eventId).then(setEvent).catch(() => {}); }, [eventId]);

  // Drop selected seats that someone else just took (live updates).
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

  const remove = (sid: number) => setSelected((p) => { const n = new Set(p); n.delete(sid); return n; });

  const proceed = async () => {
    saveSelection(eventId, [...selected]);
    if (!user) {
      router.push({ pathname: '/login', params: { next: `/events/${eventId}/seats` } });
      return;
    }
    setBusy(true); setError(null);
    try {
      const booking = await api.hold(eventId, [...selected]);
      clearSelection(eventId);
      router.replace(`/checkout/${booking.booking_id}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setError('Sorry, someone just took one of those seats. Please pick again.');
        setSelected(new Set());
        reload();
      } else if (e instanceof ApiError && e.status === 403) {
        setError('Only customer accounts can book tickets. Log in with a customer account.');
      } else setError((e as Error).message);
    } finally { setBusy(false); }
  };

  const Summary = (
    <Card style={styles.summary}>
      <Text style={styles.h2}>Your seats</Text>
      {chosen.length === 0 ? (
        <Text style={styles.muted}>Tap seats to choose. Up to {MAX_SEATS_PER_BOOKING} per booking.</Text>
      ) : (
        chosen.map((s) => (
          <View key={s.event_seat_id} style={styles.seatRow}>
            <View style={[styles.dot, { backgroundColor: tierColorFor(s.seat_type) }]} />
            <View style={{ flex: 1 }}>
              <Text style={styles.seatName}>{s.section} · Row {s.row_label} · Seat {s.seat_number}</Text>
              <Text style={styles.muted}>{s.seat_type}</Text>
            </View>
            <Text style={styles.seatPrice}>{formatMoney(s.price)}</Text>
            <Pressable onPress={() => remove(s.event_seat_id)} hitSlop={8}><Text style={styles.remove}>✕</Text></Pressable>
          </View>
        ))
      )}
      <View style={{ marginHorizontal: -20 }}><Perforation notchColor={colors.bg} /></View>
      <View style={styles.totalRow}>
        <Text style={styles.totalLabel}>Total</Text>
        <Text style={styles.totalValue}>{formatMoney(total)}</Text>
      </View>
      <ErrorText>{error}</ErrorText>
      <Button
        title={user ? `Continue to checkout` : 'Log in to continue'}
        size="lg"
        onPress={proceed}
        disabled={chosen.length === 0}
        loading={busy}
      />
      <Text style={styles.note}>We hold your seats for 10 minutes after you continue.</Text>
    </Card>
  );

  return (
    <Page
      footer={false}
      overlay={<Toast message={toast} onDone={clearToast} />}
      bottomBar={isPhone ? (
        <View style={styles.bar}>
          <View>
            <Text style={styles.muted}>{chosen.length} {chosen.length === 1 ? 'seat' : 'seats'}</Text>
            <Text style={styles.barTotal}>{formatMoney(total)}</Text>
          </View>
          <Button title={user ? 'Checkout' : 'Log in'} onPress={proceed} disabled={chosen.length === 0} loading={busy} style={{ flex: 1, marginLeft: 16 }} />
        </View>
      ) : undefined}
    >
      <Container>
        <Stepper current={2} />

        <View style={{ marginBottom: 18, gap: 4 }}>
          <Pressable onPress={() => router.replace(`/events/${eventId}`)}><Text style={styles.back}>← Event details</Text></Pressable>
          {event ? (
            <>
              <Text style={styles.title}>{event.title}</Text>
              <Text style={styles.muted}>{formatDate(event.event_date)} · {formatTime(event.start_time)} · {event.venue.name}</Text>
            </>
          ) : <Skeleton height={26} width="50%" />}
        </View>

        <View style={[{ gap: 20 }, isDesktop && { flexDirection: 'row', alignItems: 'flex-start' }]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <ErrorText>{loadError}</ErrorText>
            {seats.length > 0 ? <View style={{ marginBottom: 12 }}><BestSeatsPicker seats={seats} selected={chosen} onPick={(ids) => { setError(null); setSelected(new Set(ids)); }} /></View> : null}
            {loading && !seats.length ? <Skeleton height={420} style={{ borderRadius: radius.lg }} /> : (
              <SeatMap seats={seats} selected={selected} onToggle={toggle} height={isPhone ? 520 : 680} curve={event?.venue.seat_curve} stageLabel={stageLabelFor(event?.category)} seatSize={isPhone ? 36 : 28} />
            )}
            {event ? <View style={{ marginTop: 16 }}><WhereCard venue={event.venue} mapHeight={140} title="Where" /></View> : null}
            {isPhone && error ? <View style={{ marginTop: 12 }}><ErrorText>{error}</ErrorText></View> : null}
            {isPhone && chosen.length > 0 && (
              <Card style={{ marginTop: 16, gap: 8 }}>
                <Text style={styles.h2}>Your seats</Text>
                {chosen.map((s) => (
                  <View key={s.event_seat_id} style={styles.seatRow}>
                    <View style={[styles.dot, { backgroundColor: tierColorFor(s.seat_type) }]} />
                    <Text style={[styles.seatName, { flex: 1 }]}>{s.section} · {s.row_label}{s.seat_number}</Text>
                    <Text style={styles.seatPrice}>{formatMoney(s.price)}</Text>
                    <Pressable onPress={() => remove(s.event_seat_id)} hitSlop={8}><Text style={styles.remove}>✕</Text></Pressable>
                  </View>
                ))}
              </Card>
            )}
          </View>
          {!isPhone && <View style={{ width: isDesktop ? 340 : '100%' }}><View style={{ position: isDesktop ? ('sticky' as any) : 'relative', top: 16 }}>{Summary}</View></View>}
        </View>
        <View style={{ height: 32 }} />
      </Container>
    </Page>
  );
}

const styles = StyleSheet.create({
  back: { color: colors.primary, fontWeight: '700', paddingVertical: 4 },
  title: { fontSize: 26, fontWeight: '700', color: colors.text, letterSpacing: -0.4 },
  muted: { color: colors.muted, fontSize: 13 },
  h2: { fontSize: 18, fontWeight: '700', color: colors.text },
  summary: { gap: 12, padding: 20, ...shadow.lift },
  seatRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  dot: { width: 12, height: 12, borderRadius: 4 },
  seatName: { fontWeight: '700', color: colors.text, fontSize: 14 },
  seatPrice: { fontWeight: '600', color: colors.text },
  remove: { color: colors.muted, fontSize: 14, paddingHorizontal: 4 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totalLabel: { fontWeight: '700', color: colors.textSoft },
  totalValue: { fontSize: 28, fontFamily: font.display, color: colors.text },
  note: { fontSize: 12, color: colors.muted, textAlign: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, padding: 14, borderTopWidth: 1, borderTopColor: colors.border, ...shadow.lift },
  barTotal: { fontSize: 20, fontWeight: '800', color: colors.text },
});

// switcher: mobile has its own Seats screen; web and desktop share the dedicated seat-selection page
import { getMode } from '../../../lib/mode';
import MobileSeats from '../../../views/mobile/Seats';
export default function SeatsRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return getMode() === 'mobile' ? <MobileSeats eventId={Number(id)} /> : <WebSeatsPage />;
}
