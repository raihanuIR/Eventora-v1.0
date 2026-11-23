import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../lib/theme';
import { Icon } from './Icon';
import { Input } from './ui';

type Kind = 'date' | 'time';

/** Local date as YYYY-MM-DD (never shifted by the time zone). */
export const toYmd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const todayYmd = () => toYmd(new Date());

function parse(kind: Kind, value: string): Date {
  const now = new Date();
  if (kind === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value)) { const [y, m, d] = value.split('-').map(Number); return new Date(y, m - 1, d); }
  if (kind === 'time' && /^\d{2}:\d{2}$/.test(value)) { const [h, mi] = value.split(':').map(Number); now.setHours(h, mi, 0, 0); }
  return now;
}

/**
 * A real date or time picker: the browser's own control on the web and in the Windows app, the system picker on a phone.
 * Past dates are blocked with `min`. An older phone build without the picker module falls back to typing the value.
 */
export function DateTimeField({ kind, label, value, onChange, min, error }: {
  kind: Kind; label: string; value: string; onChange: (v: string) => void; min?: string; error?: string | null;
}) {
  const [open, setOpen] = useState(false);

  if (Platform.OS === 'web') {
    return (
      <View style={{ gap: 6 }}>
        <Text style={styles.label}>{label}</Text>
        <View style={[styles.box, !!error && { borderColor: colors.danger }]}>
          <Icon name={kind === 'date' ? 'calendar' : 'clock'} size={18} color={colors.muted} />
          {React.createElement('input', {
            type: kind, value, min: kind === 'date' ? min : undefined, required: true,
            onChange: (e: any) => onChange(String(e.target.value)),
            'aria-label': label, 'aria-invalid': !!error,
            style: { flex: 1, border: 0, outline: 'none', background: 'transparent', fontSize: 15, padding: '12px 0', fontFamily: 'inherit', color: colors.text },
          })}
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
    );
  }

  let Picker: any = null;
  try { Picker = require('@react-native-community/datetimepicker').default; } catch { /* module missing in an older build */ }
  if (!Picker) {
    return <Input label={label} icon={kind === 'date' ? 'calendar' : 'clock'} placeholder={kind === 'date' ? 'YYYY-MM-DD' : 'HH:MM (24h)'} value={value} onChangeText={onChange} />;
  }
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <Pressable onPress={() => setOpen(true)} style={[styles.box, { paddingVertical: 13 }, !!error && { borderColor: colors.danger }]} accessibilityRole="button" accessibilityLabel={`${label}: ${value || 'not set'}`}>
        <Icon name={kind === 'date' ? 'calendar' : 'clock'} size={18} color={colors.muted} />
        <Text style={[styles.value, !value && { color: colors.muted }]}>{value || (kind === 'date' ? 'Choose a date' : 'Choose a time')}</Text>
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {open && (
        <Picker
          value={parse(kind, value)}
          mode={kind}
          is24Hour
          minimumDate={kind === 'date' && min ? parse('date', min) : undefined}
          onChange={(_e: any, d?: Date) => {
            setOpen(false); // Android closes the dialog on both OK and Cancel; only OK sends a date
            if (d && _e?.type !== 'dismissed') onChange(kind === 'date' ? toYmd(d) : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.textSoft, fontWeight: '500', fontSize: 13 },
  box: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.border },
  value: { flex: 1, fontSize: 15, color: colors.text },
  error: { color: colors.danger, fontSize: 12 },
});
