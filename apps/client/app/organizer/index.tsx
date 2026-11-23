import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import { colors, radius } from '../../lib/theme';
import { DashHeader, Panel, StatCard, StatRow } from '../../components/Dashboard';
import { Badge, Button, EmptyState, ErrorText } from '../../components/ui';

export default function OrganizerHome() {
  const router = useRouter();
  const [stats, setStats] = useState<any>(null);
  const [events, setEvents] = useState<any[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    api.organizerStats().then(setStats).catch((e) => setError((e as Error).message));
    api.myEvents().then(setEvents).catch((e) => { setError((e as Error).message); setEvents([]); });
  }, []);

  useEffect(() => { load(); }, [load]);

  const fill = stats && stats.tickets_total ? Math.round((stats.tickets_sold / stats.tickets_total) * 100) : 0;

  return (
    <>
      <DashHeader
        title="Overview"
        subtitle={stats ? `${stats.upcoming} upcoming ${stats.upcoming === 1 ? 'event' : 'events'}, ${stats.tickets_sold} ${stats.tickets_sold === 1 ? 'ticket' : 'tickets'} sold` : undefined}
        action={
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Button title="Refresh" size="sm" variant="ghost" icon="refresh-cw" onPress={load} />
            <Button title="New event" icon="plus" onPress={() => router.push('/organizer/events/new')} />
          </View>
        }
      />
      <ErrorText>{error}</ErrorText>
      <StatRow>
        <StatCard icon="dollar-sign" label="Revenue" value={formatMoney(stats?.revenue ?? 0)} tone="success" />
        <StatCard icon="tag" label="Tickets sold" value={String(stats?.tickets_sold ?? 0)} hint={`${fill}% of ${stats?.tickets_total ?? 0} seats`} />
        <StatCard icon="calendar" label="Upcoming events" value={String(stats?.upcoming ?? 0)} tone="accent" />
      </StatRow>

      <Panel title="Your events" action={<Button title="See all" size="sm" variant="ghost" onPress={() => router.push('/organizer/events')} />} pad={false}>
        {events == null ? <Text style={styles.pad}>Loading…</Text> : events.length === 0 ? (
          <EmptyState icon="calendar" title="You have no events yet" text="Create a venue, then your first event." action={<Button title="Create your first event" onPress={() => router.push('/organizer/events/new')} />} />
        ) : events.slice(0, 5).map((e) => (
          <Pressable key={e.event_id} onPress={() => router.push(`/organizer/events/${e.event_id}`)} style={({ hovered }: any) => [styles.row, hovered && { backgroundColor: colors.surfaceAlt }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.name}>{e.title}</Text>
              <Text style={styles.muted}>{String(e.event_date).slice(0, 10)} · {e.venue_name}</Text>
            </View>
            <Text style={styles.muted}>{e.booked}/{e.total_seats}</Text>
            <Badge label={e.status} tone={e.status === 'PUBLISHED' ? 'success' : e.status === 'CANCELLED' ? 'danger' : 'neutral'} />
          </Pressable>
        ))}
      </Panel>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 14, borderTopWidth: 1, borderTopColor: colors.border },
  name: { fontWeight: '600', color: colors.text, fontSize: 15 },
  muted: { color: colors.muted, fontSize: 13 },
  pad: { padding: 20, color: colors.muted },
});
void radius;
