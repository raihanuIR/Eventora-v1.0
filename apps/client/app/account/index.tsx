import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { Booking, Ticket } from '@eventora/shared';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { formatDate, formatMoney, formatTime, isPast } from '../../lib/format';
import { addToCalendar, countdownText, eventStart } from '../../lib/calendar';
import { colors, radius } from '../../lib/theme';
import { DashHeader, Panel, StatCard, StatRow } from '../../components/Dashboard';
import { Icon } from '../../components/Icon';
import { Badge, Button, EmptyState } from '../../components/ui';
import { VerifyEmailBanner } from '../../components/VerifyEmailBanner';

function NextCountdown({ date, time }: { date: string; time?: string | null }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const c = countdownText(eventStart(date, time).getTime() - now);
  return <Text style={[styles.countdown, c.urgent && { color: colors.danger }]}>{c.text}</Text>;
}

function WebAccountHome() {
  const router = useRouter();
  const { user } = useAuth();
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [orders, setOrders] = useState<Booking[] | null>(null);
  const [invites, setInvites] = useState<any[]>([]);

  useEffect(() => {
    api.myTickets().then(setTickets).catch(() => setTickets([]));
    api.myBookings().then(setOrders).catch(() => setOrders([]));
    api.myInvitations().then(setInvites).catch(() => {});
  }, []);

  const upcoming = (tickets ?? []).filter((t) => t.status === 'VALID' && t.event_date && !isPast(t.event_date));
  const next = [...upcoming].sort((a, b) => (a.event_date! + a.start_time).localeCompare(b.event_date! + b.start_time))[0];
  const spent = (orders ?? []).filter((o) => o.status === 'CONFIRMED').reduce((s, o) => s + Number(o.total_amount), 0);
  const pending = (orders ?? []).filter((o) => o.status === 'PENDING' && new Date(o.expires_at) > new Date());

  return (
    <>
      <DashHeader title={`Hi, ${user?.name.split(' ')[0]}`} action={<Button title="Find events" icon="search" onPress={() => router.push('/events')} />} />

      <VerifyEmailBanner />

      {pending.length > 0 && (
        <Pressable onPress={() => router.push(`/checkout/${pending[0].booking_id}`)} style={styles.alert}>
          <Icon name="clock" size={20} color={colors.warning} />
          <Text style={styles.alertText}>You have an unpaid order for <Text style={{ fontWeight: '700' }}>{pending[0].event_title}</Text>. Finish checkout before the hold expires.</Text>
          <Icon name="arrow-right" size={18} color={colors.warning} />
        </Pressable>
      )}

      {invites.length > 0 && (
        <Pressable onPress={() => router.push('/account/roles')} style={[styles.alert, { backgroundColor: colors.primarySoft }]}>
          <Icon name="user-plus" size={20} color={colors.primary} />
          <Text style={[styles.alertText, { color: colors.primaryDark }]}>
            <Text style={{ fontWeight: '700' }}>{invites[0].organizer_name}</Text> invited you to join their staff{invites.length > 1 ? ` (+${invites.length - 1} more)` : ''}. Tap to answer.
          </Text>
          <Icon name="arrow-right" size={18} color={colors.primary} />
        </Pressable>
      )}

      <StatRow>
        <StatCard icon="tag" label="Upcoming tickets" value={String(upcoming.length)} />
        <StatCard icon="shopping-bag" label="Orders" value={String((orders ?? []).filter((o) => o.status === 'CONFIRMED').length)} tone="accent" />
        <StatCard icon="credit-card" label="Total spent" value={formatMoney(spent)} tone="success" />
      </StatRow>

      <Panel title="Your next event">
        {next ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <View style={{ flex: 1, gap: 4, minWidth: 220 }}>
              <NextCountdown date={next.event_date!} time={next.start_time} />
              <Text style={styles.nextTitle}>{next.event_title}</Text>
              <View style={styles.row}><Icon name="calendar" size={14} color={colors.muted} /><Text style={styles.muted}>{formatDate(next.event_date!)} · {formatTime(next.start_time)}</Text></View>
              <View style={styles.row}><Icon name="map-pin" size={14} color={colors.muted} /><Text style={styles.muted}>{next.venue_name}</Text></View>
              <View style={{ marginTop: 6 }}><Badge label={`${upcoming.filter((t) => t.booking_id === next.booking_id).length} ticket(s)`} tone="primary" /></View>
            </View>
            <View style={{ gap: 8 }}>
              <Button title="Show tickets" onPress={() => router.push('/account/tickets')} />
              <Button title="Add to calendar" icon="calendar" variant="secondary" onPress={() => void addToCalendar({ title: next.event_title!, date: next.event_date!, time: next.start_time, venue: next.venue_name, address: next.venue_address })} />
            </View>
          </View>
        ) : (
          <EmptyState icon="calendar" title="No upcoming events" text="Book an event and your tickets will show up here." action={<Button title="Browse events" onPress={() => router.push('/events')} />} />
        )}
      </Panel>

    </>
  );
}

const styles = StyleSheet.create({
  alert: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.warningSoft, padding: 14, borderRadius: radius.md },
  alertText: { flex: 1, color: colors.warning, fontSize: 14 },
  nextTitle: { fontSize: 20, fontWeight: '600', color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  muted: { color: colors.muted, fontSize: 13 },
  countdown: { fontSize: 14, fontWeight: '600', color: colors.primary },
});

// switcher: each interface (website / mobile app / desktop software) has its own screen
import { getMode } from '../../lib/mode';
import MobileProfile from '../../views/mobile/Profile';
export default function AccountRoute() {
  return getMode() === 'mobile' ? <MobileProfile /> : <WebAccountHome />;
}
