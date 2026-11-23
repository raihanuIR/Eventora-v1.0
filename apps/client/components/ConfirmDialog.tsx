import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, shadow } from '../lib/theme';
import { Button } from './ui';

/** "Are you sure?" dialog. The action only happens when the person presses the confirm button. */
export function ConfirmDialog({
  visible, title, message, confirmLabel = 'Confirm', danger = false, busy = false, onConfirm, onCancel,
}: {
  visible: boolean; title: string; message?: string; confirmLabel?: string; danger?: boolean; busy?: boolean;
  onConfirm: () => void; onCancel: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={busy ? undefined : onCancel} accessibilityLabel="Close dialog">
        <Pressable style={styles.card} onPress={() => undefined} accessibilityRole="alert">
          <Text style={styles.title}>{title}</Text>
          {message ? <Text style={styles.message}>{message}</Text> : null}
          <View style={styles.actions}>
            <Button title="Cancel" variant="secondary" onPress={onCancel} disabled={busy} />
            <Button title={confirmLabel} variant={danger ? 'danger' : 'primary'} onPress={onConfirm} loading={busy} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(9,9,11,0.55)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 440, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 22, gap: 10, ...shadow.lift },
  title: { fontSize: 18, fontWeight: '600', color: colors.text },
  message: { fontSize: 15, lineHeight: 22, color: colors.textSoft },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 12, flexWrap: 'wrap' },
});
