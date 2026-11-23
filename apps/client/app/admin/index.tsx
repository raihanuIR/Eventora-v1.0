import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { api, type AdminActivity } from '../../lib/api';
import { formatMoney, timeAgo } from '../../lib/format';
import { colors, font, radius } from '../../lib/theme';
import { BarChart } from '../../components/BarChart';
import { DashHeader, Panel, StatCard, StatRow } from '../../components/Dashboard';
import { Icon, IconName } from '../../components/Icon';
import { Button, EmptyState, Segmented } from '../../components/ui';

type Range = '7' | '14' | '30';

const ACTIVITY_ICON: Record<AdminActivity['kind'], IconName> = {
  BOOKING: 'shopping-bag', EVENT_PUBLISHED: 'calendar', ROLE_REQUEST: 'user-check', SIGNUP: 'user-plus',
};

const sentence = (a: AdminActivity) => {
  switch (a.kind) {
    case 'BOOKING': return `${a.actor} booked ${a.n ?? 1} ${a.n === 1 || !a.n ? 'seat' : 'seats'} for ${a.subject}`;
    case 'EVENT_PUBLISHED': return `${a.actor} published ${a.subject}`;
    case 'ROLE_REQUEST': return `Organizer request from ${a.actor}`;
    default: return `${a.actor} joined Eventora`;
  }
};

export default function AdminHome() {
  const router = useRouter();
  const [s, setS] = useState<any>(null);
  const [feed, setFeed] = useState<AdminActivity[] | null>(null);
  const [range, setRange] = useState<Range>('14');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    api.adminStats(Number(range)).then(setS).catch((e) => setError(e.message));
    api.adminActivity().then(setFeed).catch(() => setFeed([]));
  }, [range]);
  useEffect(() => { load(); }, [load]);

  const go = (to: string) => () => router.push(to as any);

  return (
    <>
      <DashHeader
        title="Overview"
        subtitle={(s?.pending_requests ?? 0) > 0 ? `${s.pending_requests} ${s.pending_requests === 1 ? 'item needs' : 'items need'} review` : undefined}
        action={<Button title="Refresh" size="sm" variant="ghost" icon="refresh-cw" onPress={load} />}
      />
      {error && <Text style={{ color: colors.danger }}>{error}</Text>}
      {(s?.pending_requests ?? 0) > 0 && (
        <Pressable onPress={go('/admin/requests')} style={styles.alert}>
          <Icon name="user-check" size={18} color={colors.primary} />
          <Text style={styles.alertText}>
            <Text style={{ fontWeight: '600' }}>{s.pending_requests} organizer {s.pending_requests === 1 ? 'request' : 'requests'}</Text> waiting for review.
          </Text>
          <Icon name="arrow-right" size={16} color={colors.primary} />
        </Pressable>
      )}
      <Pressable onPress={go('/admin/reports')} style={styles.hero} accessibilityRole="link" accessibilityLabel="Total revenue, open reports">
        <Text style={styles.heroLabel}>Total revenue</Text>
        <Text style={styles.heroValue}>{formatMoney(s?.revenue ?? 0)}</Text>
        <Text style={styles.muted}>{s ? `${s.orders} confirmed orders, ${s.tickets} tickets issued` : ''}</Text>
      </Pressable>
      <StatRow>
        <StatCard icon="shopping-bag" label="Confirmed orders" value={String(s?.orders ?? 0)} onPress={go('/admin/bookings')} />
        <StatCard icon="tag" label="Tickets issued" value={String(s?.tickets ?? 0)} tone="accent" onPress={go('/admin/bookings')} />
      </StatRow>
      <StatRow>
        <StatCard icon="calendar" label="Live events" value={String(s?.live_events ?? 0)} onPress={go('/admin/events')} />
        <StatCard icon="users" label="Users" value={String(s?.users ?? 0)} tone="warning" onPress={go('/admin/users')} />
        <StatCard icon="user-check" label="Role requests" value={String(s?.pending_requests ?? 0)} hint="Waiting for review" tone="accent" onPress={go('/admin/requests')} />
        <StatCard icon="clock" label="Active seat holds" value={String(s?.active_holds ?? 0)} hint="People in checkout now" tone="warning" />
      </StatRow>
      <Panel
        title={`Revenue, last ${range} days`}
        action={<Segmented<Range> value={range} onChange={setRange} options={[{ value: '7', label: '7 days' }, { value: '14', label: '14 days' }, { value: '30', label: '30 days' }]} />}
      >
        {s ? <BarChart data={s.daily.map((d: any) => ({ day: d.day, value: Number(d.revenue) }))} format={formatMoney} unit="in sales" /> : <Text style={styles.muted}>Loading…</Text>}
      </Panel>
      <Panel title="Recent activity" pad={false}>
        {feed === null ? <Text style={[styles.muted, { padding: 20 }]}>Loading…</Text> : feed.length === 0 ? (
          <EmptyState icon="activity" title="Nothing has happened yet" text="Bookings, new events, sign-ups and organizer requests show up here." />
        ) : feed.map((a, i) => (
          <View key={`${a.kind}-${a.at}-${i}`} style={[styles.feedRow, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
            <View style={styles.feedIcon}><Icon name={ACTIVITY_ICON[a.kind]} size={16} color={colors.primary} /></View>
            <Text style={styles.feedText} numberOfLines={2}>{sentence(a)}</Text>
            <Text style={styles.feedTime}>{timeAgo(a.at)}</Text>
          </View>
        ))}
      </Panel>
    </>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 24, gap: 6 },
  heroLabel: { fontSize: 13, color: colors.muted, fontWeight: '500' },
  heroValue: { fontFamily: font.display, fontSize: 48, color: colors.text, letterSpacing: -1 },
  muted: { color: colors.muted },
  val: { fontSize: 10, color: colors.muted, marginBottom: 3 },
  day: { fontSize: 10, color: colors.muted, textAlign: 'center' },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.primarySoft, paddingHorizontal: 14, paddingVertical: 12, borderRadius: radius.md },
  alertText: { flex: 1, color: colors.primaryDark, fontSize: 14 },
  feedRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 12 },
  feedIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  feedText: { flex: 1, fontSize: 14, color: colors.text },
  feedTime: { fontSize: 12, color: colors.muted },
});
