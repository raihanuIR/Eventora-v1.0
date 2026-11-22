import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { Booking, Ticket } from '@eventora/shared';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { formatDate, formatMoney, formatTime, isPast } from '../../lib/format';
import { colors, radius } from '../../lib/theme';
import { DashHeader, Panel, StatCard, StatRow } from '../../components/Dashboard';
import { Icon, IconName } from '../../components/Icon';
import { Badge, Button, EmptyState } from '../../components/ui';
import { VerifyEmailBanner } from '../../components/VerifyEmailBanner';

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

  const links: { icon: IconName; label: string; text: string; to: string }[] = [
    { icon: 'tag', label: 'My tickets', text: 'QR codes for upcoming events', to: '/account/tickets' },
    { icon: 'shopping-bag', label: 'Orders', text: 'Your booking history', to: '/account/orders' },
    { icon: 'user', label: 'Profile & security', text: 'Name, phone and password', to: '/account/profile' },
  ];

  return (
    <>
      <DashHeader title={`Hi, ${user?.name.split(' ')[0]}`} subtitle="Here's what's happening with your bookings." action={<Button title="Find events" icon="search" onPress={() => router.push('/events')} />} />

      <VerifyEmailBanner />

      {pending.length > 0 && (
        <Pressable onPress={() => router.push(`/checkout/${pending[0].booking_id}`)} style={styles.alert}>
          <Icon name="clock" size={20} color={colors.warning} />
          <Text style={styles.alertText}>You have an unpaid order for <Text style={{ fontWeight: '800' }}>{pending[0].event_title}</Text>. Finish checkout before the hold expires.</Text>
          <Icon name="arrow-right" size={18} color={colors.warning} />
        </Pressable>
      )}

      {invites.length > 0 && (
        <Pressable onPress={() => router.push('/account/roles')} style={[styles.alert, { backgroundColor: colors.primarySoft }]}>
          <Icon name="user-plus" size={20} color={colors.primary} />
          <Text style={[styles.alertText, { color: colors.primaryDark }]}>
            <Text style={{ fontWeight: '800' }}>{invites[0].organizer_name}</Text> invited you to join their staff{invites.length > 1 ? ` (+${invites.length - 1} more)` : ''}. Tap to answer.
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
              <Text style={styles.nextTitle}>{next.event_title}</Text>
              <View style={styles.row}><Icon name="calendar" size={14} color={colors.muted} /><Text style={styles.muted}>{formatDate(next.event_date!)} · {formatTime(next.start_time)}</Text></View>
              <View style={styles.row}><Icon name="map-pin" size={14} color={colors.muted} /><Text style={styles.muted}>{next.venue_name}</Text></View>
              <View style={{ marginTop: 6 }}><Badge label={`${upcoming.filter((t) => t.booking_id === next.booking_id).length} ticket(s)`} tone="primary" /></View>
            </View>
            <Button title="Show tickets" onPress={() => router.push('/account/tickets')} />
          </View>
        ) : (
          <EmptyState icon="calendar" title="No upcoming events" text="Book an event and your tickets will show up here." action={<Button title="Browse events" onPress={() => router.push('/events')} />} />
        )}
      </Panel>

      <View style={styles.links}>
        {links.map((l) => (
          <Pressable key={l.to} onPress={() => router.push(l.to as any)} style={({ hovered }: any) => [styles.link, hovered && { borderColor: colors.primary }]}>
            <View style={styles.linkIcon}><Icon name={l.icon} size={20} color={colors.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.linkTitle}>{l.label}</Text>
              <Text style={styles.muted}>{l.text}</Text>
            </View>
            <Icon name="chevron-right" size={18} color={colors.muted} />
          </Pressable>
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  alert: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.warningSoft, padding: 14, borderRadius: radius.md },
  alertText: { flex: 1, color: colors.warning, fontSize: 14 },
  nextTitle: { fontSize: 20, fontWeight: '800', color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  muted: { color: colors.muted, fontSize: 13 },
  links: { gap: 10 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 16, borderWidth: 1, borderColor: colors.border },
  linkIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  linkTitle: { fontWeight: '800', color: colors.text, fontSize: 15 },
});

// switcher: each interface (website / mobile app / desktop software) has its own screen
import { getMode } from '../../lib/mode';
import MobileProfile from '../../views/mobile/Profile';
export default function AccountRoute() {
  return getMode() === 'mobile' ? <MobileProfile /> : <WebAccountHome />;
}
