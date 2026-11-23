import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MAX_SEATS_PER_BOOKING, type EventSeat } from '@eventora/shared';
import { bestSeats } from '../lib/bestSeats';
import { colors, radius, shadow } from '../lib/theme';
import { Icon } from './Icon';
import { Button } from './ui';

/** "Pick the best N seats": chooses side-by-side seats near the middle, front rows first. Nothing is locked until Continue. */
export function BestSeatsPicker({ seats, selected, onPick }: { seats: EventSeat[]; selected: EventSeat[]; onPick: (ids: number[]) => void }) {
  const [count, setCount] = useState(2);
  const [note, setNote] = useState<string | null>(null);
  const go = () => {
    const found = bestSeats(seats, count, selected[0]?.section);
    if (!found.length) { setNote(`No ${count} seats together are free. Try fewer.`); return; }
    setNote(null);
    onPick(found.map((s) => s.event_seat_id));
  };
  return (
    <View style={styles.box}>
      <View style={styles.top}>
        <Text style={styles.label}>Seats together</Text>
        <View style={styles.counts}>
          {Array.from({ length: Math.min(8, MAX_SEATS_PER_BOOKING) }, (_, i) => i + 1).map((n) => (
            <Pressable key={n} onPress={() => setCount(n)} style={[styles.count, count === n && styles.countOn]} accessibilityRole="button" accessibilityState={{ selected: count === n }} accessibilityLabel={`${n} seats`}>
              <Text style={[styles.countText, count === n && { color: '#fff' }]}>{n}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <Button title={`Pick the best ${count} ${count === 1 ? 'seat' : 'seats'}`} icon="zap" variant="secondary" size="sm" onPress={go} />
      {note ? <Text style={styles.note}>{note}</Text> : null}
    </View>
  );
}

/** A short message at the top of the screen that goes away on its own. */
export function Toast({ message, onDone }: { message: string | null; onDone: () => void }) {
  useEffect(() => {
    if (!message) return undefined;
    const t = setTimeout(onDone, 4000);
    return () => clearTimeout(t);
  }, [message, onDone]);
  if (!message) return null;
  return (
    <View style={styles.toastWrap} pointerEvents="box-none">
      <Pressable onPress={onDone} style={styles.toast} accessibilityRole="alert">
        <Icon name="alert-triangle" size={16} color="#fff" />
        <Text style={styles.toastText}>{message}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8, padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  label: { fontSize: 13, fontWeight: '600', color: colors.textSoft },
  counts: { flexDirection: 'row', gap: 4, flexWrap: 'wrap' },
  count: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
  countOn: { backgroundColor: colors.primary },
  countText: { fontSize: 13, fontWeight: '600', color: colors.text },
  note: { fontSize: 12, color: colors.danger },
  toastWrap: { position: 'absolute', top: 12, left: 0, right: 0, alignItems: 'center', zIndex: 50 },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.text, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.md, maxWidth: '92%', ...shadow.lift },
  toastText: { color: '#fff', fontSize: 14, fontWeight: '500', flexShrink: 1 },
});
