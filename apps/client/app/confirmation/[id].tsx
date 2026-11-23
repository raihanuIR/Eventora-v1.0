import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { Booking, Ticket } from '@eventora/shared';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { formatDate, formatMoney, formatTime } from '../../lib/format';
import { printReceipt } from '../../lib/print';
import { colors, radius } from '../../lib/theme';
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
          <View style={styles.check}><Icon name="check" size={34} color={colors.success} /></View>
          <Text style={[styles.title, isPhone && { fontSize: 26 }]}>You're going to {booking.event_title}!</Text>
          <Text style={styles.sub}>
            Order #{booking.booking_id} confirmed · {formatMoney(booking.total_amount)} paid. We've emailed your booking confirmation.
          </Text>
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
          {tickets.map((t) => <TicketCard key={t.ticket_id} ticket={t} />)}
        </View>

        <View style={[styles.actions, isPhone && { flexDirection: 'column' }]}>
          <Button title="View all my tickets" onPress={() => router.push('/account/tickets')} style={{ flex: 1 }} />
          {Platform.OS === 'web' && (
            <Button title="Print receipt" icon="printer" variant="secondary" onPress={() => printReceipt(booking, tickets)} style={{ flex: 1 }} />
          )}
          <Button title="Explore more events" variant="ghost" onPress={() => router.push('/')} style={{ flex: 1 }} />
        </View>
      </Container>
    </Page>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: 8, paddingVertical: 24, marginBottom: 12, backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 20 },
  check: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.successSoft, alignItems: 'center', justifyContent: 'center' },
  checkText: { color: colors.success, fontSize: 34, fontWeight: '700' },
  title: { fontSize: 30, fontWeight: '700', color: colors.text, textAlign: 'center', letterSpacing: -0.5 },
  sub: { color: colors.muted, textAlign: 'center', maxWidth: 520, lineHeight: 21 },
  when: { color: colors.textSoft, fontWeight: '600', textAlign: 'center' },
  whenRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'center', marginTop: 4 },
  h2: { fontSize: 20, fontWeight: '700', color: colors.text, marginTop: 20 },
  muted: { color: colors.muted, fontSize: 13, marginTop: 2 },
  actions: { flexDirection: 'row', gap: 12, marginTop: 24, marginBottom: 8 },
});
