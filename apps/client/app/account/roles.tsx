import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../../lib/auth';
import { api } from '../../lib/api';
import { getMode } from '../../lib/mode';
import { colors, radius } from '../../lib/theme';
import { DashHeader, Panel } from '../../components/Dashboard';
import { Icon } from '../../components/Icon';
import { MobileScreen } from '../../components/mobile/MobileScreen';
import { Badge, Button, EmptyState, ErrorText, Input, SuccessText } from '../../components/ui';

const ROLE_INFO: Record<string, { label: string; text: string }> = {
  CUSTOMER: { label: 'Customer', text: 'You can browse events, book seats and keep your tickets. You can apply to become an organizer, and accept invitations to work as staff.' },
  ORGANIZER: { label: 'Organizer', text: 'You can create venues and events, track sales, and invite people to scan tickets for your events.' },
  STAFF: { label: 'Staff', text: 'You can scan tickets at the entrance for the organizers who invited you.' },
  ADMIN: { label: 'Admin', text: 'You manage users, role requests, bookings and reports.' },
};
const tone = { PENDING: 'warning', APPROVED: 'success', REJECTED: 'danger', CANCELLED: 'neutral' } as const;
const when = (v: string) => new Date(v).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

function WebRoles() {
  const router = useRouter();
  const { user, adopt, syncMe } = useAuth();
  const [requests, setRequests] = useState<any[]>([]);
  const [invites, setInvites] = useState<any[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [r, i] = await Promise.all([api.myRoleRequests().catch(() => []), api.myInvitations().catch(() => []), syncMe()]);
    setRequests(r); setInvites(i);
  }, [syncMe]);
  useEffect(() => { load(); }, [load]);

  if (!user) return null;
  const pending = requests.find((r) => r.status === 'PENDING');
  const info = ROLE_INFO[user.role];

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key); setError(null); setOk(null);
    try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  };

  return (
    <>
      <DashHeader title="Roles & invitations" subtitle="Apply for a bigger role, or answer an invitation." />
      <ErrorText>{error}</ErrorText>
      <SuccessText>{ok}</SuccessText>

      <Panel title="Your role">
        <View style={styles.roleRow}>
          <Badge label={info.label} tone="primary" />
          <Text style={styles.muted}>{info.text}</Text>
        </View>
      </Panel>

      {/* staff invitations */}
      <Panel title={`Staff invitations${invites.length ? ` (${invites.length})` : ''}`}>
        {invites.length === 0 ? (
          <Text style={styles.muted}>No invitations right now. An organizer can invite you by email to scan tickets at their events.</Text>
        ) : invites.map((i) => (
          <View key={i.invitation_id} style={styles.card}>
            <View style={styles.iconBox}><Icon name="user-plus" size={20} color={colors.primary} /></View>
            <View style={{ flex: 1, gap: 3, minWidth: 180 }}>
              <Text style={styles.title}>{i.organizer_name} invited you to join their staff</Text>
              <Text style={styles.muted}>{i.organizer_email} · {when(i.created_at)}</Text>
              {i.message ? <Text style={styles.quote}>"{i.message}"</Text> : null}
              <Text style={styles.small}>Staff can scan tickets for this organizer's events.</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Button title="Accept" size="sm" loading={busy === `a${i.invitation_id}`} onPress={() => run(`a${i.invitation_id}`, async () => {
                const r = await api.acceptInvitation(i.invitation_id);
                await adopt(r.user, r.token);
                setOk(`You're now on ${i.organizer_name}'s staff.`);
                await load();
              })} />
              <Button title="Decline" size="sm" variant="ghost" loading={busy === `d${i.invitation_id}`} onPress={() => run(`d${i.invitation_id}`, async () => { await api.declineInvitation(i.invitation_id); await load(); })} />
            </View>
          </View>
        ))}
        {user.role === 'STAFF' && (
          <View style={{ alignSelf: 'flex-start' }}><Button title="Open ticket scanner" variant="secondary" icon="camera" onPress={() => router.push('/staff')} /></View>
        )}
      </Panel>

      {/* apply to be an organizer */}
      {user.role === 'CUSTOMER' && (
        <Panel title="Become an organizer">
          {pending ? (
            <View style={styles.pending}>
              <Icon name="clock" size={20} color={colors.warning} />
              <View style={{ flex: 1 }}>
                <Text style={styles.pendingTitle}>Waiting for an admin</Text>
                <Text style={styles.pendingText}>You sent this request on {when(pending.created_at)}. We'll email you when it's decided.</Text>
                {pending.message ? <Text style={styles.quote}>"{pending.message}"</Text> : null}
              </View>
              <Button title="Cancel request" size="sm" variant="ghost" loading={busy === 'c'} onPress={() => run('c', async () => { await api.cancelRoleRequest(pending.request_id); await load(); })} />
            </View>
          ) : (
            <>
              <Text style={styles.muted}>Organizers create venues and events, set prices and see sales. An admin reviews every request.</Text>
              <Input label="Tell the admin about your events (optional)" placeholder="For example: I run the university music club…" value={message} onChangeText={setMessage} multiline style={{ minHeight: 84, textAlignVertical: 'top' }} />
              <View style={{ alignSelf: 'flex-start' }}>
                <Button title="Send request" icon="send" loading={busy === 'apply'} onPress={() => run('apply', async () => { await api.applyOrganizer(message); setMessage(''); setOk('Request sent. An admin will review it.'); await load(); })} />
              </View>
            </>
          )}
        </Panel>
      )}

      {requests.length > 0 && (
        <Panel title="Your requests" pad={false}>
          {requests.map((r, i) => (
            <View key={r.request_id} style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.title}>Organizer request · {when(r.created_at)}</Text>
                {r.decision_note ? <Text style={styles.muted}>Admin note: {r.decision_note}</Text> : null}
              </View>
              <Badge label={r.status.charAt(0) + r.status.slice(1).toLowerCase()} tone={tone[r.status as keyof typeof tone]} />
            </View>
          ))}
        </Panel>
      )}

      {user.role === 'ORGANIZER' && (
        <EmptyState icon="users" title="Invite your own staff" text="Open Staff team in the Organizer area to invite people to scan tickets." action={<Button title="Go to Staff team" variant="secondary" onPress={() => router.push('/organizer/staff')} />} />
      )}
    </>
  );
}

export default function RolesRoute() {
  return getMode() === 'mobile' ? <MobileScreen title="Roles & invitations"><WebRoles /></MobileScreen> : <WebRoles />;
}

const styles = StyleSheet.create({
  muted: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  small: { color: colors.muted, fontSize: 12 },
  title: { fontWeight: '800', color: colors.text, fontSize: 15 },
  quote: { color: colors.textSoft, fontStyle: 'italic', fontSize: 14 },
  roleRow: { gap: 10 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, flexWrap: 'wrap', borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 14, backgroundColor: colors.surfaceAlt },
  iconBox: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  pending: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap', backgroundColor: colors.warningSoft, borderRadius: radius.md, padding: 14 },
  pendingTitle: { fontWeight: '800', color: colors.warning },
  pendingText: { color: colors.warning, fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
});
void Pressable;
