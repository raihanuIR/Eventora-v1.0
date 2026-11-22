import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import QRCode from 'react-native-qrcode-svg';
import type { Ticket } from '@eventora/shared';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { formatDate, formatTime, isPast, seatLabel } from '../../lib/format';
import { printBadges, printTicket } from '../../lib/print';
import { colors, desk, radius } from '../../lib/theme';
import { Guard } from '../../components/Guard';
import { Icon } from '../../components/Icon';
import { Badge, Button, EmptyState, Segmented } from '../../components/ui';
import { TicketNameEditor } from '../../components/TicketNameEditor';
import { FeedbackBox } from '../../components/FeedbackBox';

function Workspace() {
  const router = useRouter();
  const { user } = useAuth();
  const isCounterRole = user?.role === 'STAFF' || user?.role === 'ORGANIZER' || user?.role === 'ADMIN';
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [selected, setSelected] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [names, setNames] = useState<Record<number, string | null>>({});

  const load = useCallback(() => {
    api.myTickets().then(setTickets).catch(() => setTickets([]));
  }, []);
  useEffect(() => { load(); }, [load]);

  const list = useMemo(() => (tickets ?? []).filter((t) => {
    const past = (t.event_date ? isPast(t.event_date) : false) || t.status !== 'VALID';
    return tab === 'past' ? past : !past;
  }), [tickets, tab]);

  useEffect(() => { setSelected(list[0]?.ticket_id ?? null); }, [tab, tickets]);
  const current = list.find((t) => t.ticket_id === selected) ?? null;

  const handlePrint = useCallback((format: 'a4' | 'counter' = isCounterRole ? 'counter' : 'a4') => {
    if (!current) return;
    printTicket(current, format);
  }, [current, isCounterRole]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPrint = (e: Event) => {
      if (!current) return;
      e.preventDefault();
      handlePrint();
    };
    window.addEventListener('eventora:print', onPrint);
    return () => window.removeEventListener('eventora:print', onPrint);
  }, [current, handlePrint]);

  const copyCode = async () => {
    if (!current || typeof navigator === 'undefined' || !navigator.clipboard) return;
    await navigator.clipboard.writeText(current.qr_code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      <View style={styles.list}>
        <View style={styles.head}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={styles.title}>My tickets</Text>
            <Pressable onPress={load} hitSlop={8}><Icon name="refresh-cw" size={14} color={colors.muted} /></Pressable>
          </View>
          <Segmented value={tab} onChange={setTab} options={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'past', label: 'Past & used' }]} />
        </View>
        <ScrollView style={{ flex: 1 }}>
          {list.map((t) => (
            <Pressable key={t.ticket_id} onPress={() => setSelected(t.ticket_id)} style={({ hovered }: any) => [styles.row, hovered && { backgroundColor: desk.workspace }, t.ticket_id === selected && styles.rowActive]}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>{t.event_title}</Text>
                <Text style={styles.rowMeta}>{seatLabel({ section: t.section ?? '', row_label: t.row_label ?? '', seat_number: t.seat_number ?? 0 })}</Text>
              </View>
              <Badge label={t.status === 'VALID' ? 'Valid' : t.status === 'USED' ? 'Used' : 'Cancelled'} tone={t.status === 'VALID' ? 'success' : 'neutral'} />
            </Pressable>
          ))}
          {tickets && list.length === 0 && <Text style={styles.empty}>{tab === 'upcoming' ? 'No upcoming tickets.' : 'Nothing here yet.'}</Text>}
        </ScrollView>
      </View>

      <View style={{ flex: 1, backgroundColor: desk.workspace }}>
        {current ? (
          <ScrollView contentContainerStyle={styles.detailWrap}>
            <View style={styles.detail}>
              <View style={{ flex: 1, gap: 8 }}>
                <Badge label={current.category ?? 'Event'} tone="primary" />
                <Text style={styles.dTitle}>{current.event_title}</Text>
                <View style={styles.line}><Icon name="calendar" size={14} color={colors.muted} /><Text style={styles.dMeta}>{current.event_date ? `${formatDate(current.event_date)} · ${formatTime(current.start_time)}` : ''}</Text></View>
                <View style={styles.line}><Icon name="map-pin" size={14} color={colors.muted} /><Text style={styles.dMeta}>{current.venue_name}</Text></View>
                <View style={styles.seatBox}>
                  <Text style={styles.seatLabel}>SEAT</Text>
                  <Text style={styles.seat}>{seatLabel({ section: current.section ?? '', row_label: current.row_label ?? '', seat_number: current.seat_number ?? 0 })}</Text>
                  <Text style={styles.dMeta}>{current.seat_type} · Ticket #{current.ticket_id}</Text>
                </View>
                <TicketNameEditor key={current.ticket_id} ticket={current} name={current.ticket_id in names ? names[current.ticket_id] : current.attendee_name} onSaved={(n) => setNames((p) => ({ ...p, [current.ticket_id]: n }))} />
                <FeedbackBox key={`fb-${current.ticket_id}`} ticket={current} name={current.ticket_id in names ? names[current.ticket_id] : current.attendee_name} />
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
                  <Button
                    title={isCounterRole ? 'Print counter pass (80mm)' : 'Print A4 ticket (Ctrl+P)'}
                    icon="printer"
                    size="sm"
                    onPress={() => handlePrint(isCounterRole ? 'counter' : 'a4')}
                  />
                  {isCounterRole && (
                    <Button title="Print A4" icon="file-text" size="sm" variant="secondary" onPress={() => handlePrint('a4')} />
                  )}
                  {current.status === 'VALID' && (
                    <Button title="Print badge" icon="award" size="sm" variant="secondary"
                      onPress={() => printBadges([{ ...current, attendee_name: current.ticket_id in names ? names[current.ticket_id] : current.attendee_name }])} />
                  )}
                  <Button title={copied ? 'Copied!' : 'Copy code'} icon={copied ? 'check' : 'copy'} size="sm" variant="ghost" onPress={copyCode} />
                </View>
              </View>
              <View style={styles.qrCol}>
                <View nativeID="desk-ticket-qr" style={[styles.qr, current.status !== 'VALID' && { opacity: 0.35 }]}><QRCode value={current.qr_code} size={210} backgroundColor="#fff" /></View>
                <Text style={styles.qrHint}>{current.status === 'VALID' ? 'Show this code at the entrance' : `This ticket is ${current.status.toLowerCase()}`}</Text>
              </View>
            </View>
          </ScrollView>
        ) : (
          <EmptyState icon="tag" title="No ticket selected" text="Book an event and your tickets will appear here." action={<Button title="Browse events" onPress={() => router.navigate('/events')} />} />
        )}
      </View>
    </View>
  );
}

