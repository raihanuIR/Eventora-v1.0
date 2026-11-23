import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '../../lib/api';
import { colors, radius } from '../../lib/theme';
import { DashHeader, Panel } from '../../components/Dashboard';
import { Avatar, Badge, Button, EmptyState, ErrorText, Input, Segmented } from '../../components/ui';

const tone = { PENDING: 'warning', APPROVED: 'success', REJECTED: 'danger', CANCELLED: 'neutral' } as const;
const when = (v: string) => new Date(v).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export default function RoleRequests() {
  const [filter, setFilter] = useState<'PENDING' | 'ALL'>('PENDING');
  const [rows, setRows] = useState<any[] | null>(null);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => api.roleRequests(filter === 'PENDING' ? 'PENDING' : undefined).then(setRows).catch((e) => { setError(e.message); setRows([]); }), [filter]);
  useEffect(() => { load(); }, [load]);

  const decide = async (id: number, approve: boolean) => {
    setBusy(`${approve ? 'a' : 'r'}${id}`); setError(null);
    try {
      await (approve ? api.approveRoleRequest(id, notes[id] ?? '') : api.rejectRoleRequest(id, notes[id] ?? ''));
      await load();
    } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  };

  return (
    <>
      <DashHeader title="Role requests" subtitle={rows ? `${rows.filter((r: any) => r.status === 'PENDING').length} waiting` : undefined} />
      <Segmented value={filter} onChange={setFilter} options={[{ value: 'PENDING', label: 'Waiting' }, { value: 'ALL', label: 'All requests' }]} />
      <ErrorText>{error}</ErrorText>
      {rows && rows.length === 0 && !error && (
        <EmptyState icon="check-circle" title={filter === 'PENDING' ? 'No requests waiting' : 'No requests yet'} text={filter === 'PENDING' ? 'New organizer requests will appear here.' : undefined} />
      )}
      {rows?.map((r) => (
        <Panel key={r.request_id}>
          <View style={styles.head}>
            <Avatar name={r.name} size={42} />
            <View style={{ flex: 1, minWidth: 180 }}>
              <Text style={styles.name}>{r.name}</Text>
              <Text style={styles.muted}>{r.email} · currently {String(r.current_role).toLowerCase()} · sent {when(r.created_at)}</Text>
            </View>
            <Badge label={r.status.charAt(0) + r.status.slice(1).toLowerCase()} tone={tone[r.status as keyof typeof tone]} />
          </View>
          <View style={styles.quoteBox}><Text style={styles.quote}>{r.message ? `"${r.message}"` : 'No message.'}</Text></View>
          {r.status === 'PENDING' ? (
            <>
              <Input label="Note to the applicant (optional)" placeholder="Shown to them with your decision" value={notes[r.request_id] ?? ''} onChangeText={(v) => setNotes((n) => ({ ...n, [r.request_id]: v }))} />
              <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                <Button title="Approve as organizer" icon="check" loading={busy === `a${r.request_id}`} onPress={() => decide(r.request_id, true)} />
                <Button title="Reject" variant="ghost" icon="x" loading={busy === `r${r.request_id}`} onPress={() => decide(r.request_id, false)} />
              </View>
            </>
          ) : (
            <Text style={styles.muted}>Decided {r.decided_at ? when(r.decided_at) : ''}{r.decision_note ? ` · Note: ${r.decision_note}` : ''}</Text>
          )}
        </Panel>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  name: { fontWeight: '600', color: colors.text, fontSize: 16 },
  muted: { color: colors.muted, fontSize: 13 },
  quoteBox: { backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: 12 },
  quote: { color: colors.textSoft, fontStyle: 'italic', fontSize: 14, lineHeight: 21 },
});
