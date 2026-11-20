import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import { colors, radius } from '../../lib/theme';
import { DashHeader, Panel, StatCard, StatRow } from '../../components/Dashboard';
import { Badge, Button, ErrorText, Skeleton } from '../../components/ui';

export default function OrganizerPayouts() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    api.organizerPayouts().then(setData).catch((e) => setError((e as Error).message));
  }, []);
  useEffect(() => { load(); }, [load]);

  const s = data?.summary;
  const onlinePct = Math.round((data?.rates?.online ?? 0.05) * 100);
  const boxPct = Math.round((data?.rates?.box_office ?? 0.02) * 100);
  const balance = Number(s?.balance_due ?? 0);

  return (
    <>
      <DashHeader
        title="Payouts & commission"
        subtitle={`Platform commission: ${onlinePct}% on Online sales · ${boxPct}% on Box Office sales.`}
        action={<Button title="Refresh" size="sm" variant="ghost" icon="refresh-cw" onPress={load} />}
      />
      <ErrorText>{error}</ErrorText>
      {!data && !error && <Skeleton height={110} />}
      {s && (
        <>
          <StatRow>
            <StatCard
              icon="dollar-sign"
              label={balance < 0 ? 'Owed to Eventora' : 'Balance due to you'}
              value={formatMoney(Math.abs(balance))}
              tone={balance < 0 ? 'warning' : 'success'}
              hint={balance < 0 ? 'Box office commission exceeds online balance' : 'Online gross minus commissions & payouts'}
            />
            <StatCard icon="globe" label="Online gross" value={formatMoney(s.online_gross)} hint={`Commission (${onlinePct}%): ${formatMoney(s.online_commission)}`} />
            <StatCard icon="monitor" label="Box office gross" value={formatMoney(s.box_office_gross)} hint={`Commission (${boxPct}%): ${formatMoney(s.box_office_commission)}`} tone="accent" />
            <StatCard icon="check-circle" label="Paid out" value={formatMoney(s.paid_out)} hint={`Total commission: ${formatMoney(s.total_commission)}`} />
          </StatRow>

          <Panel title="How settlement works">
            <Text style={styles.note}>
              • Eventora collects online ticket payments and deducts <Text style={styles.bold}>{onlinePct}%</Text> commission on online sales and <Text style={styles.bold}>{boxPct}%</Text> on staff Box Office sales.
            </Text>
            <Text style={styles.note}>
              • You keep all Box Office cash/card collected at the venue; its {boxPct}% commission is automatically deducted from your online payout balance.
            </Text>
            <Text style={styles.note}>
              • Admin transfers your net balance via Bank, bKash, Nagad, or Cash and logs every payout below.
            </Text>
          </Panel>

          <Panel title={`Payout history (${data.payouts.length})`} pad={false}>
            {data.payouts.length === 0 ? (
              <Text style={[styles.muted, { padding: 20 }]}>No payouts recorded yet.</Text>
            ) : (
              data.payouts.map((p: any, i: number) => (
                <View key={p.payout_id} style={[styles.row, i > 0 && styles.border]}>
                  <View style={{ flex: 1, minWidth: 180, gap: 2 }}>
                    <Text style={styles.name}>Payout #{p.payout_id}{p.reference ? ` · Ref: ${p.reference}` : ''}</Text>
                    <Text style={styles.muted}>
                      {new Date(p.created_at).toLocaleString()}{p.note ? ` · ${p.note}` : ''}
                    </Text>
                  </View>
                  <Badge label={p.method} tone="neutral" />
                  <Text style={styles.amount}>{formatMoney(p.amount)}</Text>
                </View>
              ))
            )}
          </Panel>
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  note: { fontSize: 13, color: colors.textSoft, lineHeight: 20 },
  bold: { fontWeight: '800', color: colors.text },
  muted: { color: colors.muted, fontSize: 13 },
  name: { fontWeight: '800', color: colors.text, fontSize: 14 },
  amount: { fontWeight: '800', color: colors.success, fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, flexWrap: 'wrap' },
  border: { borderTopWidth: 1, borderTopColor: colors.border },
});
void radius;
