import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../lib/theme';
import { Icon } from './Icon';

export interface Checklist { venues: number; events: number; published: number; shared: number }

export const checklistDone = (c?: Checklist | null) => !!c && c.venues > 0 && c.events > 0 && c.published > 0 && c.shared > 0;

/**
 * First-run checklist for a new organizer: add a venue, create an event, publish it, share it. Every step ticks itself
 * from real data, and each one is a link to the screen where it is done.
 */
export function ChecklistCard({ checklist, onGo }: { checklist: Checklist; onGo: (to: string) => void }) {
  const steps = [
    { done: checklist.venues > 0, title: 'Add a venue', text: 'Describe where it happens and lay out the seats.', to: '/organizer/venues/new' },
    { done: checklist.events > 0, title: 'Create an event', text: 'Set the date, the cover picture and a price for each seat type.', to: '/organizer/events/new' },
    { done: checklist.published > 0, title: 'Publish it', text: 'Drafts are only visible to you. Publish to put it on sale.', to: '/organizer/events' },
    { done: checklist.shared > 0, title: 'Share it', text: 'Copy the link or share the QR code to get the first booking.', to: '/organizer/events' },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  return (
    <View style={styles.card} accessibilityLabel={`Getting started: ${doneCount} of 4 steps done`}>
      <View style={styles.head}>
        <Text style={styles.title}>Get started</Text>
        <Text style={styles.count}>{doneCount} of {steps.length} done</Text>
      </View>
      <View style={styles.bar}><View style={[styles.fill, { width: `${(doneCount / steps.length) * 100}%` }]} /></View>
      {steps.map((s, i) => (
        <Pressable key={s.title} onPress={() => onGo(s.to)} style={({ hovered }: any) => [styles.row, hovered && { backgroundColor: colors.surfaceAlt }]} accessibilityRole="link" accessibilityLabel={`${s.title}${s.done ? ', done' : ''}`}>
          <View style={[styles.mark, s.done && { backgroundColor: colors.success, borderColor: colors.success }]}>
            {s.done ? <Icon name="check" size={14} color="#fff" /> : <Text style={styles.num}>{i + 1}</Text>}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.step, s.done && { color: colors.muted }]}>{s.title}</Text>
            {!s.done ? <Text style={styles.text}>{s.text}</Text> : null}
          </View>
          <Icon name="chevron-right" size={16} color={colors.muted} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.primary, padding: 16, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 18, fontWeight: '700', color: colors.text },
  count: { fontSize: 13, color: colors.muted, fontWeight: '500' },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.success },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, paddingHorizontal: 6, borderRadius: radius.md },
  mark: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  num: { fontSize: 12, fontWeight: '600', color: colors.muted },
  step: { fontSize: 15, fontWeight: '600', color: colors.text },
  text: { fontSize: 13, color: colors.muted, marginTop: 1 },
});
