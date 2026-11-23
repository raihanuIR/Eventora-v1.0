import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { parseDate } from '../lib/format';
import { colors } from '../lib/theme';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const plainDate = (iso: string) => { const d = parseDate(iso); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };

/**
 * One bar per day (plain flex layout, so it always fits its panel). Dates on the axis are plain dates, and the value
 * labels are dropped on long ranges so they never collide. Used by the admin revenue chart and the organizer sales trend.
 */
export function BarChart({ data, format = (n: number) => String(n), color = colors.primary, height = 170 }: {
  data: { day: string; value: number }[]; format?: (n: number) => string; color?: string; height?: number;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const labelEvery = data.length > 14 ? 5 : data.length > 7 ? 2 : 1;
  const showValues = data.length <= 14;
  const gap = data.length > 14 ? 3 : 6;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ height, flexDirection: 'row', alignItems: 'flex-end', gap, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        {data.map((d) => {
          const h = Math.max(3, (height * d.value) / max);
          const has = d.value > 0;
          return (
            <View key={d.day} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height }} accessibilityLabel={`${plainDate(d.day)}: ${format(d.value)}`}>
              {has && showValues ? <Text style={styles.val} numberOfLines={1}>{format(d.value)}</Text> : null}
              <View style={{ width: '70%', height: h, borderTopLeftRadius: 6, borderTopRightRadius: 6, backgroundColor: has ? color : colors.border }} />
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', gap }}>
        {data.map((d, i) => (
          <Text key={d.day} style={[styles.day, { flex: 1 }]} numberOfLines={1}>{i % labelEvery === 0 ? plainDate(d.day) : ''}</Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  val: { fontSize: 10, color: colors.muted, marginBottom: 3 },
  day: { fontSize: 10, color: colors.muted, textAlign: 'center' },
});
