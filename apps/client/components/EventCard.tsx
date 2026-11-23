import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { EventSummary } from '@eventora/shared';
import { dayMonth, formatMoney, formatTime } from '../lib/format';
import { colors, font, radius, shadow } from '../lib/theme';
import { Cover } from './Cover';
import { Icon } from './Icon';
import { Badge } from './ui';

export function availability(e: { available_seats?: number; total_seats?: number }) {
  const left = e.available_seats ?? 0;
  const total = e.total_seats ?? 0;
  if (total > 0 && left === 0) return { label: 'Sold out', tone: 'danger' as const, soldOut: true };
  if (total > 0 && left / total < 0.2) return { label: `Only ${left} left`, tone: 'warning' as const, soldOut: false };
  if (total > 0 && left / total < 0.5) return { label: 'Selling fast', tone: 'primary' as const, soldOut: false };
  return { label: 'Available', tone: 'success' as const, soldOut: false };
}

export function EventCard({ event, onPress }: { event: EventSummary; onPress: () => void }) {
  const { day, month } = dayMonth(event.event_date);
  const avail = availability(event);
  return (
    <Pressable onPress={onPress} accessibilityRole="link" style={{ flex: 1 }}>
      {({ hovered }: any) => (
        <View style={[styles.card, hovered && styles.hover]}>
          <Cover category={event.category} imageUrl={event.image_url} seed={event.event_id} height={180} hovered={hovered} shade>
            <View style={styles.date}>
              <Text style={styles.dateDay}>{day}</Text>
              <Text style={styles.dateMonth}>{month}</Text>
            </View>
            <View style={styles.cat}><Badge label={event.category} tone="dark" /></View>
          </Cover>
          <View style={styles.body}>
            <Text style={styles.title} numberOfLines={2}>{event.title}</Text>
            <View style={styles.meta}><Icon name="map-pin" size={14} color={colors.muted} /><Text style={styles.metaText} numberOfLines={1}>{event.venue.name}, {event.venue.city}</Text></View>
            <View style={styles.meta}><Icon name="clock" size={14} color={colors.muted} /><Text style={styles.metaText}>{formatTime(event.start_time)}</Text></View>
            <View style={styles.footer}>
              <View>
                <Text style={styles.fromLabel}>From</Text>
                <Text style={styles.price}>{formatMoney(event.min_price)}</Text>
              </View>
              <Badge label={avail.label} tone={avail.tone} />
            </View>
          </View>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, overflow: 'hidden',
    borderWidth: 1, borderColor: colors.border,
    ...(Platform.OS === 'web' ? ({ transitionProperty: 'transform, box-shadow', transitionDuration: '200ms' } as any) : null),
  },
  hover: { ...shadow.lift, transform: [{ translateY: -4 }] } as any,
  date: { position: 'absolute', left: 14, top: 14, backgroundColor: '#fff', borderRadius: radius.md, paddingVertical: 6, paddingHorizontal: 10, alignItems: 'center', minWidth: 50 },
  dateDay: { fontSize: 22, fontFamily: font.display, color: colors.text, lineHeight: 24 },
  dateMonth: { fontSize: 11, fontWeight: '700', color: colors.primary, letterSpacing: 0.6 },
  cat: { position: 'absolute', right: 12, top: 14 },
  body: { padding: 16, gap: 6 },
  title: { fontSize: 19, fontFamily: font.display, color: colors.text, minHeight: 46, letterSpacing: -0.2, lineHeight: 23 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  metaText: { fontSize: 13, color: colors.muted, flex: 1 },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
  fromLabel: { fontSize: 11, color: colors.muted, fontWeight: '600' },
  price: { fontSize: 20, fontFamily: font.display, color: colors.text },
});
