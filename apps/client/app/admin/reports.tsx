import React, { useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import { colors } from '../../lib/theme';
import { DashHeader, Panel, StatCard, StatRow } from '../../components/Dashboard';
import { Button, EmptyState, ErrorText, Segmented } from '../../components/ui';

type Range = 'ALL' | '7' | '14' | '30';

export default function AdminReports() {
  const [raw, setRaw] = useState<any[]>([]);
  const [range, setRange] = useState<Range>('ALL');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setError(null);
    api.salesReport(range === 'ALL' ? undefined : Number(range)).then(setRaw).catch((e) => setError(e.message));
  }, [range]);
  // biggest earners first
  const rows = useMemo(() => [...raw].sort((a, b) => Number(b.revenue) - Number(a.revenue)), [raw]);

  const revenue = rows.reduce((s, r) => s + Number(r.revenue), 0);
  const onlineRev = rows.reduce((s, r) => s + Number(r.online_revenue ?? 0), 0);
  const cashRev = rows.reduce((s, r) => s + Number(r.box_cash_revenue ?? 0), 0);
  const cardRev = rows.reduce((s, r) => s + Number(r.box_card_revenue ?? 0), 0);
  const commission = rows.reduce((s, r) => s + Number(r.platform_commission ?? 0), 0);
  const sold = rows.reduce((s, r) => s + r.seats_sold, 0);
  const total = rows.reduce((s, r) => s + r.seats_total, 0);

  const exportCsv = () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const escCsv = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = ['Event ID', 'Title', 'Date', 'Status', 'Seats Sold', 'Total Seats', 'Fill %', 'Online Revenue', 'Box Cash', 'Box Card', 'Platform Commission', 'Total Revenue'];
    const lines = rows.map((r) => {
      const pct = r.seats_total ? Math.round((r.seats_sold / r.seats_total) * 100) : 0;
      return [r.event_id, r.title, String(r.event_date ?? '').slice(0, 10), r.status ?? '', r.seats_sold, r.seats_total, `${pct}%`, r.online_revenue ?? 0, r.box_cash_revenue ?? 0, r.box_card_revenue ?? 0, r.platform_commission ?? 0, r.revenue]
        .map(escCsv)
        .join(',');
    });
    const csv = [header.join(','), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'eventora-sales-report.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <DashHeader
        title="Sales report"
        subtitle="Revenue and seats sold per active event (cancelled events excluded)."
        action={Platform.OS === 'web' && rows.length > 0 ? <Button title="Export CSV" size="sm" variant="secondary" icon="download" onPress={exportCsv} /> : undefined}
      />
      <Segmented<Range>
        value={range}
        onChange={setRange}
        options={[{ value: 'ALL', label: 'All time' }, { value: '7', label: 'Last 7 days' }, { value: '14', label: 'Last 14 days' }, { value: '30', label: 'Last 30 days' }]}
      />
      <ErrorText>{error}</ErrorText>
      <StatRow>
        <StatCard icon="dollar-sign" label="Total revenue" value={formatMoney(revenue)} tone="success" />
        <StatCard icon="trending-up" label="Platform commission" value={formatMoney(commission)} tone="accent" hint="5% online · 2% box office" />
        <StatCard icon="globe" label="Online sales" value={formatMoney(onlineRev)} />
        <StatCard icon="dollar-sign" label="Box office cash" value={formatMoney(cashRev)} tone="warning" />
        <StatCard icon="credit-card" label="Box office card" value={formatMoney(cardRev)} />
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
                <Text style={styles.muted}>
                  {r.seats_sold} of {r.seats_total} seats ({pct}%) · Online {formatMoney(r.online_revenue ?? 0)} · Cash {formatMoney(r.box_cash_revenue ?? 0)} · Card {formatMoney(r.box_card_revenue ?? 0)}
                </Text>
              </View>
              <Text style={styles.total}>{formatMoney(r.revenue)}</Text>
            </View>
          );
        })}
        {rows.length === 0 && <EmptyState icon="bar-chart-2" title={range === 'ALL' ? 'No sales yet' : 'No sales in this period'} text="Revenue and seats sold per event show up here once tickets are bought." />}
      </Panel>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 18, flexWrap: 'wrap' },
  name: { fontWeight: '600', color: colors.text },
  muted: { color: colors.muted, fontSize: 13 },
  total: { fontSize: 18, fontWeight: '700', color: colors.text },
  bar: { height: 6, borderRadius: 6, backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 6, backgroundColor: colors.primary },
});
