import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { Booking } from '@eventora/shared';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { formatDate, formatMoney, formatTime } from '../../lib/format';
import { colors, radius, shadow, tierColorFor } from '../../lib/theme';
import { useBreakpoint } from '../../hooks/useBreakpoint';
import { formatMmSs, useCountdown } from '../../hooks/useCountdown';
import { Container, Page } from '../../components/Layout';
import { Icon } from '../../components/Icon';
import { Stepper } from '../../components/Stepper';
import { AttendeeFields, useAttendeeNames } from '../../components/AttendeeFields';
import { Button, Card, EmptyState, ErrorText, Skeleton } from '../../components/ui';

function WebCheckout() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const bookingId = Number(id);
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { isDesktop, isPhone } = useBreakpoint();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const attendees = useAttendeeNames(booking, user?.name);
  const [mode, setMode] = useState<'sandbox' | 'redirect' | null>(null);
  const [payFailed, setPayFailed] = useState(false);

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
      setMode(c.mode);
      if (c.mode === 'sandbox') {
        await api.sandboxPay(booking.booking_id, success);
        if (success) router.replace(`/confirmation/${booking.booking_id}`);
        else { setPayFailed(true); setBooking({ ...booking, status: 'CANCELLED' }); }
      } else if (c.checkout_url) {
        // Real gateway: open the hosted page, then wait for the signed webhook to confirm.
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

  if (loadError) {
    return <Page><EmptyState icon="search" title="Order not found" text={loadError} action={<Button title="Back to events" onPress={() => router.replace('/')} />} /></Page>;
  }
  if (!booking) {
    return <Page><Container style={{ paddingTop: 24, gap: 12 }}><Skeleton height={28} width="40%" /><Skeleton height={220} /></Container></Page>;
  }

  if (expired) {
    return (
      <Page>
        <Container style={{ paddingTop: 12 }}>
          <Stepper current={3} />
          <EmptyState
            icon="clock"
            title={payFailed ? 'The payment did not go through' : booking.status === 'PENDING' || booking.status === 'EXPIRED' ? 'Your seats were released' : 'This order was cancelled'}
            text={payFailed ? 'No money was taken. Your seats were released, so pick them again to try once more.' : 'Seats are held for 10 minutes. Pick them again and we will pick up where you left off.'}
            action={<Button title="Pick seats again" onPress={() => router.replace(`/events/${booking.event_id}/seats`)} />}
          />
        </Container>
      </Page>
    );
  }

  const urgent = (left ?? 999) < 120;
  const total = Number(booking.total_amount);

  const Summary = (
    <Card style={{ gap: 12, padding: 20, ...shadow.lift }}>
      <Text style={styles.h2}>Order summary</Text>
      {(booking.seats ?? []).map((s) => (
        <View key={s.event_seat_id} style={styles.row}>
          <View style={[styles.dot, { backgroundColor: tierColorFor(s.seat_type) }]} />
          <Text style={[styles.value, { flex: 1 }]}>{s.section} · Row {s.row_label} · Seat {s.seat_number}</Text>
          <Text style={styles.value}>{formatMoney(s.price)}</Text>
        </View>
      ))}
      <View style={styles.divider} />
      <View style={styles.row}><Text style={[styles.muted, { flex: 1 }]}>Tickets × {booking.seats?.length ?? 0}</Text><Text style={styles.value}>{formatMoney(total)}</Text></View>
      <View style={styles.row}><Text style={[styles.muted, { flex: 1 }]}>Service fee</Text><Text style={styles.value}>{formatMoney(0)}</Text></View>
      <View style={styles.divider} />
      <View style={styles.row}><Text style={[styles.totalLabel, { flex: 1 }]}>Total</Text><Text style={styles.totalValue}>{formatMoney(total)}</Text></View>
    </Card>
  );

  return (
    <Page>
      <Container>
        <Stepper current={3} />
        <Text style={styles.title}>Checkout</Text>

        <View style={[styles.timer, urgent && { backgroundColor: colors.dangerSoft }]}>
          <Icon name={urgent ? 'alert-triangle' : 'clock'} size={20} color={urgent ? colors.danger : colors.warning} />
          <Text style={[styles.timerText, urgent && { color: colors.danger }]}>
            Seats held for <Text style={{ fontWeight: '700' }}>{formatMmSs(left ?? 0)}</Text>. Complete payment before the timer runs out.
          </Text>
        </View>

        <View style={[{ gap: 20, marginTop: 20 }, isDesktop && { flexDirection: 'row', alignItems: 'flex-start' }]}>
          <View style={{ flex: 1, gap: 16 }}>
            <Card style={{ gap: 6 }}>
              <Text style={styles.h2}>{booking.event_title}</Text>
              {booking.event_date && <View style={styles.iconRow}><Icon name="calendar" size={14} color={colors.muted} /><Text style={styles.muted}>{formatDate(booking.event_date)} · {formatTime(booking.start_time)}</Text></View>}
              <View style={styles.iconRow}><Icon name="map-pin" size={14} color={colors.muted} /><Text style={styles.muted}>{booking.venue_name}{booking.venue_city ? `, ${booking.venue_city}` : ''}</Text></View>
            </Card>

            <AttendeeFields booking={booking} state={attendees} />

            <Card style={{ gap: 12 }}>
              <Text style={styles.h2}>Payment</Text>
              <View style={styles.method}>
                <Icon name="credit-card" size={22} color={colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.value}>{mode === 'redirect' ? 'Secure card payment' : 'Card payment'}</Text>
                  <Text style={styles.muted}>You'll pay on our payment partner's secure page. We never see your card details.</Text>
                </View>
              </View>
              <ErrorText>{error}</ErrorText>
              {!isPhone && <Button title={`Pay ${formatMoney(total)}`} size="lg" onPress={() => pay(true)} loading={busy} />}
              {__DEV__ && (
              <View style={styles.sandbox}>
                <Text style={styles.sandboxTitle}>Test mode</Text>
                <Text style={styles.muted}>No real money is charged. Use these to try both outcomes.</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                  <Button title="Simulate failed payment" size="sm" variant="ghost" onPress={() => pay(false)} disabled={busy} />
                </View>
              </View>
              )}
            </Card>
          </View>
          <View style={{ width: isDesktop ? 340 : '100%' }}>{Summary}</View>
        </View>

        <Pressable onPress={cancel} style={{ alignSelf: 'center', padding: 16 }}>
          <Text style={{ color: colors.muted, fontWeight: '600' }}>Cancel and release my seats</Text>
        </Pressable>
        {isPhone && (
          <View style={{ paddingBottom: 24 }}>
            <Button title={`Pay ${formatMoney(total)}`} size="lg" onPress={() => pay(true)} loading={busy} />
          </View>
        )}
      </Container>
    </Page>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 28, fontWeight: '700', color: colors.text, letterSpacing: -0.5, marginBottom: 12 },
  h2: { fontSize: 18, fontWeight: '700', color: colors.text },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  value: { color: colors.text, fontWeight: '700', fontSize: 14 },
  timer: { flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: colors.warningSoft, padding: 14, borderRadius: radius.md },
  timerText: { flex: 1, color: colors.warning, fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  dot: { width: 12, height: 12, borderRadius: 4 },
  divider: { height: 1, backgroundColor: colors.border },
  totalLabel: { fontWeight: '700', color: colors.text, fontSize: 16 },
  totalValue: { fontWeight: '800', color: colors.text, fontSize: 26 },
  method: { flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14, borderRadius: radius.md, borderWidth: 2, borderColor: colors.primary, backgroundColor: colors.primarySoft },
  sandbox: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border, borderRadius: radius.md, padding: 12, gap: 2 },
  sandboxTitle: { fontWeight: '600', color: colors.textSoft, fontSize: 13 },
});

// switcher: the Android app has its own checkout screen
import { getMode } from '../../lib/mode';
import MobileCheckout from '../../views/mobile/Checkout';
export default function CheckoutRoute() {
  return getMode() === 'mobile' ? <MobileCheckout /> : <WebCheckout />;
}
