import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MAX_SEATS_PER_BOOKING, type EventSeat } from '@eventora/shared';
import { formatMoney } from '../lib/format';
import { colors, font, radius, shadow, tierColorFor } from '../lib/theme';
import { FadeSlide } from './Motion';
import { Icon } from './Icon';
import { Perforation } from './Perforation';
import { Button } from './ui';

/**
 * Phone seat summary. Collapsed: seat count, total and the Continue button. Tap the handle (or the count) and it pulls up
 * into the full list: each seat with its price and a remove button, a perforation, and the total in large type.
 */
export function SeatSheet({ chosen, total, error, loggedIn, busy, onRemove, onContinue }: {
  chosen: EventSeat[]; total: number; error?: string | null; loggedIn: boolean; busy: boolean; onRemove: (id: number) => void; onContinue: () => void;
}) {
  const [open, setOpen] = useState(false);
  const empty = chosen.length === 0;
  // nothing to show once the last seat is removed
  const expanded = open && !empty;
  return (
    <View style={styles.sheet}>
      <Pressable onPress={() => !empty && setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded }} accessibilityLabel={expanded ? 'Hide seat list' : 'Show seat list'} hitSlop={8} style={styles.grabHit}>
        <View style={styles.grab} />
      </Pressable>

      {error ? <View style={{ marginBottom: 8 }}><Text style={styles.error}>{error}</Text></View> : null}

      {expanded ? (
        <FadeSlide distance={10} duration={250}>
          <ScrollView style={{ maxHeight: 220 }} contentContainerStyle={{ gap: 2 }}>
            {chosen.map((s) => (
              <View key={s.event_seat_id} style={styles.row}>
                <View style={[styles.dot, { backgroundColor: tierColorFor(s.seat_type) }]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.seat}>{s.section} · Row {s.row_label} · Seat {s.seat_number}</Text>
                  <Text style={styles.muted}>{s.seat_type}</Text>
                </View>
                <Text style={styles.price}>{formatMoney(s.price)}</Text>
                <Pressable onPress={() => onRemove(s.event_seat_id)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Remove row ${s.row_label} seat ${s.seat_number}`} style={styles.remove}>
                  <Icon name="x" size={16} color={colors.muted} />
                </Pressable>
              </View>
            ))}
          </ScrollView>
          <View style={{ marginHorizontal: -20 }}><Perforation notchColor={colors.bg} /></View>
        </FadeSlide>
      ) : null}

      {empty ? (
        <View style={styles.hint}>
          <Icon name="info" size={16} color={colors.muted} />
          <Text style={styles.hintText}>Tap seats to choose. Up to {MAX_SEATS_PER_BOOKING} per booking.</Text>
        </View>
      ) : null}

      <View style={styles.cta}>
        <Pressable onPress={() => !empty && setOpen((o) => !o)} style={{ minHeight: 44, justifyContent: 'center' }} accessibilityRole="button" accessibilityLabel="Seat count and total">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Text style={styles.count}>{chosen.length} {chosen.length === 1 ? 'seat' : 'seats'}</Text>
            {!empty ? <Icon name={expanded ? 'chevron-down' : 'chevron-up'} size={14} color={colors.muted} /> : null}
          </View>
          <Text style={styles.total}>{formatMoney(total)}</Text>
        </Pressable>
        <Button title={loggedIn ? 'Continue' : 'Log in to continue'} size="lg" onPress={onContinue} disabled={empty} loading={busy} iconRight="arrow-right" style={{ flex: 1, marginLeft: 18 }} />
      </View>
      <Text style={styles.note}>We hold your seats for 10 minutes after you continue.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 12, ...shadow.lift },
  grabHit: { alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 40 },
  grab: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  dot: { width: 12, height: 12, borderRadius: 4 },
  seat: { fontWeight: '600', color: colors.text, fontSize: 14 },
  muted: { color: colors.muted, fontSize: 12 },
  price: { fontWeight: '600', color: colors.text },
  remove: { width: 32, height: 32, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 12 },
  hintText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  cta: { flexDirection: 'row', alignItems: 'center' },
  count: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  total: { fontSize: 26, fontFamily: font.display, color: colors.text },
  note: { textAlign: 'center', fontSize: 11, color: colors.muted, marginTop: 8 },
  error: { color: colors.danger, fontSize: 13 },
});
