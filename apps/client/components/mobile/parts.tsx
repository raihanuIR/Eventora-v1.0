import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { EventSummary } from '@eventora/shared';
import { dayMonth, formatMoney, formatTime } from '../../lib/format';
import { colors, radius } from '../../lib/theme';
import { availability } from '../EventCard';
import { Cover } from '../Cover';
import { Icon } from '../Icon';
import { Badge } from '../ui';

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sec}>
      <Text style={styles.secTitle}>{title}</Text>
      {action ? <Pressable onPress={onAction} hitSlop={8}><Text style={styles.secAction}>{action}</Text></Pressable> : null}
    </View>
  );
}

/** Compact event row used in lists (thumbnail left, details right). */
export function EventRow({ event, onPress }: { event: EventSummary; onPress: () => void }) {
  const { day, month } = dayMonth(event.event_date);
  const avail = availability(event);
  return (
    <Pressable onPress={onPress} android_ripple={{ color: colors.surfaceAlt }} style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}>
      <Cover category={event.category} imageUrl={event.image_url} seed={event.event_id} height={92} style={styles.thumb}>
        <View style={styles.dateChip}>
          <Text style={styles.dateDay}>{day}</Text>
          <Text style={styles.dateMonth}>{month}</Text>
        </View>
      </Cover>
      <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
        <Text style={styles.title} numberOfLines={2}>{event.title}</Text>
        <View style={styles.line}><Icon name="clock" size={12} color={colors.muted} /><Text style={styles.meta}>{formatTime(event.start_time)}</Text><Text style={styles.meta}>·</Text><Text style={[styles.meta, { flex: 1 }]} numberOfLines={1}>{event.venue.name}</Text></View>
        <View style={[styles.line, { justifyContent: 'space-between', marginTop: 2 }]}>
          <Text style={styles.price}>{formatMoney(event.min_price)}<Text style={styles.from}> onwards</Text></Text>
          <Badge label={avail.label} tone={avail.tone} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sec: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 20, marginTop: 26, marginBottom: 12 },
  secTitle: { fontSize: 20, fontWeight: '700', color: colors.text, letterSpacing: -0.4 },
  secAction: { fontSize: 14, fontWeight: '700', color: colors.primary },
  row: { flexDirection: 'row', gap: 14, backgroundColor: colors.surface, marginHorizontal: 16, marginBottom: 12, padding: 10, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  thumb: { width: 92, borderRadius: radius.md },
  dateChip: { position: 'absolute', left: 6, top: 6, backgroundColor: '#fff', borderRadius: 8, paddingVertical: 2, paddingHorizontal: 6, alignItems: 'center' },
  dateDay: { fontSize: 14, fontWeight: '700', color: colors.text, lineHeight: 16 },
  dateMonth: { fontSize: 8, fontWeight: '700', color: colors.primary, letterSpacing: 0.4 },
  title: { fontSize: 15, fontWeight: '700', color: colors.text, lineHeight: 19 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  meta: { fontSize: 12, color: colors.muted },
  price: { fontSize: 15, fontWeight: '600', color: colors.text },
  from: { fontSize: 11, fontWeight: '600', color: colors.muted },
});
