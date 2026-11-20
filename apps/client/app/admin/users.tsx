import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { colors, radius } from '../../lib/theme';
import { DashHeader, Panel } from '../../components/Dashboard';
import { Avatar, Chip, ErrorText, Input } from '../../components/ui';

const ROLES = ['CUSTOMER', 'ORGANIZER', 'STAFF', 'ADMIN'];

export default function AdminUsers() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => api.adminUsers().then(setUsers).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => users.filter((u) => `${u.name} ${u.email}`.toLowerCase().includes(q.toLowerCase())), [users, q]);
  const change = async (id: number, role: string) => {
    setError(null);
    try { await api.setRole(id, role); await load(); } catch (e) { setError((e as Error).message); }
  };

  return (
    <>
      <DashHeader title="Users" subtitle={`${users.length} accounts. Change a role to give someone organizer, staff or admin access.`} />
      <Input icon="search" placeholder="Search by name or email" value={q} onChangeText={setQ} />
      <ErrorText>{error}</ErrorText>
      <Panel pad={false}>
        {shown.map((u, i) => (
          <View key={u.user_id} style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
            <Avatar name={u.name} size={40} />
            <View style={{ flex: 1, minWidth: 160 }}>
              <Text style={styles.name}>{u.name}{u.user_id === me?.user_id ? '  (you)' : ''}</Text>
              <Text style={styles.muted}>{u.email}</Text>
            </View>
            <View style={styles.roles}>
              {ROLES.map((r) => <Chip key={r} label={r.charAt(0) + r.slice(1).toLowerCase()} active={u.role === r} onPress={() => u.user_id !== me?.user_id && u.role !== r && change(u.user_id, r)} />)}
            </View>
          </View>
        ))}
        {shown.length === 0 && <Text style={[styles.muted, { padding: 20 }]}>No users match.</Text>}
      </Panel>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, flexWrap: 'wrap' },
  name: { fontWeight: '800', color: colors.text },
  muted: { color: colors.muted, fontSize: 13 },
  roles: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', maxWidth: '100%' },
});
void radius;
