import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { colors } from '../../lib/theme';
import { DashHeader, Panel } from '../../components/Dashboard';
import { Badge, Button, ErrorText } from '../../components/ui';

export default function AdminEvents() {
  const router = useRouter();
  const [events, setEvents] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<number | null>(null);
  const load = useCallback(() => api.myEvents().then(setEvents).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const cancel = async (id: number) => {
    setError(null);
    try { await api.cancelEvent(id); setConfirm(null); await load(); } catch (e) { setError((e as Error).message); }
  };

  return (
    <>
      <DashHeader title="Events" subtitle="Every event on the platform." />
      <ErrorText>{error}</ErrorText>
      <Panel pad={false}>
        {events.map((e, i) => (
          <View key={e.event_id} style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
            <View style={{ flex: 1, minWidth: 200, gap: 2 }}>
              <Text style={styles.name}>{e.title}</Text>
              <Text style={styles.muted}>{formatDate(String(e.event_date))} · {e.venue_name} · {e.booked}/{e.total_seats} sold</Text>
            </View>
            <Badge label={e.status} tone={e.status === 'PUBLISHED' ? 'success' : e.status === 'CANCELLED' ? 'danger' : 'neutral'} />
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <Button title="Open" size="sm" variant="ghost" onPress={() => router.push(`/organizer/events/${e.event_id}`)} />
              {e.status !== 'CANCELLED' && (confirm === e.event_id
                ? <><Button title="Confirm cancel" size="sm" variant="danger" onPress={() => cancel(e.event_id)} /><Button title="No" size="sm" variant="ghost" onPress={() => setConfirm(null)} /></>
                : <Button title="Cancel" size="sm" variant="ghost" onPress={() => setConfirm(e.event_id)} />)}
            </View>
          </View>
        ))}
        {events.length === 0 && <Text style={[styles.muted, { padding: 20 }]}>No events.</Text>}
      </Panel>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, flexWrap: 'wrap' },
  name: { fontWeight: '800', color: colors.text },
  muted: { color: colors.muted, fontSize: 13 },
});
