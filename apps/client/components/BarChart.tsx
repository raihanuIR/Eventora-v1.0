import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { parseDate } from '../lib/format';
import { colors, font, radius } from '../lib/theme';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const plainDate = (iso: string) => { const d = parseDate(iso); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
const longDate = (iso: string) => { const d = parseDate(iso); return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`; };
const isToday = (iso: string) => { const d = parseDate(iso); const n = new Date(); return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate(); };

/**
 * One bar per day. Three faint gridlines with value labels, weekday letters on short ranges, a tooltip on hover or tap,
 * past days in ink, today in coral, and the peak day labelled. Plain flex layout, so it always fits its panel.
 * `unit` is the noun used in the tooltip and the screen-reader summary ("tickets", "revenue").
 */
export function BarChart({ data, format = (n: number) => String(n), color = colors.ink, height = 170, unit = 'tickets' }: {
  data: { day: string; value: number }[]; format?: (n: number) => string; color?: string; height?: number; unit?: string;
}) {
  const [pick, setPick] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const total = data.reduce((s, d) => s + d.value, 0);
  const peakIdx = total > 0 ? data.reduce((best, d, i) => (d.value > data[best].value ? i : best), 0) : -1;
  const labelEvery = data.length > 14 ? 5 : data.length > 7 ? 2 : 1;
  const gap = data.length > 14 ? 3 : 6;
  const grid = [1, 2 / 3, 1 / 3];
  const summary = total > 0 ? `Peak ${format(data[peakIdx].value)} ${unit} on ${plainDate(data[peakIdx].day)}, ${format(total)} in total` : `No ${unit}`;

  return (
    <View style={{ gap: 8 }} accessibilityLabel={summary}>
      <View style={{ flexDirection: 'row' }}>
        <View style={{ width: 40, height }}>
          {grid.map((g) => (
            <Text key={g} style={[styles.axis, { position: 'absolute', top: height * (1 - g) - 6, right: 6 }]}>{format(Math.round(max * g))}</Text>
          ))}
        </View>
        <View style={{ flex: 1, height }}>
          {grid.map((g) => <View key={g} style={[styles.line, { top: height * (1 - g) }]} />)}
          <View style={[styles.line, { top: height - 1, backgroundColor: colors.border }]} />
          <View style={{ height, flexDirection: 'row', alignItems: 'flex-end', gap }}>
            {data.map((d, i) => {
              const h = d.value > 0 ? Math.max(4, ((height - 18) * d.value) / max) : 0;
              const today = isToday(d.day);
              const active = pick === i;
              return (
                <Pressable
                  key={d.day}
                  onPress={() => setPick(active ? null : i)}
                  {...({ onHoverIn: () => setPick(i), onHoverOut: () => setPick((p) => (p === i ? null : p)) } as any)}
                  style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height }}
                  accessibilityRole="button"
                  accessibilityLabel={`${longDate(d.day)}: ${format(d.value)} ${unit}`}
                >
                  {i === peakIdx && !active ? <Text style={styles.peak} numberOfLines={1}>{format(d.value)}</Text> : null}
                  {active ? (
                    <View style={styles.tip} pointerEvents="none">
                      <Text style={styles.tipDay}>{longDate(d.day)}</Text>
                      <Text style={styles.tipVal}>{format(d.value)} {unit}</Text>
                    </View>
                  ) : null}
                  <View style={{ width: '70%', height: h, borderTopLeftRadius: 6, borderTopRightRadius: 6, backgroundColor: today ? colors.primary : color, opacity: today || active ? 1 : 0.7 }} />
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
      <View style={{ flexDirection: 'row', paddingLeft: 40, gap }}>
        {data.map((d, i) => (
          <Text key={d.day} style={[styles.day, { flex: 1 }, isToday(d.day) && { color: colors.primary, fontWeight: '600' }]} numberOfLines={1}>
            {data.length <= 7 ? WEEKDAYS[parseDate(d.day).getDay()].slice(0, 1) : i % labelEvery === 0 ? plainDate(d.day) : ''}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  axis: { fontSize: 10, color: colors.muted },
  line: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: colors.border, opacity: 0.6 },
  peak: { fontSize: 10, color: colors.textSoft, marginBottom: 3, fontFamily: font.displayMedium },
  day: { fontSize: 10, color: colors.muted, textAlign: 'center' },
  tip: { position: 'absolute', bottom: '100%', marginBottom: 4, backgroundColor: colors.ink, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 5, minWidth: 96, zIndex: 10, alignItems: 'center' },
  tipDay: { color: 'rgba(255,255,255,0.75)', fontSize: 11 },
  tipVal: { color: '#fff', fontSize: 12, fontWeight: '600' },
});
