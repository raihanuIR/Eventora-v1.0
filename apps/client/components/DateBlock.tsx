import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, font } from '../lib/theme';

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** A big date: the day number in the display face, the month in coral, and the weekday under it. `onDark` for dark surfaces. */
export function DateBlock({ date, size = 40, onDark = false, showWeekday = true }: { date: string; size?: number; onDark?: boolean; showWeekday?: boolean }) {
  const d = new Date(`${String(date).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  return (
    <View style={styles.wrap} accessibilityLabel={`${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`}>
      <Text style={[styles.day, { fontSize: size, lineHeight: size * 1.05, color: onDark ? '#fff' : colors.text }]}>{d.getDate()}</Text>
      <Text style={[styles.month, { fontSize: Math.max(12, size * 0.34) }]}>{MONTHS[d.getMonth()]}</Text>
      {showWeekday ? <Text style={[styles.weekday, { color: onDark ? 'rgba(255,255,255,0.75)' : colors.muted }]}>{DAYS[d.getDay()]}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'flex-start' },
  day: { fontFamily: font.display, letterSpacing: -1 },
  month: { fontFamily: font.displayMedium, color: colors.primary, letterSpacing: 1.5 },
  weekday: { fontSize: 12, marginTop: 2 },
});
