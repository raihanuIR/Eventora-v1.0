import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import { colors, radius } from '../../lib/theme';
import { DashHeader, Panel, StatCard, StatRow } from '../../components/Dashboard';
import { Avatar, Badge, Button, Chip, ErrorText, Input, Skeleton, SuccessText } from '../../components/ui';

const METHODS = ['BANK', 'BKASH', 'NAGAD', 'CASH'] as const;
type Method = (typeof METHODS)[number];

export default function AdminPayouts() {
  const [data, setData] = useState<any>(null);
  const [paying, setPaying] = useState<any>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<Method>('BANK');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    api.adminPayouts().then(setData).catch((e) => setError((e as Error).message));
  }, []);
  useEffect(() => { load(); }, [load]);

  const startPay = (org: any) => {
    setPaying(org);
    setAmount(org.balance_due > 0 ? String(org.balance_due) : '');
    setMethod('BANK');
    setReference('');
    setNote('');
    setError(null);
    setSaved(null);
  };

  const submitPayout = async () => {
    if (!paying) return;
    const amt = Number(amount);
    if (!amt || amt <= 0) { setError('Enter a valid payout amount.'); return; }
    setBusy(true); setError(null); setSaved(null);
    try {
      await api.recordPayout({
        organizer_id: paying.organizer_id,
        amount: amt,
        method,
        reference: reference.trim(),
        note: note.trim(),
      });
      setSaved(`Recorded ${formatMoney(amt)} payout to ${paying.name}.`);
      setPaying(null);
      await load();
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };

  const orgs: any[] = data?.organizers ?? [];
  const totalCommission = orgs.reduce((s, o) => s + Number(o.total_commission ?? 0), 0);
  const totalPaidOut = orgs.reduce((s, o) => s + Number(o.paid_out ?? 0), 0);
  const totalBalance = orgs.reduce((s, o) => s + Math.max(0, Number(o.balance_due ?? 0)), 0);
  const onlinePct = Math.round((data?.rates?.online ?? 0.05) * 100);
  const boxPct = Math.round((data?.rates?.box_office ?? 0.02) * 100);

  return (
    <>
      <DashHeader
        title="Payouts & commission"
        subtitle={`Commission: ${onlinePct}% online · ${boxPct}% box office. Settle net online balances to organizers.`}
        action={<Button title="Refresh" size="sm" variant="ghost" icon="refresh-cw" onPress={load} />}
      />
      <ErrorText>{error}</ErrorText>
      <SuccessText>{saved}</SuccessText>
      {!data && !error && <Skeleton height={110} />}
      {data && (
        <>
          <StatRow>
            <StatCard icon="trending-up" label="Platform commission" value={formatMoney(totalCommission)} tone="success" hint={`${onlinePct}% online + ${boxPct}% box office`} />
            <StatCard icon="clock" label="Balance owed to organizers" value={formatMoney(totalBalance)} tone="warning" />
            <StatCard icon="check-circle" label="Total paid out" value={formatMoney(totalPaidOut)} tone="accent" />
          </StatRow>

          <Panel title={`Organizers (${orgs.length})`} pad={false}>
            {orgs.length === 0 ? (
              <Text style={[styles.muted, { padding: 20 }]}>No organizers yet.</Text>
            ) : (
              orgs.map((o, i) => {
                const bal = Number(o.balance_due ?? 0);
                return (
                  <View key={o.organizer_id} style={[styles.orgWrap, i > 0 && styles.border]}>
                    <View style={styles.row}>
                      <Avatar name={o.name} size={40} />
                      <View style={{ flex: 1, minWidth: 200, gap: 2 }}>
                        <Text style={styles.name}>{o.name}</Text>
                        <Text style={styles.muted}>{o.email}</Text>
                        <Text style={styles.breakdown}>
                          Online {formatMoney(o.online_gross)} · Box Office {formatMoney(o.box_office_gross)} · Commission {formatMoney(o.total_commission)} · Paid {formatMoney(o.paid_out)}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 4 }}>
                        <Text style={[styles.bal, bal < 0 && { color: colors.danger }]}>
                          {bal < 0 ? `-${formatMoney(Math.abs(bal))}` : formatMoney(bal)}
                        </Text>
                        <Badge label={bal > 0 ? 'Balance due' : bal < 0 ? 'Owes platform' : 'Settled'} tone={bal > 0 ? 'warning' : bal < 0 ? 'danger' : 'success'} />
                      </View>
                      <Button
                        title={paying?.organizer_id === o.organizer_id ? 'Close' : 'Record payout'}
                        size="sm"
                        variant={bal > 0 ? 'primary' : 'secondary'}
                        onPress={() => (paying?.organizer_id === o.organizer_id ? setPaying(null) : startPay(o))}
                      />
                    </View>

                    {paying?.organizer_id === o.organizer_id && (
                      <View style={styles.payBox}>
                        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                          <View style={{ flex: 1, minWidth: 160 }}>
                            <Input label="Amount (৳)" keyboardType="numeric" value={amount} onChangeText={setAmount} placeholder="e.g. 5000" />
                          </View>
                          <View style={{ flex: 1, minWidth: 180 }}>
                            <Input label="Reference / Txn ID (optional)" value={reference} onChangeText={setReference} placeholder="e.g. BKASH-928374" />
                          </View>
                        </View>
                        <View style={{ gap: 6 }}>
                          <Text style={styles.label}>Method</Text>
                          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                            {METHODS.map((m) => <Chip key={m} label={m} active={method === m} onPress={() => setMethod(m)} />)}
                          </View>
                        </View>
                        <Input label="Note (optional)" value={note} onChangeText={setNote} placeholder="e.g. Settlement for Spring Concert 2026" />
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <Button title="Confirm payout" size="sm" loading={busy} onPress={submitPayout} />
                          <Button title="Cancel" size="sm" variant="ghost" onPress={() => setPaying(null)} />
                        </View>
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </Panel>

          <Panel title={`Recent payouts (${data.payouts.length})`} pad={false}>
            {data.payouts.length === 0 ? (
              <Text style={[styles.muted, { padding: 20 }]}>No payouts recorded yet.</Text>
            ) : (
              data.payouts.map((p: any, i: number) => (
                <View key={p.payout_id} style={[styles.row, i > 0 && styles.border, { padding: 16 }]}>
                  <View style={{ flex: 1, minWidth: 180, gap: 2 }}>
                    <Text style={styles.name}>#{p.payout_id} · {p.organizer_name}{p.reference ? ` · ${p.reference}` : ''}</Text>
                    <Text style={styles.muted}>
                      {new Date(p.created_at).toLocaleString()}{p.recorded_by_name ? ` · by ${p.recorded_by_name}` : ''}{p.note ? ` · ${p.note}` : ''}
                    </Text>
                  </View>
                  <Badge label={p.method} tone="neutral" />
                  <Text style={styles.paidAmt}>{formatMoney(p.amount)}</Text>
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
  orgWrap: { padding: 16, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  border: { borderTopWidth: 1, borderTopColor: colors.border },
  name: { fontWeight: '600', color: colors.text, fontSize: 15 },
  muted: { color: colors.muted, fontSize: 12 },
  breakdown: { color: colors.textSoft, fontSize: 12, fontWeight: '600', marginTop: 2 },
  bal: { fontSize: 17, fontWeight: '700', color: colors.text },
  paidAmt: { fontSize: 16, fontWeight: '600', color: colors.success },
  label: { fontSize: 12, fontWeight: '700', color: colors.textSoft },
  payBox: { backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: 14, gap: 10 },
});
