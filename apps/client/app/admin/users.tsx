import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { timeAgo } from '../../lib/format';
import { colors, radius } from '../../lib/theme';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { DashHeader, Panel } from '../../components/Dashboard';
import { Dropdown } from '../../components/RolePicker';
import { Avatar, Badge, Button, EmptyState, ErrorText, Input, Segmented, SuccessText } from '../../components/ui';

const ROLES = ['CUSTOMER', 'ORGANIZER', 'STAFF', 'ADMIN'] as const;
type Role = (typeof ROLES)[number];
type RoleFilter = 'ALL' | Role;
const label = (r: string) => r.charAt(0) + r.slice(1).toLowerCase();

type Pending =
  | { kind: 'role'; userId: number; name: string; from: Role; to: Role }
  | { kind: 'suspend'; userId: number; name: string }
  | { kind: 'restore'; userId: number; name: string };

export default function AdminUsers() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const load = useCallback(() => api.adminUsers().then(setUsers).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const counts = useMemo(
    () => ROLES.map((r) => ({ role: r, n: users.filter((u) => u.role === r).length })).filter((c) => c.n > 0),
    [users],
  );
  const shown = useMemo(
    () => users.filter((u) => (roleFilter === 'ALL' || u.role === roleFilter) && `${u.name} ${u.email}`.toLowerCase().includes(q.trim().toLowerCase())),
    [users, q, roleFilter],
  );

  const confirm = async () => {
    if (!pending) return;
    setBusy(true); setError(null); setSaved(null);
    try {
      if (pending.kind === 'role') { await api.setRole(pending.userId, pending.to); setSaved(`${pending.name} is now ${label(pending.to)}.`); }
      else if (pending.kind === 'suspend') { await api.suspendUser(pending.userId); setSaved(`${pending.name} is suspended and cannot sign in.`); }
      else { await api.unsuspendUser(pending.userId); setSaved(`${pending.name} can sign in again.`); }
      setPending(null);
      await load();
    } catch (e) { setError((e as Error).message); setPending(null); }
    finally { setBusy(false); }
  };

  const dialog = !pending ? null : pending.kind === 'role'
    ? { title: `Change ${pending.name} from ${label(pending.from)} to ${label(pending.to)}?`, message: pending.to === 'ADMIN' ? 'Admins can see and change everything on the platform.' : 'Their access changes right away.', confirm: 'Change role', danger: pending.to === 'ADMIN' }
    : pending.kind === 'suspend'
      ? { title: `Suspend ${pending.name}?`, message: 'They will be signed out and cannot sign in or book until you restore the account. Their data is kept.', confirm: 'Suspend', danger: true }
      : { title: `Restore ${pending.name}?`, message: 'They will be able to sign in again.', confirm: 'Restore', danger: false };

  return (
    <>
      <DashHeader title="Users" subtitle={`${users.length} ${users.length === 1 ? 'account' : 'accounts'}`} />
      <View style={{ gap: 10 }}>
        <Input icon="search" placeholder="Search by name or email" value={q} onChangeText={setQ} />
        {counts.length > 0 && (
          <Text style={styles.counts}>{counts.map((c) => `${c.n} ${label(c.role)}${c.n === 1 ? '' : 's'}`).join(' · ')}</Text>
        )}
        <Segmented<RoleFilter>
          value={roleFilter}
          onChange={setRoleFilter}
          options={[{ value: 'ALL', label: 'All' }, ...ROLES.map((r) => ({ value: r as RoleFilter, label: label(r) }))]}
        />
      </View>
      <ErrorText>{error}</ErrorText>
      <SuccessText>{saved}</SuccessText>
      <Panel pad={false}>
        {shown.map((u, i) => {
          const isMe = u.user_id === me?.user_id;
          const suspended = !!u.suspended_at;
          return (
            <View key={u.user_id} style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }, suspended && { opacity: 0.7 }]}>
              <Avatar name={u.name} size={40} />
              <View style={{ flex: 1, minWidth: 180 }}>
                <Text style={styles.name}>{u.name}{isMe ? '  (you)' : ''}</Text>
                <Text style={styles.muted}>{u.email}</Text>
                <Text style={styles.muted}>Last active: {timeAgo(u.last_active_at)}</Text>
              </View>
              {suspended ? <Badge label="Suspended" tone="danger" icon="slash" /> : null}
              {/* your own role is locked here, and the server refuses a change too */}
              {isMe ? (
                <Text style={styles.fixedRole}>{label(u.role)}</Text>
              ) : (
                <Dropdown<Role>
                  label={`Role of ${u.name}`}
                  value={u.role}
                  options={ROLES.map((r) => ({ value: r, label: label(r) }))}
                  onSelect={(to) => { setError(null); setSaved(null); setPending({ kind: 'role', userId: u.user_id, name: u.name, from: u.role, to }); }}
                />
              )}
              {!isMe && (
                <Button
                  title={suspended ? 'Restore' : 'Suspend'}
                  size="sm"
                  variant={suspended ? 'secondary' : 'ghost'}
                  onPress={() => { setError(null); setSaved(null); setPending({ kind: suspended ? 'restore' : 'suspend', userId: u.user_id, name: u.name }); }}
                />
              )}
            </View>
          );
        })}
        {shown.length === 0 && <EmptyState icon="users" title="No users match" text="Try a different name, email or role." />}
      </Panel>
      {dialog && (
        <ConfirmDialog visible title={dialog.title} message={dialog.message} confirmLabel={dialog.confirm} danger={dialog.danger} busy={busy} onConfirm={confirm} onCancel={() => setPending(null)} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, flexWrap: 'wrap' },
  name: { fontWeight: '600', color: colors.text },
  muted: { color: colors.muted, fontSize: 13 },
  counts: { color: colors.textSoft, fontSize: 13 },
  fixedRole: { minWidth: 130, paddingHorizontal: 12, paddingVertical: 9, borderRadius: radius.md, backgroundColor: colors.surfaceAlt, color: colors.textSoft, fontSize: 14, fontWeight: '500' },
});
