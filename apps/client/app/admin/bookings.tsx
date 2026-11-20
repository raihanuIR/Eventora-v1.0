import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import { colors } from '../../lib/theme';
import { DashHeader, Panel } from '../../components/Dashboard';
import { Badge, Button, ErrorText } from '../../components/ui';

const tone = { CONFIRMED: 'success', PENDING: 'warning', EXPIRED: 'neutral', CANCELLED: 'danger' } as const;

export default function AdminBookings() {
  const [rows, setRows] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => api.adminBookings().then(setRows).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  return (
    <>
      <DashHeader title="Bookings" subtitle="The latest 200 orders. Pending orders are seat holds in checkout." />
      <ErrorText>{error}</ErrorText>
      <Panel pad={false}>
        {rows.map((b, i) => (
          <View key={b.booking_id} style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
            <View style={{ flex: 1, minWidth: 200, gap: 2 }}>
              <Text style={styles.name}>#{b.booking_id} · {b.title}</Text>
              <Text style={styles.muted}>{b.email} · {new Date(b.created_at).toLocaleString()}</Text>
            </View>
            <Text style={styles.total}>{formatMoney(b.total_amount)}</Text>
            <Badge label={b.status} tone={tone[b.status as keyof typeof tone]} />
            {b.status === 'PENDING' && <Button title="Release hold" size="sm" variant="danger" onPress={async () => { try { await api.adminCancelBooking(b.booking_id); load(); } catch (e) { setError((e as Error).message); } }} />}
          </View>
        ))}
        {rows.length === 0 && <Text style={[styles.muted, { padding: 20 }]}>No bookings yet.</Text>}
      </Panel>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, flexWrap: 'wrap' },
  name: { fontWeight: '800', color: colors.text },
  muted: { color: colors.muted, fontSize: 13 },
  total: { fontWeight: '800', color: colors.text },
});
