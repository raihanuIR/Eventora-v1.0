import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import { colors, radius } from '../../lib/theme';
import { DashHeader, Panel, StatCard, StatRow } from '../../components/Dashboard';
import { Icon } from '../../components/Icon';
import { Button } from '../../components/ui';

/** Bar chart of confirmed revenue for the last 14 days (plain flex layout, so it always fits its panel). */
function RevenueChart({ data }: { data: { day: string; revenue: number; orders: number }[] }) {
  const H = 170;
  const max = Math.max(1, ...data.map((d) => Number(d.revenue)));
  return (
    <View style={{ gap: 8 }}>
      <View style={{ height: H, flexDirection: 'row', alignItems: 'flex-end', gap: 6, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        {data.map((d) => {
          const h = Math.max(3, (H * Number(d.revenue)) / max);
          const has = Number(d.revenue) > 0;
          return (
            <View key={d.day} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: H }}>
              {has && <Text style={styles.val}>{formatMoney(d.revenue)}</Text>}
              <View style={{ width: '70%', height: h, borderTopLeftRadius: 6, borderTopRightRadius: 6, backgroundColor: has ? colors.primary : colors.border }} />
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {data.map((d, i) => (
          <Text key={d.day} style={[styles.day, { flex: 1 }]} numberOfLines={1}>{i % 2 === 0 ? String(d.day).slice(5, 10) : ''}</Text>
        ))}
      </View>
    </View>
  );
}

export default function AdminHome() {
  const router = useRouter();
  const [s, setS] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    api.adminStats().then(setS).catch((e) => setError(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <>
      <DashHeader
        title="Overview"
        subtitle="Platform activity at a glance."
        action={<Button title="Refresh" size="sm" variant="ghost" icon="refresh-cw" onPress={load} />}
      />
      {error && <Text style={{ color: colors.danger }}>{error}</Text>}
      {(s?.pending_requests ?? 0) > 0 && (
        <Pressable onPress={() => router.push('/admin/requests')} style={styles.alert}>
          <Icon name="user-check" size={18} color={colors.primary} />
          <Text style={styles.alertText}>
            <Text style={{ fontWeight: '800' }}>{s.pending_requests} organizer {s.pending_requests === 1 ? 'request' : 'requests'}</Text> waiting for review.
          </Text>
          <Icon name="arrow-right" size={16} color={colors.primary} />
        </Pressable>
      )}
      <StatRow>
        <StatCard icon="dollar-sign" label="Total revenue" value={formatMoney(s?.revenue ?? 0)} tone="success" />
        <StatCard icon="shopping-bag" label="Confirmed orders" value={String(s?.orders ?? 0)} />
        <StatCard icon="tag" label="Tickets issued" value={String(s?.tickets ?? 0)} tone="accent" />
      </StatRow>
      <StatRow>
        <StatCard icon="calendar" label="Live events" value={String(s?.live_events ?? 0)} />
        <StatCard icon="users" label="Users" value={String(s?.users ?? 0)} tone="warning" />
        <StatCard icon="user-check" label="Role requests" value={String(s?.pending_requests ?? 0)} hint="Waiting for review" tone="accent" />
        <StatCard icon="clock" label="Active seat holds" value={String(s?.active_holds ?? 0)} hint="People in checkout now" tone="warning" />
      </StatRow>
      <Panel title="Revenue, last 14 days">
        {s ? <RevenueChart data={s.daily} /> : <Text style={styles.muted}>Loading…</Text>}
      </Panel>
    </>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted },
  val: { fontSize: 10, color: colors.muted, marginBottom: 3 },
  day: { fontSize: 10, color: colors.muted, textAlign: 'center' },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.primarySoft, paddingHorizontal: 14, paddingVertical: 12, borderRadius: radius.md },
  alertText: { flex: 1, color: colors.primaryDark, fontSize: 14 },
});
