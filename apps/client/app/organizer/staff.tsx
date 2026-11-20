import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import { colors, radius } from '../../lib/theme';
import { DashHeader, Panel } from '../../components/Dashboard';
import { Avatar, Badge, Button, ErrorText, Input, SuccessText } from '../../components/ui';

const tone = { PENDING: 'warning', ACCEPTED: 'success', DECLINED: 'danger', CANCELLED: 'neutral' } as const;
const when = (v: string) => new Date(v).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

export default function StaffTeam() {
  const [team, setTeam] = useState<{ staff: any[]; invitations: any[] }>({ staff: [], invitations: [] });
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<number | null>(null);

  const load = useCallback(() => api.staffTeam().then(setTeam).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const run = async (key: string, fn: () => Promise<void>, success?: string) => {
    setBusy(key); setError(null); setOk(null);
    try { await fn(); if (success) setOk(success); await load(); } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  };

  const pending = team.invitations.filter((i) => i.status === 'PENDING');
  const history = team.invitations.filter((i) => i.status !== 'PENDING');

  return (
    <>
      <DashHeader
        title="Staff team"
        subtitle="People who can sell counter tickets and scan QR codes for your events."
        action={<Button title="Refresh" size="sm" variant="ghost" icon="refresh-cw" onPress={load} />}
      />
      <ErrorText>{error}</ErrorText>
      <SuccessText>{ok}</SuccessText>

      <Panel title="Invite someone">
        <Text style={styles.muted}>They need an Eventora account already. They'll see your invitation under Account → Roles & invitations and can accept or decline.</Text>
        <Input label="Their email" icon="mail" placeholder="name@example.com" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
        <Input label="Message (optional)" placeholder="Hi! Can you help scan tickets at our next event?" value={message} onChangeText={setMessage} />
        <View style={{ alignSelf: 'flex-start' }}>
          <Button title="Send invitation" icon="send" disabled={!email.includes('@')} loading={busy === 'invite'} onPress={() => run('invite', async () => { await api.inviteStaff(email.trim(), message.trim()); setEmail(''); setMessage(''); }, 'Invitation sent.')} />
        </View>
      </Panel>

      <Panel title={`Your team (${team.staff.length})`} pad={false}>
        {team.staff.length === 0 && <Text style={[styles.muted, { padding: 20 }]}>No staff yet. Invite someone above.</Text>}
        {team.staff.map((s, i) => (
          <View key={s.user_id} style={[styles.row, i > 0 && styles.border]}>
            <Avatar name={s.name} size={38} />
            <View style={{ flex: 1, minWidth: 160 }}>
              <Text style={styles.name}>{s.name}</Text>
              <Text style={styles.muted}>{s.email} · since {when(s.created_at)}</Text>
              <Text style={styles.sales}>
                Box office: Cash {formatMoney(s.cash_total ?? 0)} · Card {formatMoney(s.card_total ?? 0)} · {s.tickets_sold ?? 0} {s.tickets_sold === 1 ? 'ticket' : 'tickets'}
              </Text>
            </View>
            {confirm === s.user_id ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button title="Remove" size="sm" variant="danger" loading={busy === `r${s.user_id}`} onPress={() => run(`r${s.user_id}`, async () => { await api.removeStaff(s.user_id); setConfirm(null); }, `${s.name} was removed from your team.`)} />
                <Button title="Keep" size="sm" variant="ghost" onPress={() => setConfirm(null)} />
              </View>
            ) : (
              <Button title="Remove" size="sm" variant="ghost" onPress={() => setConfirm(s.user_id)} />
            )}
          </View>
        ))}
      </Panel>

      {pending.length > 0 && (
        <Panel title={`Waiting for an answer (${pending.length})`} pad={false}>
          {pending.map((i, k) => (
            <View key={i.invitation_id} style={[styles.row, k > 0 && styles.border]}>
              <View style={{ flex: 1, minWidth: 160 }}>
                <Text style={styles.name}>{i.name}</Text>
                <Text style={styles.muted}>{i.email} · sent {when(i.created_at)}</Text>
              </View>
              <Badge label="Pending" tone="warning" />
              <Button title="Cancel" size="sm" variant="ghost" loading={busy === `c${i.invitation_id}`} onPress={() => run(`c${i.invitation_id}`, async () => { await api.cancelStaffInvite(i.invitation_id); })} />
            </View>
          ))}
        </Panel>
      )}

      {history.length > 0 && (
        <Panel title="Past invitations" pad={false}>
          {history.map((i, k) => (
            <View key={i.invitation_id} style={[styles.row, k > 0 && styles.border]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{i.name}</Text>
                <Text style={styles.muted}>{i.email}</Text>
              </View>
              <Badge label={i.status.charAt(0) + i.status.slice(1).toLowerCase()} tone={tone[i.status as keyof typeof tone]} />
            </View>
          ))}
        </Panel>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  name: { fontWeight: '800', color: colors.text, fontSize: 14 },
  sales: { fontSize: 12, fontWeight: '700', color: colors.textSoft, marginTop: 3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, flexWrap: 'wrap' },
  border: { borderTopWidth: 1, borderTopColor: colors.border },
});
void radius;
