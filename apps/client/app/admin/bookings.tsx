import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import { colors } from '../../lib/theme';
import { DashHeader, Panel } from '../../components/Dashboard';
import { Badge, Button, ErrorText, Input, Segmented } from '../../components/ui';

const tone = { CONFIRMED: 'success', PENDING: 'warning', EXPIRED: 'neutral', CANCELLED: 'danger' } as const;
type Filter = 'ALL' | 'CONFIRMED' | 'PENDING' | 'OTHER';

const payLabel = (m?: string | null) =>
  m === 'BOX_OFFICE_CASH' ? 'Box Cash' : m === 'BOX_OFFICE_CARD' ? 'Box Card' : 'Online';

export default function AdminBookings() {
  const [rows, setRows] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');
  const [confirm, setConfirm] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => api.adminBookings().then(setRows).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const releaseHold = async (bookingId: number) => {
    setBusy(true); setError(null);
    try {
      await api.adminCancelBooking(bookingId);
      setConfirm(null);
      await load();
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((b) => {
      if (filter === 'CONFIRMED' && b.status !== 'CONFIRMED') return false;
      if (filter === 'PENDING' && b.status !== 'PENDING') return false;
      if (filter === 'OTHER' && b.status !== 'EXPIRED' && b.status !== 'CANCELLED') return false;
      if (needle && !`#${b.booking_id} ${b.title} ${b.email} ${b.customer_name ?? ''}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [rows, q, filter]);

  return (
    <>
      <DashHeader title="Bookings" subtitle="The latest 200 orders across Online and Box Office." action={<Button title="Refresh" size="sm" variant="ghost" icon="refresh-cw" onPress={load} />} />
      <View style={{ gap: 10 }}>
        <Input icon="search" placeholder="Search by #order, customer, email, or event" value={q} onChangeText={setQ} />
        <Segmented<Filter>
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'ALL', label: 'All' },
            { value: 'CONFIRMED', label: 'Confirmed' },
            { value: 'PENDING', label: 'Pending holds' },
            { value: 'OTHER', label: 'Cancelled / Expired' },
          ]}
        />
      </View>
      <ErrorText>{error}</ErrorText>
      <Panel pad={false}>
        {shown.map((b, i) => (
          <View key={b.booking_id} style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
            <View style={{ flex: 1, minWidth: 200, gap: 2 }}>
              <Text style={styles.name}>#{b.booking_id} · {b.title}</Text>
              <Text style={styles.muted}>
                {b.customer_name ? `${b.customer_name} (${b.email})` : b.email} · {new Date(b.created_at).toLocaleString()}
              </Text>
            </View>
            {b.status === 'CONFIRMED' && <Badge label={payLabel(b.payment_method)} tone="neutral" />}
            <Text style={styles.total}>{formatMoney(b.total_amount)}</Text>
            {b.payment_status === 'REFUNDED' ? <Badge label="Refunded" tone="warning" /> : <Badge label={b.status} tone={tone[b.status as keyof typeof tone]} />}
            {b.status === 'PENDING' && (
              confirm === b.booking_id ? (
                <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                  <Button title="Confirm release" size="sm" variant="danger" loading={busy} onPress={() => releaseHold(b.booking_id)} />
                  <Button title="No" size="sm" variant="ghost" onPress={() => setConfirm(null)} />
                </View>
              ) : (
                <Button title="Release hold" size="sm" variant="danger" onPress={() => setConfirm(b.booking_id)} />
              )
            )}
          </View>
        ))}
        {shown.length === 0 && <Text style={[styles.muted, { padding: 20 }]}>No bookings match.</Text>}
      </Panel>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, flexWrap: 'wrap' },
  name: { fontWeight: '800', color: colors.text },
  muted: { color: colors.muted, fontSize: 13 },
  total: { fontWeight: '800', color: colors.text },
});
