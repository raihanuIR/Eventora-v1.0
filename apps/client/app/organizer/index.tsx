import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { api, type OrganizerStats } from '../../lib/api';
import { statusLabel, statusTone } from '../../lib/eventStatus';
import { formatDate, formatMoney, formatTime } from '../../lib/format';
import { colors, font, radius } from '../../lib/theme';
import { DateBlock } from '../../components/DateBlock';
import { BarChart } from '../../components/BarChart';
import { ChecklistCard, checklistDone } from '../../components/ChecklistCard';
import { DashHeader, Panel, StatCard, StatRow } from '../../components/Dashboard';
import { Badge, Button, EmptyState, ErrorText, Skeleton } from '../../components/ui';

/** One event row: a sold progress bar, a status chip, and (on the day) a Live now chip with links to scanning and Q&A. */
export function EventRow({ e, onOpen, onScan, onQa }: { e: any; onOpen: () => void; onScan: () => void; onQa: () => void }) {
  const pct = e.total_seats ? Math.round((e.booked / e.total_seats) * 100) : 0;
  return (
    <View style={styles.rowWrap}>
      <Pressable onPress={onOpen} style={({ hovered }: any) => [styles.row, hovered && { backgroundColor: colors.surfaceAlt }]} accessibilityRole="link">
        <View style={{ width: 64 }}><DateBlock date={String(e.event_date).slice(0, 10)} size={28} showWeekday={false} /></View>
        <View style={{ flex: 1, gap: 6, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Text style={styles.name} numberOfLines={1}>{e.title}</Text>
            {e.live ? <Badge label="Live now" tone="danger" icon="radio" /> : null}
          </View>
          <Text style={styles.muted} numberOfLines={1}>{formatDate(String(e.event_date).slice(0, 10))} · {formatTime(e.start_time)} · {e.venue_name}</Text>
          <View style={styles.bar} accessibilityLabel={`${e.booked} of ${e.total_seats} seats sold`}>
            <View style={[styles.fill, { width: `${pct}%` }]} />
          </View>
          <Text style={styles.muted}>{e.booked} of {e.total_seats} sold ({pct}%)</Text>
        </View>
        <Badge label={statusLabel(e.status)} tone={statusTone(e.status)} />
      </Pressable>
      {e.live ? (
        <View style={styles.liveActions}>
          <Button title="Scan tickets" icon="maximize" size="sm" variant="secondary" onPress={onScan} />
          <Button title="Live Q&A and polls" icon="message-circle" size="sm" variant="secondary" onPress={onQa} />
        </View>
      ) : null}
    </View>
  );
}

export default function OrganizerHome() {
  const router = useRouter();
  const [stats, setStats] = useState<OrganizerStats | null>(null);
  const [events, setEvents] = useState<any[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    api.organizerStats().then(setStats).catch((e) => setError((e as Error).message));
    api.myEvents().then(setEvents).catch((e) => { setError((e as Error).message); setEvents([]); });
  }, []);
  useEffect(() => { load(); }, [load]);

  const fill = stats && stats.tickets_total ? Math.round((stats.tickets_sold / stats.tickets_total) * 100) : 0;
  const go = (to: string) => router.push(to as any);
  const newest = events?.[0];
  // the last two checklist steps point at the newest event when there is one
  const checklistGo = (to: string) => go(to === '/organizer/events' && newest ? `/organizer/events/${newest.event_id}` : to);
  const trend = (stats?.daily ?? []).map((d) => ({ day: d.day, value: d.tickets }));
  const anySales = trend.some((d) => d.value > 0);

  return (
    <>
      <DashHeader
        title="Overview"
        subtitle={stats ? `${stats.upcoming} upcoming ${stats.upcoming === 1 ? 'event' : 'events'}, ${stats.tickets_sold} ${stats.tickets_sold === 1 ? 'ticket' : 'tickets'} sold` : undefined}
        action={
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Button title="Refresh" size="sm" variant="quiet" icon="refresh-cw" onPress={load} />
            <Button title="New event" icon="plus" onPress={() => go('/organizer/events/new')} />
          </View>
        }
      />
      <ErrorText>{error}</ErrorText>
      {stats && !checklistDone(stats.checklist) ? <ChecklistCard checklist={stats.checklist} onGo={checklistGo} /> : null}
      {/* hero: revenue first, with the 14-day trend beside it */}
      <View style={styles.hero}>
        <View style={styles.heroLeft}>
          <Text style={styles.heroLabel}>Revenue</Text>
          <Text style={styles.heroValue}>{formatMoney(stats?.revenue ?? 0)}</Text>
          <Text style={styles.muted}>{stats ? `${stats.tickets_sold} ${stats.tickets_sold === 1 ? 'ticket' : 'tickets'} sold, ${fill}% of ${stats.tickets_total} seats` : ''}</Text>
        </View>
        <View style={styles.heroRight}>
          <Text style={styles.heroLabel}>Tickets sold, last 14 days</Text>
          {!stats ? <Skeleton height={150} /> : anySales ? <BarChart data={trend} height={150} /> : (
            <EmptyState icon="share-2" title="No sales in the last 14 days" text="Share your event link to get the first booking." action={newest && newest.status === 'PUBLISHED' ? <Button title="Open share kit" variant="secondary" size="sm" onPress={() => go(`/organizer/events/${newest.event_id}`)} /> : undefined} />
          )}
        </View>
      </View>
      <StatRow>
        <StatCard label="Tickets sold" value={String(stats?.tickets_sold ?? 0)} hint={`${fill}% sell-through`} />
        <StatCard label="Upcoming events" value={String(stats?.upcoming ?? 0)} />
        <StatCard label="Seats left" value={String(Math.max(0, (stats?.tickets_total ?? 0) - (stats?.tickets_sold ?? 0)))} />
      </StatRow>

      <Panel title="Your events" action={<Button title="See all" size="sm" variant="quiet" onPress={() => go('/organizer/events')} />} pad={false}>
        {events == null ? <Text style={[styles.muted, { padding: 20 }]}>Loading…</Text> : events.length === 0 ? (
          <EmptyState icon="calendar" title="You have no events yet" text="Create a venue, then your first event." action={<Button title="Create your first event" onPress={() => go('/organizer/events/new')} />} />
        ) : events.slice(0, 5).map((e, i) => (
          <View key={e.event_id} style={i > 0 ? { borderTopWidth: 1, borderTopColor: colors.border } : undefined}>
            <EventRow e={e} onOpen={() => go(`/organizer/events/${e.event_id}`)} onScan={() => go('/staff')} onQa={() => go(`/events/${e.event_id}/live`)} />
          </View>
        ))}
      </Panel>
    </>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted, fontSize: 13 },
  hero: { flexDirection: 'row', flexWrap: 'wrap', gap: 24, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 24 },
  heroLeft: { flexBasis: 240, flexGrow: 1, gap: 6, justifyContent: 'center' },
  heroRight: { flexBasis: 360, flexGrow: 2, gap: 8, minWidth: 280 },
  heroLabel: { fontSize: 13, color: colors.muted, fontWeight: '500' },
  heroValue: { fontFamily: font.display, fontSize: 44, color: colors.text, letterSpacing: -1 },
  rowWrap: { paddingBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 14 },
  name: { fontWeight: '600', color: colors.text, fontSize: 15, flexShrink: 1 },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.primary },
  liveActions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', paddingHorizontal: 20, paddingBottom: 14 },
});
