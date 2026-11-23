import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import type { Ticket } from '@eventora/shared';
import { formatTime } from '../lib/format';
import { printBadges, printTicket } from '../lib/print';
import { colors, font, radius } from '../lib/theme';
import { useBreakpoint } from '../hooks/useBreakpoint';
import { Cover } from './Cover';
import { DateBlock } from './DateBlock';
import { Icon } from './Icon';
import { Perforation } from './Perforation';
import { QrModal } from './QrModal';
import { Badge, Button } from './ui';
import { useToast } from './ToastHost';
import { TicketNameEditor } from './TicketNameEditor';
import { FeedbackBox } from './FeedbackBox';

const Cell = ({ label, value }: { label: string; value: string | number }) => (
  <View style={{ minWidth: 56 }}>
    <Text style={styles.cellLabel}>{label}</Text>
    <Text style={styles.cellValue}>{value}</Text>
  </View>
);

/** A ticket-shaped card: details on the left, an ink stub with the QR on the right (stacked on a phone), a perforation between. */
export function TicketCard({ ticket, siblings }: { ticket: Ticket; siblings?: Ticket[] }) {
  const { isPhone } = useBreakpoint();
  const [copied, setCopied] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const toast = useToast();
  const [name, setName] = useState<string | null>(ticket.attendee_name ?? null);
  const used = ticket.status === 'USED';
  const cancelled = ticket.status !== 'VALID' && !used;
  const past = ticket.event_date ? new Date(`${String(ticket.event_date).slice(0, 10)}T23:59:59+06:00`) < new Date() : false;
  const dim = used || cancelled || past;
  const usedAt = ticket.used_at ? new Date(ticket.used_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null;
  const qrId = `web-ticket-qr-${ticket.ticket_id}`;

  const copyCode = async () => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    await navigator.clipboard.writeText(ticket.qr_code).catch(() => {});
    setCopied(true);
    toast.show('Ticket code copied', 'success');
    setTimeout(() => setCopied(false), 1800);
  };

  const body = (
    <View style={[styles.body, !isPhone && styles.bodyWide]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        {ticket.category ? <Badge label={ticket.category} tone="neutral" /> : <View />}
        <Badge
          label={ticket.status === 'VALID' ? 'Valid' : used ? 'Used' : 'Cancelled'}
          tone={ticket.status === 'VALID' ? 'success' : 'neutral'}
          icon={ticket.status === 'VALID' ? 'check' : used ? 'check-circle' : 'x'}
        />
      </View>
      <Text style={[styles.title, cancelled && { textDecorationLine: 'line-through' }, past && !cancelled && { color: colors.textSoft }]} numberOfLines={2}>{ticket.event_title}</Text>
      <View style={styles.when}>
        {ticket.event_date ? <DateBlock date={ticket.event_date} size={32} /> : null}
        <View style={{ gap: 4, flex: 1 }}>
          <View style={styles.lineRow}><Icon name="clock" size={14} color={colors.muted} /><Text style={styles.line}>{formatTime(ticket.start_time)}</Text></View>
          {ticket.venue_name ? <View style={styles.lineRow}><Icon name="map-pin" size={14} color={colors.muted} /><Text style={styles.line} numberOfLines={1}>{[ticket.venue_name, ticket.venue_city].filter(Boolean).join(', ')}</Text></View> : null}
        </View>
      </View>
      {ticket.section ? (
        <View style={styles.cells}>
          <Cell label="SECTION" value={ticket.section} />
          <Cell label="ROW" value={ticket.row_label ?? ''} />
          <Cell label="SEAT" value={ticket.seat_number ?? ''} />
          {ticket.seat_type ? <View style={styles.tier}><Text style={styles.tierText}>{ticket.seat_type}</Text></View> : null}
        </View>
      ) : null}
      <TicketNameEditor ticket={ticket} name={name} onSaved={setName} />
      <FeedbackBox ticket={ticket} name={name} />
      {Platform.OS === 'web' && (
        <View style={styles.webActions}>
          <Button title="Print ticket" icon="printer" size="sm" variant="secondary" onPress={() => printTicket(ticket, 'a4')} />
          {ticket.status === 'VALID' && <Button title="Print badge" icon="award" size="sm" variant="secondary" onPress={() => printBadges([{ ...ticket, attendee_name: name }])} />}
          <Button title={copied ? 'Code copied' : 'Copy code'} icon={copied ? 'check' : 'copy'} size="sm" variant="secondary" onPress={copyCode} />
        </View>
      )}
      {used ? <View style={styles.stamp} pointerEvents="none"><Text style={styles.stampText}>USED</Text></View> : null}
    </View>
  );

  const stub = (
    <View style={[styles.stub, !isPhone && styles.stubWide]}>
      <Pressable onPress={() => setQrOpen(true)} accessibilityRole="button" accessibilityLabel="Show QR code full screen" style={{ opacity: used || cancelled ? 0.3 : 1 }}>
        <View nativeID={qrId} style={styles.qrBox}><QRCode value={ticket.qr_code} size={isPhone ? 150 : 120} backgroundColor="#fff" /></View>
      </Pressable>
      <Text style={styles.stubNo}>#{ticket.ticket_id}</Text>
      {used ? <Text style={styles.stubNote}>{usedAt ? `Used at ${usedAt}` : 'Used'}</Text> : cancelled ? <Text style={styles.stubNote}>Cancelled</Text> : <Text style={styles.stubNote}>Tap to enlarge</Text>}
      {ticket.status === 'VALID' ? <Text style={styles.entry}>Show at entry</Text> : null}
      <QrModal ticket={qrOpen ? ticket : null} siblings={siblings?.filter((t) => t.status === 'VALID')} onClose={() => setQrOpen(false)} />
    </View>
  );

  if (isPhone) {
    return (
      <View style={[styles.card, dim && { opacity: cancelled ? 0.6 : 0.85 }]}>
        <Cover category={ticket.category} seed={ticket.ticket_id} height={96} style={{ borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg }} />
        {body}
        <View style={{ backgroundColor: colors.ink }}><Perforation orientation="horizontal" notchColor={colors.bg} lineColor="#3d3946" /></View>
        <View style={{ borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg, overflow: 'hidden' }}>{stub}</View>
      </View>
    );
  }
  return (
    <View style={[styles.card, { flexDirection: 'row' }, dim && { opacity: cancelled ? 0.6 : 0.9 }]}>
      {body}
      <View style={{ backgroundColor: colors.ink }}><Perforation orientation="vertical" notchColor={colors.bg} lineColor="#3d3946" /></View>
      {stub}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  body: { flex: 1, padding: 18, gap: 10, backgroundColor: colors.surface, overflow: 'hidden' },
  bodyWide: { borderTopLeftRadius: radius.lg, borderBottomLeftRadius: radius.lg },
  title: { fontFamily: font.display, fontSize: 24, color: colors.text, letterSpacing: -0.3 },
  when: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  line: { fontSize: 13, color: colors.muted, flexShrink: 1 },
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  cells: { flexDirection: 'row', alignItems: 'flex-end', gap: 22, flexWrap: 'wrap', paddingTop: 4 },
  cellLabel: { fontSize: 11, letterSpacing: 1, color: colors.muted, fontWeight: '500' },
  cellValue: { fontFamily: font.display, fontSize: 22, color: colors.text },
  tier: { backgroundColor: colors.surfaceAlt, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, marginBottom: 3 },
  tierText: { fontSize: 11, fontWeight: '600', color: colors.textSoft },
  stub: { backgroundColor: colors.ink, padding: 18, alignItems: 'center', justifyContent: 'center', gap: 6 },
  stubWide: { width: 200, borderTopRightRadius: radius.lg, borderBottomRightRadius: radius.lg },
  qrBox: { padding: 12, backgroundColor: '#fff', borderRadius: radius.md },
  stubNo: { fontFamily: font.displayMedium, fontSize: 16, color: '#fff' },
  stubNote: { fontSize: 12, color: 'rgba(255,255,255,0.72)' },
  entry: { fontSize: 12, fontWeight: '600', color: colors.gold },
  webActions: { flexDirection: 'row', gap: 8, marginTop: 4, flexWrap: 'wrap' },
  stamp: { position: 'absolute', right: 24, top: 70, borderWidth: 3, borderColor: colors.danger, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 2, transform: [{ rotate: '-14deg' }], opacity: 0.55 },
  stampText: { color: colors.danger, fontFamily: font.display, fontSize: 28, letterSpacing: 3 },
});
