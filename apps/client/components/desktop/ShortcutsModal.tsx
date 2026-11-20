import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../../lib/auth';
import { colors, desk, radius, shadow } from '../../lib/theme';
import { Icon } from '../Icon';

export function ShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const groups = [
    {
      title: 'Global',
      items: [
        { keys: 'Ctrl + K', label: 'Open Command Palette' },
        { keys: 'Ctrl + B', label: 'Collapse / expand sidebar' },
        { keys: 'Ctrl + P', label: 'Print current ticket or page' },
        { keys: 'Ctrl + /', label: 'Show keyboard shortcuts' },
      ],
    },
    {
      title: 'Quick navigation',
      items: [
        { keys: 'Ctrl + 1', label: 'Browse events' },
        { keys: 'Ctrl + 2', label: 'Venues' },
        { keys: 'Ctrl + 3', label: isAdmin ? 'Admin overview' : 'My tickets' },
        { keys: 'Ctrl + 4', label: isAdmin ? 'Bookings' : 'Orders' },
      ],
    },
  ];
  return (
    <Modal transparent visible={open} animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.panel} onPress={() => {}}>
          <View style={styles.head}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Icon name="command" size={18} color={colors.primary} />
              <Text style={styles.title}>Keyboard shortcuts</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8} style={styles.close}>
              <Icon name="x" size={16} color={colors.muted} />
            </Pressable>
          </View>
          <View style={styles.body}>
            {groups.map((g) => (
              <View key={g.title} style={{ gap: 8 }}>
                <Text style={styles.group}>{g.title}</Text>
                {g.items.map((i) => (
                  <View key={i.keys} style={styles.row}>
                    <Text style={styles.label}>{i.label}</Text>
                    <View style={styles.kbd}>
                      <Text style={styles.kbdText}>{i.keys}</Text>
                    </View>
                  </View>
                ))}
              </View>
            ))}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(11,16,32,0.5)', alignItems: 'center', justifyContent: 'center' },
  panel: { width: 480, maxWidth: '92%', backgroundColor: desk.pane, borderRadius: radius.lg, borderWidth: 1, borderColor: desk.line, overflow: 'hidden', ...shadow.lift },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: desk.line },
  title: { fontSize: 15, fontWeight: '800', color: colors.text },
  close: { padding: 4, borderRadius: 6 },
  body: { padding: 18, gap: 18 },
  group: { fontSize: 11, fontWeight: '800', color: colors.muted, letterSpacing: 0.8, textTransform: 'uppercase' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { fontSize: 13, color: colors.textSoft, fontWeight: '600' },
  kbd: { backgroundColor: desk.workspace, borderWidth: 1, borderColor: desk.line, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  kbdText: { fontSize: 11, fontWeight: '700', color: colors.text },
});