export default function DesktopTickets() {
  return <Guard><Workspace /></Guard>;
}

const styles = StyleSheet.create({
  list: { width: 340, backgroundColor: desk.pane, borderRightWidth: 1, borderRightColor: desk.line },
  head: { padding: 16, gap: 12, borderBottomWidth: 1, borderBottomColor: desk.line },
  title: { fontSize: 15, fontWeight: '800', color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: desk.line, borderLeftWidth: 3, borderLeftColor: 'transparent' },
  rowActive: { backgroundColor: colors.primarySoft, borderLeftColor: colors.primary },
  rowTitle: { fontSize: 13, fontWeight: '700', color: colors.text },
  rowMeta: { fontSize: 11, color: colors.muted, marginTop: 2 },
  empty: { padding: 24, textAlign: 'center', color: colors.muted },
  detailWrap: { padding: 28 },
  detail: { flexDirection: 'row', gap: 32, backgroundColor: desk.pane, borderRadius: radius.lg, borderWidth: 1, borderColor: desk.line, padding: 28, maxWidth: 860 },
  dTitle: { fontSize: 26, fontWeight: '800', color: colors.text, letterSpacing: -0.6 },
  dMeta: { fontSize: 13, color: colors.muted },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  seatBox: { marginTop: 14, backgroundColor: desk.workspace, borderRadius: radius.md, padding: 16, gap: 3, alignSelf: 'flex-start', minWidth: 220 },
  seatLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: colors.muted },
  seat: { fontSize: 20, fontWeight: '800', color: colors.text },
  qrCol: { alignItems: 'center', gap: 10 },
  qr: { padding: 14, backgroundColor: '#fff', borderRadius: radius.lg, borderWidth: 1, borderColor: desk.line },
  qrHint: { fontSize: 12, color: colors.muted },
});
