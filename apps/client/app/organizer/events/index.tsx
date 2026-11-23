import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '../../../lib/api';
import { statusLabel, statusTone } from '../../../lib/eventStatus';
import { formatDate, formatTime } from '../../../lib/format';
import { colors, radius } from '../../../lib/theme';
import { Cover } from '../../../components/Cover';
import { DashHeader } from '../../../components/Dashboard';
import { Badge, Button, EmptyState, ErrorText, Input, Segmented, Skeleton } from '../../../components/ui';

type Filter = 'ALL' | 'PUBLISHED' | 'DRAFT' | 'CANCELLED';

export default function OrganizerEvents() {
  const router = useRouter();
  const [events, setEvents] = useState<any[] | null>(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    api.myEvents().then(setEvents).catch((e) => { setError(e.message); setEvents([]); });
  }, []);
  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (events ?? []).filter((e) => {
      if (filter !== 'ALL' && e.status !== filter) return false;
      if (needle && !`${e.title} ${e.venue_name ?? ''}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [events, q, filter]);

  return (
    <>
      <DashHeader
        title="Events"
        subtitle={events ? `${events.length} ${events.length === 1 ? 'event' : 'events'}` : undefined}
        action={
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Button title="Refresh" size="sm" variant="ghost" icon="refresh-cw" onPress={load} />
            <Button title="New event" icon="plus" onPress={() => router.push('/organizer/events/new')} />
          </View>
        }
      />
      <View style={{ gap: 10 }}>
        <Input icon="search" placeholder="Search by event title or venue" value={q} onChangeText={setQ} />
        <Segmented<Filter>
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'ALL', label: 'All' },
            { value: 'PUBLISHED', label: 'Published' },
            { value: 'DRAFT', label: 'Draft' },
            { value: 'CANCELLED', label: 'Cancelled' },
          ]}
        />
      </View>
      <ErrorText>{error}</ErrorText>
      {events == null && <View style={{ gap: 12 }}><Skeleton height={96} /><Skeleton height={96} /></View>}
      {events && shown.length === 0 && !error && (
        <EmptyState
          icon="calendar"
          title={filter === 'ALL' ? 'You have no events yet' : `No ${filter.toLowerCase()} events`}
          text={filter === 'ALL' ? 'Create a venue, then your first event.' : 'Switch the status tab above to view other events.'}
          action={filter === 'ALL' ? <Button title="Create your first event" onPress={() => router.push('/organizer/events/new')} /> : <Button title="Show all" variant="secondary" onPress={() => setFilter('ALL')} />}
        />
      )}
      <View style={{ gap: 12 }}>
        {shown.map((e) => {
          const pct = e.total_seats ? Math.round((e.booked / e.total_seats) * 100) : 0;
          return (
            <View key={e.event_id} style={{ gap: 8 }}>
            <Pressable onPress={() => router.push(`/organizer/events/${e.event_id}`)} style={({ hovered }: any) => [styles.row, hovered && { borderColor: colors.primary }]}>
              <Cover category={e.category} imageUrl={e.image_url} seed={e.event_id} height={84} style={{ width: 84, borderRadius: radius.md }} />
              <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Text style={styles.name} numberOfLines={1}>{e.title}</Text>
                  {e.live ? <Badge label="Live now" tone="danger" icon="radio" /> : null}
                </View>
                <Text style={styles.muted}>{formatDate(String(e.event_date))} · {formatTime(e.start_time)} · {e.venue_name}</Text>
                <View style={styles.bar}><View style={[styles.fill, { width: `${pct}%` }]} /></View>
                <Text style={styles.muted}>{e.booked} of {e.total_seats} seats sold ({pct}%)</Text>
              </View>
              <Badge label={statusLabel(e.status)} tone={statusTone(e.status)} />
            </Pressable>
            {e.live ? (
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', paddingLeft: 4 }}>
                <Button title="Scan tickets" icon="maximize" size="sm" variant="secondary" onPress={() => router.push('/staff')} />
                <Button title="Live Q&A and polls" icon="message-circle" size="sm" variant="secondary" onPress={() => router.push(`/events/${e.event_id}/live`)} />
              </View>
            ) : null}
            </View>
          );
        })}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 14, alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.lg, padding: 12, borderWidth: 1, borderColor: colors.border },
  name: { fontSize: 16, fontWeight: '600', color: colors.text },
  muted: { fontSize: 13, color: colors.muted },
  bar: { height: 6, borderRadius: 6, backgroundColor: colors.surfaceAlt, overflow: 'hidden', marginTop: 2 },
  fill: { height: 6, borderRadius: 6, backgroundColor: colors.primary },
});
