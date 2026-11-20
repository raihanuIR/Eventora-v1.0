import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import { colors } from '../../lib/theme';
import { DashHeader, Panel, StatCard, StatRow } from '../../components/Dashboard';
import { ErrorText } from '../../components/ui';

export default function AdminReports() {
  const [rows, setRows] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { api.salesReport().then(setRows).catch((e) => setError(e.message)); }, []);

  const revenue = rows.reduce((s, r) => s + Number(r.revenue), 0);
  const sold = rows.reduce((s, r) => s + r.seats_sold, 0);
  const total = rows.reduce((s, r) => s + r.seats_total, 0);

  return (
    <>
      <DashHeader title="Sales report" subtitle="Revenue and seats sold per event." />
      <ErrorText>{error}</ErrorText>
      <StatRow>
        <StatCard icon="dollar-sign" label="Total revenue" value={formatMoney(revenue)} tone="success" />
        <StatCard icon="tag" label="Seats sold" value={`${sold} / ${total}`} hint={`${total ? Math.round((sold / total) * 100) : 0}% sell-through`} />
      </StatRow>
      <Panel title="By event" pad={false}>
        {rows.map((r, i) => {
          const pct = r.seats_total ? Math.round((r.seats_sold / r.seats_total) * 100) : 0;
          return (
            <View key={r.event_id} style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
              <View style={{ flex: 1, minWidth: 200, gap: 6 }}>
                <Text style={styles.name}>{r.title}</Text>
                <View style={styles.bar}><View style={[styles.fill, { width: `${pct}%` }]} /></View>
                <Text style={styles.muted}>{r.seats_sold} of {r.seats_total} seats ({pct}%)</Text>
              </View>
              <Text style={styles.total}>{formatMoney(r.revenue)}</Text>
            </View>
          );
        })}
      </Panel>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 18, flexWrap: 'wrap' },
  name: { fontWeight: '800', color: colors.text },
  muted: { color: colors.muted, fontSize: 13 },
  total: { fontSize: 18, fontWeight: '800', color: colors.text },
  bar: { height: 6, borderRadius: 6, backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 6, backgroundColor: colors.primary },
});
void View;
