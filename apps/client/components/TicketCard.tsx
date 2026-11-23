import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import QRCode from 'react-native-qrcode-svg';
import type { Ticket } from '@eventora/shared';
import { formatDate, formatTime, seatLabel } from '../lib/format';
import { printBadges, printTicket } from '../lib/print';
import { categoryLook, colors, radius, shadow } from '../lib/theme';
import { useBreakpoint } from '../hooks/useBreakpoint';
import { Icon } from './Icon';
import { Badge } from './ui';
import { TicketNameEditor } from './TicketNameEditor';
import { FeedbackBox } from './FeedbackBox';

export function TicketCard({ ticket }: { ticket: Ticket }) {
  const { isPhone } = useBreakpoint();
  const [copied, setCopied] = useState(false);
  const [name, setName] = useState<string | null>(ticket.attendee_name ?? null);
  const look = categoryLook(ticket.category);
  const used = ticket.status !== 'VALID';
  const qrId = `web-ticket-qr-${ticket.ticket_id}`;

  const copyCode = async () => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    await navigator.clipboard.writeText(ticket.qr_code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handlePrint = () => {
    printTicket(ticket, 'a4');
  };
  const handleBadge = () => printBadges([{ ...ticket, attendee_name: name }]);

  return (
    <View style={[styles.card, { flexDirection: isPhone ? 'column' : 'row' }, used && { opacity: 0.7 }]}>
      <LinearGradient colors={look.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.stripe, isPhone ? { height: 8 } : { width: 8 }]} />
      <View style={styles.info}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
          <Text style={styles.title} numberOfLines={2}>{ticket.event_title}</Text>
          <Badge label={ticket.status === 'VALID' ? 'Valid' : ticket.status === 'USED' ? 'Used' : 'Cancelled'} tone={ticket.status === 'VALID' ? 'success' : 'neutral'} />
        </View>
        {ticket.event_date && <View style={styles.lineRow}><Icon name="calendar" size={14} color={colors.muted} /><Text style={styles.line}>{formatDate(ticket.event_date)} · {formatTime(ticket.start_time)}</Text></View>}
        {ticket.venue_name && <View style={styles.lineRow}><Icon name="map-pin" size={14} color={colors.muted} /><Text style={styles.line}>{ticket.venue_name}</Text></View>}
        {ticket.section && (
          <View style={styles.seat}>
            <Text style={styles.seatText}>{seatLabel({ section: ticket.section, row_label: ticket.row_label ?? '', seat_number: ticket.seat_number ?? 0 })}</Text>
            {ticket.seat_type ? <Text style={styles.seatType}>{ticket.seat_type}</Text> : null}
          </View>
        )}
        <TicketNameEditor ticket={ticket} name={name} onSaved={setName} />
        <FeedbackBox ticket={ticket} name={name} />
        {Platform.OS === 'web' && (
          <View style={styles.webActions}>
            <Pressable onPress={handlePrint} style={({ hovered }: any) => [styles.actionBtn, hovered && { backgroundColor: colors.surfaceAlt }]}>
              <Icon name="printer" size={13} color={colors.textSoft} />
              <Text style={styles.actionText}>Print ticket</Text>
            </Pressable>
            {ticket.status === 'VALID' && (
              <Pressable onPress={handleBadge} style={({ hovered }: any) => [styles.actionBtn, hovered && { backgroundColor: colors.surfaceAlt }]}>
                <Icon name="award" size={13} color={colors.textSoft} />
                <Text style={styles.actionText}>Print badge</Text>
              </Pressable>
            )}
            <Pressable onPress={copyCode} style={({ hovered }: any) => [styles.actionBtn, hovered && { backgroundColor: colors.surfaceAlt }]}>
              <Icon name={copied ? 'check' : 'copy'} size={13} color={copied ? colors.success : colors.textSoft} />
              <Text style={[styles.actionText, copied && { color: colors.success }]}>{copied ? 'Code copied' : 'Copy code'}</Text>
            </Pressable>
          </View>
        )}
      </View>
      <View style={[styles.tear, isPhone ? { height: 1, width: '100%', borderTopWidth: 2 } : { width: 1, borderLeftWidth: 2 }]} />
      <View style={styles.qr}>
        <View nativeID={qrId} style={styles.qrBox}><QRCode value={ticket.qr_code} size={isPhone ? 150 : 124} backgroundColor="#fff" /></View>
        <Text style={styles.code} numberOfLines={1}>#{ticket.ticket_id} · show at entry</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, ...shadow.card },
  stripe: {},
  info: { flex: 1, padding: 16, gap: 6 },
  title: { flex: 1, fontSize: 17, fontWeight: '700', color: colors.text },
  line: { fontSize: 13, color: colors.muted },
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  seat: { marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surfaceAlt, alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.md },
  seatText: { fontWeight: '700', color: colors.text, fontSize: 13 },
  seatType: { fontSize: 11, fontWeight: '600', color: colors.primary },
  tear: { borderStyle: 'dashed', borderColor: colors.border },
  qr: { padding: 16, alignItems: 'center', justifyContent: 'center', gap: 6 },
  qrBox: { padding: 8, backgroundColor: '#fff', borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  code: { fontSize: 11, color: colors.muted },
  webActions: { flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border },
  actionText: { fontSize: 12, fontWeight: '700', color: colors.textSoft },
});
