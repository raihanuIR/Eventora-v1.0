import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { Booking } from '@eventora/shared';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { formatDate, formatMoney, formatTime } from '../../lib/format';
import { colors, radius, shadow, tierColorFor } from '../../lib/theme';
import { formatMmSs, useCountdown } from '../../hooks/useCountdown';
import { Icon } from '../../components/Icon';
import { AppBar } from '../../components/mobile/AppBar';
import { AttendeeFields, useAttendeeNames } from '../../components/AttendeeFields';
import { Button, EmptyState, ErrorText, Skeleton } from '../../components/ui';

/** Android app: checkout. Timer banner, order summary, then a pinned pay button. */
export default function MobileCheckout() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const bookingId = Number(id);
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const attendees = useAttendeeNames(booking, user?.name);

  const left = useCountdown(booking?.status === 'PENDING' ? booking.expires_at : null);
  const expired = booking != null && (booking.status !== 'PENDING' || left === 0);

  useEffect(() => {
    if (authLoading) return;
    if (!user) { router.replace({ pathname: '/login', params: { next: `/checkout/${bookingId}` } }); return; }
    api.booking(bookingId).then((b) => {
      if (b.status === 'CONFIRMED') router.replace(`/confirmation/${bookingId}`);
      else setBooking(b);
    }).catch((e) => setLoadError(e.message));
  }, [bookingId, user, authLoading]);

  const pay = useCallback(async (success: boolean) => {
    if (!booking) return;
    setBusy(true); setError(null);
    try {
      await attendees.save();
      const c = await api.checkout(booking.booking_id);
      if (c.mode === 'sandbox') {
        await api.sandboxPay(booking.booking_id, success);
        if (success) router.replace(`/confirmation/${booking.booking_id}`);
        else setBooking({ ...booking, status: 'CANCELLED' });
      } else if (c.checkout_url) {
        await Linking.openURL(c.checkout_url);
        for (let i = 0; i < 200; i++) {
          await new Promise((r) => setTimeout(r, 3000));
          const b = await api.booking(booking.booking_id);
          if (b.status === 'CONFIRMED') { router.replace(`/confirmation/${booking.booking_id}`); return; }
          if (b.status !== 'PENDING') { setBooking(b); return; }
        }
      }
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }, [booking, router, attendees]);

  const cancel = async () => {
    if (!booking) return;
    await api.cancelBooking(booking.booking_id).catch(() => {});
    router.replace(`/events/${booking.event_id}`);
  };

  if (loadError) return <View style={{ flex: 1 }}><AppBar title="Checkout" /><EmptyState icon="search" title="Order not found" text={loadError} action={<Button title="Back to events" onPress={() => router.replace('/events')} />} /></View>;
  if (!booking) return <View style={{ flex: 1 }}><AppBar title="Checkout" /><View style={{ padding: 20, gap: 12 }}><Skeleton height={56} /><Skeleton height={200} /></View></View>;

  if (expired) {
    return (
      <View style={{ flex: 1 }}>
        <AppBar title="Checkout" onBack={() => router.replace('/events')} />
        <EmptyState icon="clock" title={booking.status === 'PENDING' || booking.status === 'EXPIRED' ? 'Your seat hold expired' : 'This order was cancelled'} text="The seats were released so others can book them. You can pick seats again." action={<Button title="Choose seats again" onPress={() => router.replace(`/events/${booking.event_id}/seats`)} />} />
      </View>
    );
  }

  const urgent = (left ?? 999) < 120;
  const total = Number(booking.total_amount);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <AppBar title="Checkout" onBack={() => (router.canGoBack() ? router.back() : router.replace('/events'))} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        <View style={[styles.timer, urgent && { backgroundColor: colors.dangerSoft }]}>
          <Icon name={urgent ? 'alert-triangle' : 'clock'} size={20} color={urgent ? colors.danger : colors.warning} />
          <Text style={[styles.timerText, urgent && { color: colors.danger }]}>Seats held for</Text>
          <Text style={[styles.timerClock, urgent && { color: colors.danger }]}>{formatMmSs(left ?? 0)}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.event}>{booking.event_title}</Text>
          {booking.event_date ? <View style={styles.iconRow}><Icon name="calendar" size={14} color={colors.muted} /><Text style={styles.muted}>{formatDate(booking.event_date)} · {formatTime(booking.start_time)}</Text></View> : null}
          <View style={styles.iconRow}><Icon name="map-pin" size={14} color={colors.muted} /><Text style={styles.muted}>{booking.venue_name}{booking.venue_city ? `, ${booking.venue_city}` : ''}</Text></View>
        </View>

        <View style={styles.card}>
          <Text style={styles.h2}>Order summary</Text>
          {(booking.seats ?? []).map((s) => (
            <View key={s.event_seat_id} style={styles.row}>
              <View style={[styles.dot, { backgroundColor: tierColorFor(s.seat_type) }]} />
              <Text style={[styles.value, { flex: 1 }]}>{s.section} · Row {s.row_label} · Seat {s.seat_number}</Text>
              <Text style={styles.value}>{formatMoney(s.price)}</Text>
            </View>
          ))}
          <View style={styles.divider} />
          <View style={styles.row}><Text style={[styles.muted, { flex: 1 }]}>Service fee</Text><Text style={styles.value}>{formatMoney(0)}</Text></View>
          <View style={styles.row}><Text style={[styles.totalLabel, { flex: 1 }]}>Total</Text><Text style={styles.totalValue}>{formatMoney(total)}</Text></View>
        </View>

        <AttendeeFields booking={booking} state={attendees} />

        <View style={styles.method}>
          <Icon name="credit-card" size={22} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.value}>Card payment</Text>
            <Text style={styles.muted}>You pay on our partner's secure page. We never see your card details.</Text>
          </View>
        </View>

        {__DEV__ && (
          <View style={styles.sandbox}>
            <Text style={styles.sandboxTitle}>Test mode</Text>
            <Text style={styles.muted}>No real money is charged.</Text>
            <Button title="Simulate failed payment" size="sm" variant="ghost" onPress={() => pay(false)} disabled={busy} style={{ marginTop: 6, alignSelf: 'flex-start' }} />
          </View>
        )}
        <ErrorText>{error}</ErrorText>
        <Pressable onPress={cancel} style={{ alignSelf: 'center', padding: 10 }}>
          <Text style={{ color: colors.muted, fontWeight: '700' }}>Cancel and release my seats</Text>
        </Pressable>
      </ScrollView>

      <View style={styles.cta}>
        <View>
          <Text style={styles.ctaLabel}>Total</Text>
          <Text style={styles.ctaTotal}>{formatMoney(total)}</Text>
        </View>
        <Button title="Pay now" size="lg" icon="lock" onPress={() => pay(true)} loading={busy} style={{ flex: 1, marginLeft: 18 }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  timer: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: colors.warningSoft, padding: 14, borderRadius: radius.lg },
  timerText: { flex: 1, color: colors.warning, fontWeight: '700' },
  timerClock: { color: colors.warning, fontWeight: '600', fontSize: 20 },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 16, gap: 10 },
  event: { fontSize: 18, fontWeight: '700', color: colors.text },
  h2: { fontSize: 16, fontWeight: '700', color: colors.text },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 18, flexShrink: 1 },
  value: { color: colors.text, fontWeight: '700', fontSize: 14 },
  iconRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 12, height: 12, borderRadius: 4 },
  divider: { height: 1, backgroundColor: colors.border },
  totalLabel: { fontWeight: '700', color: colors.text, fontSize: 16 },
  totalValue: { fontWeight: '800', color: colors.text, fontSize: 24 },
  method: { flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14, borderRadius: radius.lg, borderWidth: 2, borderColor: colors.primary, backgroundColor: colors.primarySoft },
  sandbox: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border, borderRadius: radius.md, padding: 12 },
  sandboxTitle: { fontWeight: '600', color: colors.textSoft, fontSize: 13 },
  cta: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, paddingHorizontal: 20, paddingVertical: 14, borderTopWidth: 1, borderTopColor: colors.border, ...shadow.lift },
  ctaLabel: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  ctaTotal: { fontSize: 22, fontWeight: '700', color: colors.text },
});
