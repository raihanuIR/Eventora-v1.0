import React, { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import type { Ticket } from '@eventora/shared';
import { colors, darkTheme, font } from '../lib/theme';
import { Icon } from './Icon';

/**
 * Full-screen QR for the gate, on the dark surface. The code is 80% of the shorter screen side on a white tile.
 * With several tickets for the same event, arrows (and swipe-free taps on the dots) move between them so a customer
 * can show them one by one. On a phone the screen brightness is raised while it is open.
 */
export function QrModal({ ticket, siblings, onClose }: { ticket: Ticket | null; siblings?: Ticket[]; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const list = siblings && siblings.length > 1 && ticket ? siblings : ticket ? [ticket] : [];
  const [index, setIndex] = useState(0);
  const open = !!ticket;

  useEffect(() => {
    if (!ticket) return;
    setIndex(Math.max(0, list.findIndex((t) => t.ticket_id === ticket.ticket_id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticket?.ticket_id]);

  useEffect(() => {
    if (!open) return undefined;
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
  }, [open]);

  useEffect(() => {
    if (!open || Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(list.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open, list.length, onClose]);

  if (!ticket) return null;
  const t = list[Math.min(index, list.length - 1)] ?? ticket;
  const size = Math.round(Math.min(width, height) * 0.8 > 420 ? 420 : Math.min(width, height) * 0.8) - 40;
  const holder = t.attendee_name || t.customer_name;
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.wrap}>
        <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Close" hitSlop={8}>
          <Icon name="x" size={24} color="#fff" />
        </Pressable>

        <View style={styles.row}>
          {list.length > 1 ? (
            <Pressable onPress={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0} style={[styles.arrow, index === 0 && { opacity: 0.25 }]} accessibilityLabel="Previous ticket" accessibilityRole="button">
              <Icon name="chevron-left" size={26} color="#fff" />
            </Pressable>
          ) : null}
          <View style={styles.qr}><QRCode value={t.qr_code} size={size} backgroundColor="#fff" /></View>
          {list.length > 1 ? (
            <Pressable onPress={() => setIndex((i) => Math.min(list.length - 1, i + 1))} disabled={index === list.length - 1} style={[styles.arrow, index === list.length - 1 && { opacity: 0.25 }]} accessibilityLabel="Next ticket" accessibilityRole="button">
              <Icon name="chevron-right" size={26} color="#fff" />
            </Pressable>
          ) : null}
        </View>

        <Text style={styles.title} numberOfLines={2}>{t.event_title}</Text>
        {t.section ? <Text style={styles.seat}>{t.section} · Row {t.row_label} · Seat {t.seat_number}</Text> : null}
        {holder ? <Text style={styles.holder}>{holder}</Text> : null}
        <Text style={styles.hint}>Ticket #{t.ticket_id}{list.length > 1 ? `, ${index + 1} of ${list.length}` : ''}. Show this at entry.</Text>
        {list.length > 1 ? (
          <View style={styles.dots}>
            {list.map((x, i) => <Pressable key={x.ticket_id} onPress={() => setIndex(i)} hitSlop={8} accessibilityLabel={`Ticket ${i + 1}`}><View style={[styles.dot, i === index && { backgroundColor: '#fff' }]} /></Pressable>)}
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: darkTheme.bg, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 20 },
  close: { position: 'absolute', top: 40, right: 20, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  arrow: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  qr: { backgroundColor: '#fff', padding: 20, borderRadius: 20 },
  title: { fontFamily: font.display, fontSize: 24, color: '#fff', textAlign: 'center', marginTop: 8 },
  seat: { fontFamily: font.displayMedium, fontSize: 22, color: colors.gold, textAlign: 'center' },
  holder: { fontSize: 16, color: darkTheme.textSoft },
  hint: { fontSize: 13, color: darkTheme.muted },
  dots: { flexDirection: 'row', gap: 8, marginTop: 4 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.3)' },
});
