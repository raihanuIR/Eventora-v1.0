import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, shadow } from '../lib/theme';
import { Icon } from './Icon';

export interface PickerOption<T extends string> { value: T; label: string }

/**
 * A dropdown that behaves the same on the website, the desktop app and the phone. The button shows the current value;
 * pressing it opens a small list of choices above the page (so nothing can clip it), and picking one closes it.
 * Picking the current value does nothing.
 */
export function Dropdown<T extends string>({
  value, options, onSelect, disabled = false, label,
}: { value: T; options: PickerOption<T>[]; onSelect: (v: T) => void; disabled?: boolean; label: string }) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value)?.label ?? value;
  return (
    <>
      <Pressable
        onPress={() => !disabled && setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${current}`}
        accessibilityState={{ expanded: open, disabled }}
        style={[styles.button, disabled && { opacity: 0.6 }]}
      >
        <Text style={styles.buttonText}>{current}</Text>
        <Icon name="chevron-down" size={16} color={colors.muted} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel="Close list">
          <View style={styles.sheet} accessibilityRole="menu">
            <Text style={styles.sheetTitle}>{label}</Text>
            {options.map((o) => (
              <Pressable
                key={o.value}
                onPress={() => { setOpen(false); if (o.value !== value) onSelect(o.value); }}
                style={({ hovered }: any) => [styles.item, hovered && { backgroundColor: colors.surfaceAlt }]}
                accessibilityRole="menuitem"
                accessibilityState={{ selected: o.value === value }}
              >
                <Text style={[styles.itemText, o.value === value && { color: colors.primary, fontWeight: '600' }]}>{o.label}</Text>
                {o.value === value ? <Icon name="check" size={16} color={colors.primary} /> : null}
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minWidth: 130, height: 38, paddingHorizontal: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  buttonText: { fontSize: 14, fontWeight: '500', color: colors.text },
  backdrop: { flex: 1, backgroundColor: 'rgba(9,9,11,0.45)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  sheet: { width: '100%', maxWidth: 320, backgroundColor: colors.surface, borderRadius: radius.lg, paddingVertical: 8, ...shadow.lift },
  sheetTitle: { fontSize: 13, fontWeight: '600', color: colors.muted, paddingHorizontal: 16, paddingVertical: 8 },
  item: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 16, paddingVertical: 13 },
  itemText: { fontSize: 15, color: colors.text },
});
