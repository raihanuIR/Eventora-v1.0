import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { colors, radius } from '../../lib/theme';
import { DashHeader, Panel } from '../../components/Dashboard';
import { Avatar, Button, Chip, ErrorText, Input, Segmented, SuccessText } from '../../components/ui';

const ROLES = ['CUSTOMER', 'ORGANIZER', 'STAFF', 'ADMIN'] as const;
type RoleFilter = 'ALL' | (typeof ROLES)[number];

export default function AdminUsers() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');
  const [pending, setPending] = useState<{ userId: number; name: string; role: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const load = useCallback(() => api.adminUsers().then(setUsers).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const shown = useMemo(
    () =>
      users.filter(
        (u) =>
          (roleFilter === 'ALL' || u.role === roleFilter) &&
          `${u.name} ${u.email}`.toLowerCase().includes(q.trim().toLowerCase()),
      ),
    [users, q, roleFilter],
  );

  const confirmChange = async () => {
    if (!pending) return;
    setBusy(true); setError(null); setSaved(null);
    try {
      await api.setRole(pending.userId, pending.role);
      setSaved(`${pending.name} is now ${pending.role.toLowerCase()}.`);
      setPending(null);
      await load();
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <>
      <DashHeader title="Users" subtitle={`${users.length} accounts. Role changes require confirmation.`} />
      <View style={{ gap: 10 }}>
        <Input icon="search" placeholder="Search by name or email" value={q} onChangeText={setQ} />
        <Segmented<RoleFilter>
          value={roleFilter}
          onChange={setRoleFilter}
          options={[
            { value: 'ALL', label: 'All' },
            { value: 'CUSTOMER', label: 'Customer' },
            { value: 'ORGANIZER', label: 'Organizer' },
            { value: 'STAFF', label: 'Staff' },
            { value: 'ADMIN', label: 'Admin' },
          ]}
        />
      </View>
      <ErrorText>{error}</ErrorText>
      <SuccessText>{saved}</SuccessText>
      <Panel pad={false}>
        {shown.map((u, i) => (
            <View key={u.user_id} style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
              <Avatar name={u.name} size={40} />
              <View style={{ flex: 1, minWidth: 160 }}>
                <Text style={styles.name}>{u.name}{u.user_id === me?.user_id ? '  (you)' : ''}</Text>
                <Text style={styles.muted}>{u.email}</Text>
              </View>
              {pending && pending.userId === u.user_id ? (
                <View style={styles.confirmBox}>
                  <Text style={styles.confirmText}>Set role to {pending.role.toLowerCase()}?</Text>
                  <Button title="Confirm" size="sm" variant={pending.role === 'ADMIN' ? 'danger' : 'primary'} loading={busy} onPress={confirmChange} />
                  <Button title="Cancel" size="sm" variant="ghost" onPress={() => setPending(null)} />
                </View>
              ) : (
                <View style={styles.roles}>
                  {ROLES.map((r) => (
                    <Chip
                      key={r}
                      label={r.charAt(0) + r.slice(1).toLowerCase()}
                      active={u.role === r}
                      onPress={() => {
                        if (u.user_id !== me?.user_id && u.role !== r) {
                          setError(null);
                          setSaved(null);
                          setPending({ userId: u.user_id, name: u.name, role: r });
                        }
                      }}
                    />
                  ))}
                </View>
              )}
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
  confirmBox: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', backgroundColor: colors.surfaceAlt, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.md },
  confirmText: { fontSize: 12, fontWeight: '700', color: colors.text },
});
