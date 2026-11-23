import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { Booking, EventSummary, Ticket } from '@eventora/shared';
import { upcoming as upcomingEvents } from '../../lib/discover';
import { useBreakpoint } from '../../hooks/useBreakpoint';
import { Cover } from '../../components/Cover';
import { DateBlock } from '../../components/DateBlock';
import { PosterCard } from '../../components/Discover';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { formatDate, formatMoney, formatTime, isPast } from '../../lib/format';
import { addToCalendar, countdownText, eventStart } from '../../lib/calendar';
import { colors, radius } from '../../lib/theme';
import { DashHeader, Panel, StatCard, StatRow } from '../../components/Dashboard';
import { Icon } from '../../components/Icon';
import { Button, DisplayText, EmptyState } from '../../components/ui';
import { VerifyEmailBanner } from '../../components/VerifyEmailBanner';

function NextCountdown({ date, time, onDark }: { date: string; time?: string | null; onDark?: boolean }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const c = countdownText(eventStart(date, time).getTime() - now);
  return <Text style={[styles.countdown, onDark && { color: '#fff' }, c.urgent && { color: onDark ? colors.gold : colors.danger }]}>{c.text}</Text>;
}

function WebAccountHome() {
  const router = useRouter();
  const { user } = useAuth();
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [orders, setOrders] = useState<Booking[] | null>(null);
  const [invites, setInvites] = useState<any[]>([]);
  const [allEvents, setAllEvents] = useState<EventSummary[]>([]);

  useEffect(() => {
    api.myTickets().then(setTickets).catch(() => setTickets([]));
    api.myBookings().then(setOrders).catch(() => setOrders([]));
    api.myInvitations().then(setInvites).catch(() => {});
    api.events().then(setAllEvents).catch(() => {});
  }, []);

  const upcoming = (tickets ?? []).filter((t) => t.status === 'VALID' && t.event_date && !isPast(t.event_date));
  const next = [...upcoming].sort((a, b) => (a.event_date! + a.start_time).localeCompare(b.event_date! + b.start_time))[0];
  const spent = (orders ?? []).filter((o) => o.status === 'CONFIRMED').reduce((s, o) => s + Number(o.total_amount), 0);
  const otherUpcoming = upcoming.filter((t) => next && t.booking_id !== next.booking_id).filter((t, i, arr) => arr.findIndex((x) => x.booking_id === t.booking_id) === i).slice(0, 5);
  const past = (tickets ?? []).filter((t) => t.event_date && (isPast(t.event_date) || t.status === 'USED')).filter((t, i, arr) => arr.findIndex((x) => x.booking_id === t.booking_id) === i).slice(0, 4);
  const bookedEvents = new Set((tickets ?? []).map((t) => t.event_title));
  const suggestions = upcomingEvents(allEvents).filter((e) => !bookedEvents.has(e.title)).slice(0, 3);
  const { isPhone } = useBreakpoint();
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

      {next ? (
        <Cover category={next.category} seed={next.ticket_id} height={isPhone ? 300 : 240} style={{ borderRadius: radius.lg }}>
          <View style={styles.heroShade} />
          <View style={styles.heroBody}>
            <NextCountdown date={next.event_date!} time={next.start_time} onDark />
            <DisplayText size={isPhone ? 28 : 36} style={{ color: '#fff' }} numberOfLines={2}>{next.event_title}</DisplayText>
            <Text style={styles.heroMeta}>{formatDate(next.event_date!)} · {formatTime(next.start_time)} · {next.venue_name}</Text>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
              <Button title={`Show tickets (${upcoming.filter((t) => t.booking_id === next.booking_id).length})`} onPress={() => router.push('/account/tickets')} />
              <Button title="Add to calendar" icon="calendar" variant="light" onPress={() => void addToCalendar({ title: next.event_title!, date: next.event_date!, time: next.start_time, venue: next.venue_name, address: next.venue_address })} />
            </View>
          </View>
        </Cover>
      ) : (
        <Panel title="Your next event">
          <EmptyState icon="calendar" title="No tickets yet" text="Pick an event and a seat to get your first one." action={<Button title="Browse events" onPress={() => router.push('/events')} />} />
        </Panel>
      )}

      {otherUpcoming.length > 0 && (
        <Panel title="All upcoming" pad={false}>
          {otherUpcoming.map((t, i) => (
            <Pressable key={t.ticket_id} onPress={() => router.push('/account/tickets')} style={({ hovered }: any) => [styles.listRow, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }, hovered && { backgroundColor: colors.surfaceAlt }]}>
              <View style={{ width: 56 }}><DateBlock date={t.event_date!} size={26} showWeekday={false} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.listTitle} numberOfLines={1}>{t.event_title}</Text>
                <Text style={styles.muted}>{formatTime(t.start_time)} · {t.venue_name}</Text>
              </View>
              <Icon name="chevron-right" size={16} color={colors.muted} />
            </Pressable>
          ))}
        </Panel>
      )}

      {past.length > 0 && (
        <Panel title="Past events" pad={false}>
          {past.map((t, i) => (
            <View key={t.ticket_id} style={[styles.listRow, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
              <View style={{ width: 56 }}><DateBlock date={t.event_date!} size={22} showWeekday={false} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.listTitle} numberOfLines={1}>{t.event_title}</Text>
                <Text style={styles.muted}>{formatDate(t.event_date!)}</Text>
              </View>
              {t.status === 'USED' && t.feedback_rating == null ? <Button title="Leave feedback" size="sm" variant="secondary" onPress={() => router.push('/account/tickets')} /> : null}
            </View>
          ))}
        </Panel>
      )}

      {suggestions.length > 0 && (
        <View style={{ gap: 12 }}>
          <Text style={styles.sectionTitle}>You might like</Text>
          <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
            {suggestions.map((e) => <View key={e.event_id} style={{ width: isPhone ? '100%' : 220 }}><PosterCard event={e} onPress={() => router.push(`/events/${e.event_id}`)} /></View>)}
          </View>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  alert: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.warningSoft, padding: 14, borderRadius: radius.md },
  alertText: { flex: 1, color: colors.warning, fontSize: 14 },
  nextTitle: { fontSize: 20, fontWeight: '600', color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  muted: { color: colors.muted, fontSize: 13 },
  heroShade: { ...(StyleSheet.absoluteFill as object), backgroundColor: 'rgba(15,13,20,0.5)' },
  heroBody: { position: 'absolute', left: 24, right: 24, bottom: 22, gap: 6 },
  heroMeta: { color: 'rgba(255,255,255,0.85)', fontSize: 14 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 12 },
  listTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  sectionTitle: { fontSize: 18, fontWeight: '600', color: colors.text },
  countdown: { fontSize: 14, fontWeight: '600', color: colors.primary },
});

// switcher: each interface (website / mobile app / desktop software) has its own screen
import { getMode } from '../../lib/mode';
import MobileProfile from '../../views/mobile/Profile';
export default function AccountRoute() {
  return getMode() === 'mobile' ? <MobileProfile /> : <WebAccountHome />;
}
