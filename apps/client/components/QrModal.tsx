import React, { useEffect } from 'react';
import { Modal, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import type { Ticket } from '@eventora/shared';
import { seatLabel } from '../lib/format';
import { colors, radius } from '../lib/theme';
import { Button } from './ui';

/** Full-screen QR for the gate. The code is large on a white background, and on a phone the screen brightness is raised while it is open. */
export function QrModal({ ticket, onClose }: { ticket: Ticket | null; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const size = Math.round(Math.min(width * 0.8, height * 0.6, 520));

  useEffect(() => {
    if (!ticket) return undefined;
    let restore: (() => void) | undefined;
    try {
      // loaded lazily: older app builds without the native module simply keep their brightness
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const B = require('expo-brightness');
      B.getBrightnessAsync().then((prev: number) => {
        B.setBrightnessAsync(1).catch(() => undefined);
        restore = () => B.setBrightnessAsync(prev).catch(() => undefined);
      }).catch(() => undefined);
    } catch { /* web, or no native module */ }
    return () => { restore?.(); };
  }, [ticket]);

  if (!ticket) return null;
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.wrap}>
        <View style={styles.qr}><QRCode value={ticket.qr_code} size={size} backgroundColor="#fff" /></View>
        <Text style={styles.title} numberOfLines={2}>{ticket.event_title}</Text>
        {ticket.section ? <Text style={styles.seat}>{seatLabel({ section: ticket.section, row_label: ticket.row_label ?? '', seat_number: ticket.seat_number ?? 0 })}</Text> : null}
        <Text style={styles.hint}>Ticket #{ticket.ticket_id}. Show this at entry.</Text>
        <Button title="Close" size="lg" variant="secondary" onPress={onClose} style={{ minWidth: 160 }} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', gap: 14, padding: 20 },
  qr: { backgroundColor: '#fff', padding: 8, borderRadius: radius.md },
  title: { fontSize: 20, fontWeight: '700', color: colors.text, textAlign: 'center' },
  seat: { fontSize: 18, fontWeight: '600', color: colors.textSoft },
  hint: { fontSize: 13, color: colors.muted },
});
