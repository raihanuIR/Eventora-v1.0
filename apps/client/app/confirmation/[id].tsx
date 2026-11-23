import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { Booking, Ticket } from '@eventora/shared';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { formatDate, formatMoney, formatTime } from '../../lib/format';
import { printReceipt } from '../../lib/print';
import { colors, font, radius } from '../../lib/theme';
import { addToCalendar } from '../../lib/calendar';
import { directionsUrl } from '../../lib/geo';
import { openDirections } from '../../components/WhereCard';
import { Confetti, FadeSlide } from '../../components/Motion';
import { Perforation } from '../../components/Perforation';
import { useBreakpoint } from '../../hooks/useBreakpoint';
import { Container, Page } from '../../components/Layout';
import { Icon } from '../../components/Icon';
import { WhereCard } from '../../components/WhereCard';
import { Stepper } from '../../components/Stepper';
import { TicketCard } from '../../components/TicketCard';
import { Button, EmptyState, Skeleton } from '../../components/ui';

export default function Confirmation() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const bookingId = Number(id);
  const router = useRouter();
  const { user, loading } = useAuth();
  const { isPhone } = useBreakpoint();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (loading) return;
    if (!user) { router.replace({ pathname: '/login', params: { next: `/confirmation/${bookingId}` } }); return; }
    Promise.all([api.booking(bookingId), api.myTickets()])
      .then(([b, t]) => { setBooking(b); setTickets(t.filter((x) => x.booking_id === bookingId)); })
      .catch((e) => setError(e.message));
  }, [bookingId, user, loading]);

  if (error) return <Page><EmptyState icon="search" title="Order not found" text={error} action={<Button title="Back to events" onPress={() => router.replace('/')} />} /></Page>;
  if (!booking || !tickets) return <Page><Container style={{ paddingTop: 24, gap: 12 }}><Skeleton height={120} /><Skeleton height={200} /></Container></Page>;

  if (booking.status !== 'CONFIRMED') {
    return (
      <Page>
        <EmptyState icon="loader" title="This order isn't confirmed" text={`Status: ${booking.status.toLowerCase()}.`} action={<Button title="My orders" onPress={() => router.replace('/account/orders')} />} />
      </Page>
    );
  }

  return (
    <Page>
      <Container max={900}>
        <Stepper current={4} />
        <View style={styles.hero}>
          <Confetti width={isPhone ? 320 : 700} />
          <View style={styles.check}><Icon name="check" size={34} color={colors.success} /></View>
          <Text style={[styles.title, isPhone && { fontSize: 30 }]}>You're in.</Text>
          <Text style={styles.sub}>Your tickets are ready. We also emailed them to {user?.email}.</Text>
          <Text style={styles.eventName}>{booking.event_title}</Text>
          {booking.event_date && (
            <View style={styles.whenRow}><Icon name="calendar" size={15} color={colors.textSoft} /><Text style={styles.when}>{formatDate(booking.event_date)} · {formatTime(booking.start_time)}</Text><Icon name="map-pin" size={15} color={colors.textSoft} /><Text style={styles.when}>{booking.venue_name}</Text></View>
          )}
        </View>

        <View style={{ marginBottom: 6 }}>
          <WhereCard venue={{ name: booking.venue_name, address: booking.venue_address, city: booking.venue_city, latitude: booking.venue_lat, longitude: booking.venue_lng, arrival_notes: booking.venue_notes }} mapHeight={180} title="Getting there" />
        </View>

        <Text style={styles.h2}>Your tickets</Text>
        <Text style={styles.muted}>Show the QR code at the entrance. Each code works once.</Text>
        <View style={{ gap: 14, marginTop: 14 }}>
          {tickets.map((t, i) => <FadeSlide key={t.ticket_id} index={i}><TicketCard ticket={t} siblings={tickets} /></FadeSlide>)}
        </View>

        {/* receipt, built as a small ticket */}
        <View style={styles.receipt}>
          <View style={{ padding: 18, gap: 6 }}>
            <Text style={styles.receiptTitle}>Receipt</Text>
            <View style={styles.rRow}><Text style={styles.muted}>Event</Text><Text style={styles.rVal}>{booking.event_title}</Text></View>
            <View style={styles.rRow}><Text style={styles.muted}>Seats</Text><Text style={styles.rVal}>{tickets.map((t) => `${t.section} ${t.row_label}${t.seat_number}`).join(', ')}</Text></View>
            <View style={styles.rRow}><Text style={styles.muted}>Booking number</Text><Text style={styles.rVal}>#{booking.booking_id}</Text></View>
          </View>
          <Perforation notchColor={colors.bg} />
          <View style={[styles.rRow, { padding: 18 }]}><Text style={styles.rTotalLabel}>Total paid</Text><Text style={styles.rTotal}>{formatMoney(booking.total_amount)}</Text></View>
        </View>

        <View style={[styles.actions, isPhone && { flexDirection: 'column' }]}>
          {booking.event_date ? <Button title="Add to calendar" icon="calendar" variant="secondary" onPress={() => void addToCalendar({ title: booking.event_title!, date: booking.event_date!, time: booking.start_time, venue: booking.venue_name, address: booking.venue_address })} style={{ flex: 1 }} /> : null}
          {directionsUrl({ name: booking.venue_name, address: booking.venue_address, city: booking.venue_city, latitude: booking.venue_lat, longitude: booking.venue_lng }) ? <Button title="Open in Maps" icon="map-pin" variant="secondary" onPress={() => openDirections({ name: booking.venue_name, address: booking.venue_address, city: booking.venue_city, latitude: booking.venue_lat, longitude: booking.venue_lng })} style={{ flex: 1 }} /> : null}
          <Button title="View all my tickets" onPress={() => router.push('/account/tickets')} style={{ flex: 1 }} />
          {Platform.OS === 'web' && (
            <Button title="Print receipt" icon="printer" variant="secondary" onPress={() => printReceipt(booking, tickets)} style={{ flex: 1 }} />
          )}

        </View>
      </Container>
    </Page>
  );
}

const styles = StyleSheet.create({
  hero: { overflow: 'hidden', alignItems: 'center', gap: 8, paddingVertical: 24, marginBottom: 12, backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 20 },
  check: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.successSoft, alignItems: 'center', justifyContent: 'center' },
  checkText: { color: colors.success, fontSize: 34, fontWeight: '700' },
  title: { fontSize: 40, fontFamily: font.display, color: colors.text, textAlign: 'center', letterSpacing: -0.8 },
  eventName: { fontFamily: font.displayMedium, fontSize: 18, color: colors.textSoft, textAlign: 'center' },
  receipt: { marginTop: 20, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  receiptTitle: { fontFamily: font.display, fontSize: 20, color: colors.text },
  rRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  rVal: { color: colors.text, fontWeight: '500', flexShrink: 1, textAlign: 'right' },
  rTotalLabel: { fontWeight: '600', color: colors.textSoft },
  rTotal: { fontFamily: font.display, fontSize: 28, color: colors.text },
  sub: { color: colors.muted, textAlign: 'center', maxWidth: 520, lineHeight: 21 },
  when: { color: colors.textSoft, fontWeight: '600', textAlign: 'center' },
  whenRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'center', marginTop: 4 },
  h2: { fontSize: 20, fontWeight: '700', color: colors.text, marginTop: 20 },
  muted: { color: colors.muted, fontSize: 13, marginTop: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 24, marginBottom: 8 },
});
