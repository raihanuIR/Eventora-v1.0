import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { api } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { copyOrShare, eventUrl } from '../../../lib/share';
import { formatDate, formatMoney, formatTime, seatLabel } from '../../../lib/format';
import { CATEGORIES, colors, radius, tierColorFor } from '../../../lib/theme';
import { DashHeader, Panel, StatCard, StatRow } from '../../../components/Dashboard';
import { NoSalesPanel, ShareKit } from '../../../components/SharePanel';
import { SponsorsPanel } from '../../../components/SponsorsPanel';
import { statusLabel, statusTone } from '../../../lib/eventStatus';
import { Badge, Button, Chip, EmptyState, ErrorText, Input, SuccessText } from '../../../components/ui';

export default function ManageEvent() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [e, setE] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [category, setCategory] = useState('Other');
  const [imageUrl, setImageUrl] = useState('');
  const [attendeeQ, setAttendeeQ] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [linkNote, setLinkNote] = useState<string | null>(null);
  const copyLink = async () => {
    const r = await copyOrShare(eventUrl(Number(id)), e?.title);
    setLinkNote(r === 'copied' ? 'Link copied' : r === 'shared' ? null : 'Could not copy');
    setTimeout(() => setLinkNote(null), 2500);
  };

  const load = useCallback(() => {
    api.manageEvent(Number(id)).then((d) => {
      setE(d);
      setTitle(d.title);
      setDescription(d.description ?? '');
      setDate(String(d.event_date).slice(0, 10));
      setTime(String(d.start_time).slice(0, 5));
      setCategory(d.category ?? 'Other');
      setImageUrl(d.image_url ?? '');
    }).catch((err) => setError(err.message));
  }, [id]);
  useEffect(load, [load]);

  const run = async (fn: () => Promise<unknown>, msg?: string) => {
    setError(null); setSaved(null);
    try { await fn(); if (msg) setSaved(msg); load(); } catch (err) { setError((err as Error).message); }
  };

  const attendees = useMemo(() => {
    const list: any[] = e?.attendees ?? [];
    const needle = attendeeQ.trim().toLowerCase();
    if (!needle) return list;
    return list.filter((a) =>
      `${a.customer_name} ${a.customer_email} ${a.customer_phone ?? ''} ${a.section} ${a.row_label}${a.seat_number} #${a.ticket_id} #${a.booking_id}`
        .toLowerCase()
        .includes(needle),
    );
  }, [e, attendeeQ]);

  const exportCsv = () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || !e) return;
    const header = ['Ticket ID', 'Order ID', 'Customer', 'Email', 'Phone', 'Section', 'Row', 'Seat', 'Tier', 'Price', 'Payment', 'Status'];
    const escCsv = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = (e.attendees ?? []).map((a: any) =>
      [a.ticket_id, a.booking_id, a.customer_name, a.customer_email, a.customer_phone ?? '', a.section, a.row_label, a.seat_number, a.seat_type, a.price, a.payment_method ?? '', a.status]
        .map(escCsv)
        .join(','),
    );
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `eventora-attendees-${e.event_id}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (error && !e) return <EmptyState icon="calendar" title="Event not found" text={error} action={<Button title="Back to events" onPress={() => router.replace(user?.role === 'ADMIN' ? '/admin/events' : '/organizer/events')} />} />;
  if (!e) return <Text style={{ color: colors.muted }}>Loading…</Text>;

  const sold = e.tiers.reduce((s: number, t: any) => s + t.sold, 0);
  const total = e.tiers.reduce((s: number, t: any) => s + t.total, 0);
  const held = e.tiers.reduce((s: number, t: any) => s + t.held, 0);
  const revenue = e.tiers.reduce((s: number, t: any) => s + Number(t.revenue), 0);
  const checkedIn = Number(e.checked_in ?? 0);
  const cancelled = e.status === 'CANCELLED';

  return (
    <>
      <DashHeader
        title={e.title}
        subtitle={`${formatDate(String(e.event_date))} · ${formatTime(e.start_time)} · ${e.venue?.name}`}
        action={<View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <Badge label={statusLabel(e.status)} tone={statusTone(e.status)} />
          {e.live ? <Badge label="Live now" tone="danger" icon="radio" /> : null}
          <Button title="Refresh" size="sm" variant="quiet" icon="refresh-cw" onPress={load} />
          {e.status === 'PUBLISHED' && !e.live && <Button title="Live Q&A and polls" size="sm" variant="secondary" icon="message-circle" onPress={() => router.push(`/events/${e.event_id}/live`)} />}
          <Button title="View public page" size="sm" variant="ghost" icon="external-link" onPress={() => router.push(`/events/${e.event_id}`)} />
        </View>}
      />
      <ErrorText>{error}</ErrorText>
      <SuccessText>{saved}</SuccessText>

      {e.live && !cancelled ? (
        <View style={styles.liveCard}>
          <View style={{ flex: 1, minWidth: 200 }}>
            <Text style={styles.liveTitle}>It is event day</Text>
            <Text style={styles.empty}>Scan tickets at the gate and run live polls and questions.</Text>
          </View>
          <Button title="Scan tickets" icon="maximize" size="lg" variant="secondary" onPress={() => router.push('/staff')} />
          <Button title="Live Q&A and polls" icon="message-circle" size="lg" variant="secondary" onPress={() => router.push(`/events/${e.event_id}/live`)} />
        </View>
      ) : null}

      {sold === 0 ? (
        !cancelled && <NoSalesPanel event={{ event_id: e.event_id, title: e.title, status: e.status }} />
      ) : (
        <StatRow>
          <StatCard label="Revenue" value={formatMoney(revenue)} />
          <StatCard label="Sold" value={`${sold} / ${total}`} hint={`${total ? Math.round((sold / total) * 100) : 0}% of seats`} />
          <StatCard label="Checked in" value={`${checkedIn} / ${sold}`} hint={`${sold ? Math.round((checkedIn / sold) * 100) : 0}% arrived`} />
          <StatCard label="Held right now" value={String(held)} hint="In checkout" />
          {e.rating_count ? <StatCard label="Rating" value={`${Number(e.rating_avg).toFixed(1)} / 5`} hint={`${e.rating_count} review${e.rating_count === 1 ? '' : 's'}`} /> : null}
        </StatRow>
      )}

      {!cancelled && <ShareKit event={{ event_id: e.event_id, title: e.title, status: e.status, event_date: String(e.event_date), start_time: e.start_time, venue: e.venue }} />}

      <Panel title="Sales by ticket type" pad={false}>
        {e.tiers.map((t: any) => (
          <View key={t.seat_type} style={styles.trow}>
            <View style={[styles.dot, { backgroundColor: tierColorFor(t.seat_type) }]} />
            <Text style={[styles.name, { flex: 1 }]}>{t.seat_type}</Text>
            <Text style={styles.cell}>{formatMoney(t.price)}</Text>
            <Text style={styles.cell}>{t.sold}/{t.total}</Text>
            <Text style={[styles.cell, { fontWeight: '700', color: colors.text }]}>{formatMoney(t.revenue)}</Text>
          </View>
        ))}
      </Panel>

      <Panel
        title={`Attendees (${(e.attendees ?? []).length})`}
        action={Platform.OS === 'web' && (e.attendees ?? []).length > 0 ? <Button title="Export CSV" size="sm" variant="secondary" icon="download" onPress={exportCsv} /> : undefined}
        pad={false}
      >
        {(e.attendees ?? []).length > 0 && (
          <View style={{ padding: 14, borderTopWidth: 1, borderTopColor: colors.border }}>
            <Input icon="search" placeholder="Search attendee by name, email, phone, seat, or #id" value={attendeeQ} onChangeText={setAttendeeQ} />
          </View>
        )}
        {attendees.length === 0 ? (
          (e.attendees ?? []).length === 0 ? (
            <EmptyState
              icon="users"
              title="No attendees yet. Share your event to get the first booking."
              action={<Button title={linkNote ?? 'Copy event link'} icon="link" variant="secondary" onPress={copyLink} />}
            />
          ) : (
            <Text style={styles.empty}>No attendees match your search.</Text>
          )
        ) : (
          attendees.slice(0, 50).map((a: any) => (
            <View key={a.ticket_id} style={styles.trow}>
              <View style={{ flex: 1, minWidth: 180 }}>
                <Text style={styles.name}>{a.customer_name}</Text>
                <Text style={styles.cell}>{[a.customer_phone, a.customer_email].filter(Boolean).join(' · ')}</Text>
              </View>
              <View style={{ minWidth: 130 }}>
                <Text style={styles.name}>{seatLabel(a)}</Text>
                <Text style={styles.cell}>{a.seat_type} · {a.payment_method ? String(a.payment_method).replace('BOX_OFFICE_', 'Box ') : 'Online'}</Text>
              </View>
              <Badge
                label={a.status === 'USED' ? 'Checked in' : a.status === 'VALID' ? 'Valid' : 'Cancelled'}
                tone={a.status === 'USED' ? 'success' : a.status === 'VALID' ? 'primary' : 'danger'}
              />
            </View>
          ))
        )}
      </Panel>

      {!cancelled && (
        <Panel title="Edit details">
          <Input label="Title" value={title} onChangeText={setTitle} />
          <Input label="Description" value={description} onChangeText={setDescription} multiline style={{ minHeight: 90, textAlignVertical: 'top' }} />
          <View style={{ gap: 6 }}>
            <Text style={styles.cell}>Category</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {CATEGORIES.map((c) => <Chip key={c} label={c} active={category === c} onPress={() => setCategory(c)} />)}
            </View>
          </View>
          <Input label="Cover image URL (optional)" value={imageUrl} onChangeText={setImageUrl} placeholder="https://…" autoCapitalize="none" />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Input label="Date" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" /></View>
            <View style={{ flex: 1 }}><Input label="Start time" value={time} onChangeText={setTime} placeholder="HH:MM" /></View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            <Button
              title="Save changes"
              onPress={() => run(() => api.updateEvent(e.event_id, { title, description, category, image_url: imageUrl.trim() || null, event_date: date, start_time: time }), 'Saved.')}
            />
            {e.status === 'DRAFT' && <Button title="Publish" variant="dark" onPress={() => run(() => api.updateEvent(e.event_id, { status: 'PUBLISHED' }), 'Event is live.')} />}
            {e.status === 'PUBLISHED' && sold === 0 && <Button title="Unpublish" variant="ghost" onPress={() => run(() => api.updateEvent(e.event_id, { status: 'DRAFT' }), 'Event is now a draft.')} />}
          </View>
        </Panel>
      )}

      {e.feedback?.length ? (
        <Panel title="Attendee feedback" pad={false}>
          {e.feedback.map((f: any, i: number) => (
            <View key={i} style={[styles.trow, { alignItems: 'flex-start' }]}>
              <Text style={[styles.name, { color: colors.warning, minWidth: 64 }]}>{'★'.repeat(f.rating)}{'☆'.repeat(5 - f.rating)}</Text>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.name}>{f.name}</Text>
                {f.comment ? <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>{f.comment}</Text> : null}
              </View>
            </View>
          ))}
        </Panel>
      ) : null}

      {!cancelled && <SponsorsPanel eventId={e.event_id} />}

      {!cancelled && (
        <Panel title="Danger zone">
          <Text style={styles.empty}>Cancelling frees all held seats and voids existing tickets. Refunds are handled outside the app.</Text>
          {!confirmCancel ? (
            <View style={{ alignSelf: 'flex-start' }}><Button title="Cancel this event" variant="danger" onPress={() => setConfirmCancel(true)} /></View>
          ) : (
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <Text style={[styles.name, { color: colors.danger }]}>Are you sure?</Text>
              <Button title="Yes, cancel event" variant="danger" onPress={() => run(() => api.cancelEvent(e.event_id), 'Event cancelled.')} />
              <Button title="Keep it" variant="ghost" onPress={() => setConfirmCancel(false)} />
            </View>
          )}
        </Panel>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  liveCard: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: 16, borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.danger, backgroundColor: colors.dangerSoft },
  liveTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  trow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 14, borderTopWidth: 1, borderTopColor: colors.border },
  dot: { width: 12, height: 12, borderRadius: 4 },
  name: { fontWeight: '700', color: colors.text, fontSize: 14 },
  cell: { color: colors.muted, fontSize: 13, minWidth: 70, textAlign: 'right' },
  empty: { color: colors.muted, padding: 20, lineHeight: 21 },
});
