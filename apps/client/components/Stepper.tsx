import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../lib/theme';
import { useBreakpoint } from '../hooks/useBreakpoint';

const STEPS = ['Event', 'Seats', 'Checkout', 'Tickets'];

/** Booking progress. `current` is 1-4. */
export function Stepper({ current }: { current: 1 | 2 | 3 | 4 }) {
  const { isPhone } = useBreakpoint();
  return (
    <View style={styles.row}>
      {STEPS.map((label, i) => {
        const n = i + 1;
        const done = n < current || current === 4;
        const active = n === current && current !== 4;
        return (
          <React.Fragment key={label}>
            <View style={styles.step}>
              <View style={[styles.dot, (done || active) && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
                <Text style={[styles.dotText, (done || active) && { color: '#fff' }]}>{done ? '✓' : n}</Text>
              </View>
              {(!isPhone || active) && <Text style={[styles.label, (done || active) && { color: colors.text }]}>{label}</Text>}
            </View>
            {n < STEPS.length && <View style={[styles.line, done && { backgroundColor: colors.primary }]} />}
          </React.Fragment>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 18 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  dotText: { fontSize: 12, fontWeight: '700', color: colors.muted },
  label: { fontSize: 14, fontWeight: '700', color: colors.muted },
  line: { flex: 1, height: 2, backgroundColor: colors.border, minWidth: 12 },
});
