import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '../../../lib/api';
import { formatDate, formatTime } from '../../../lib/format';
import { colors, radius } from '../../../lib/theme';
import { Cover } from '../../../components/Cover';
import { DashHeader } from '../../../components/Dashboard';
import { Badge, Button, EmptyState, ErrorText, Skeleton } from '../../../components/ui';

export default function OrganizerEvents() {
  const router = useRouter();
  const [events, setEvents] = useState<any[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { api.myEvents().then(setEvents).catch((e) => { setError(e.message); setEvents([]); }); }, []);

  return (
    <>
      <DashHeader title="Events" subtitle="Create, publish and manage your events." action={<Button title="New event" icon="plus" onPress={() => router.push('/organizer/events/new')} />} />
      <ErrorText>{error}</ErrorText>
      {events == null && <View style={{ gap: 12 }}><Skeleton height={96} /><Skeleton height={96} /></View>}
      {events?.length === 0 && !error && <EmptyState icon="calendar" title="No events yet" text="Create a venue, then your first event." action={<Button title="Create event" onPress={() => router.push('/organizer/events/new')} />} />}
      <View style={{ gap: 12 }}>
        {events?.map((e) => {
          const pct = e.total_seats ? Math.round((e.booked / e.total_seats) * 100) : 0;
          return (
            <Pressable key={e.event_id} onPress={() => router.push(`/organizer/events/${e.event_id}`)} style={({ hovered }: any) => [styles.row, hovered && { borderColor: colors.primary }]}>
              <Cover category={e.category} imageUrl={e.image_url} height={84} iconSize={26} style={{ width: 84, borderRadius: radius.md }} />
              <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
                <Text style={styles.name} numberOfLines={1}>{e.title}</Text>
                <Text style={styles.muted}>{formatDate(String(e.event_date))} · {formatTime(e.start_time)} · {e.venue_name}</Text>
                <View style={styles.bar}><View style={[styles.fill, { width: `${pct}%` }]} /></View>
                <Text style={styles.muted}>{e.booked} of {e.total_seats} seats sold ({pct}%)</Text>
              </View>
              <Badge label={e.status} tone={e.status === 'PUBLISHED' ? 'success' : e.status === 'CANCELLED' ? 'danger' : 'neutral'} />
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 14, alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.lg, padding: 12, borderWidth: 1, borderColor: colors.border },
  name: { fontSize: 16, fontWeight: '800', color: colors.text },
  muted: { fontSize: 13, color: colors.muted },
  bar: { height: 6, borderRadius: 6, backgroundColor: colors.surfaceAlt, overflow: 'hidden', marginTop: 2 },
  fill: { height: 6, borderRadius: 6, backgroundColor: colors.primary },
});
