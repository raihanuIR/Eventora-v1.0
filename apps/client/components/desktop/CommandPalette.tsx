import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { EventSummary } from '@eventora/shared';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { formatDate } from '../../lib/format';
import { colors, desk, radius, shadow } from '../../lib/theme';
import { Icon, IconName } from '../Icon';
import { EXTRA_PAGES, navFor } from './nav';

type Entry = { key: string; group: string; label: string; sub?: string; icon: IconName; run: () => void };

/** Ctrl+K: jump to any page or event, or run an action. */
export function CommandPalette({ open, onClose, onOpenShortcuts }: { open: boolean; onClose: () => void; onOpenShortcuts?: () => void }) {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const [q, setQ] = useState('');
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [sel, setSel] = useState(0);
  const inputRef = useRef<any>(null);

  useEffect(() => {
    if (!open) return;
    setQ(''); setSel(0);
    api.events().then(setEvents).catch(() => {});
    setTimeout(() => inputRef.current?.focus(), 50);
  }, [open]);

  const entries = useMemo<Entry[]>(() => {
    const go = (to: string) => () => { onClose(); router.navigate(to as any); };
    const pages: Entry[] = [...navFor(user?.role ?? null).flatMap((s) => s.items), ...EXTRA_PAGES].map((i) => ({
      key: `p:${i.to}`, group: 'Go to', label: i.label, sub: i.hint, icon: i.icon, run: go(i.to),
    }));
    const evs: Entry[] = events.map((e) => ({
      key: `e:${e.event_id}`, group: 'Events', label: e.title, sub: `${formatDate(e.event_date)} · ${e.venue.name}`, icon: 'calendar', run: go(`/events/${e.event_id}`),
    }));
    const actions: Entry[] = [
      {
        key: 'a:print',
        group: 'Actions',
        label: 'Print current view',
        sub: 'Ctrl+P',
        icon: 'printer',
        run: () => {
          onClose();
          const ev = new CustomEvent('eventora:print', { cancelable: true });
          if (window.dispatchEvent(ev)) window.print();
        },
      },
      ...(onOpenShortcuts
        ? [{ key: 'a:keys', group: 'Actions', label: 'Keyboard shortcuts', sub: 'Ctrl+/', icon: 'command' as const, run: () => { onClose(); onOpenShortcuts(); } }]
        : []),
      user
        ? { key: 'a:out', group: 'Actions', label: 'Sign out', icon: 'log-out', run: async () => { onClose(); await signOut(); router.replace('/'); } }
        : { key: 'a:in', group: 'Actions', label: 'Sign in', icon: 'log-in', run: go('/login') },
    ];
    const all = [...pages, ...evs, ...actions];
    const needle = q.trim().toLowerCase();
    return needle ? all.filter((e) => `${e.label} ${e.sub ?? ''}`.toLowerCase().includes(needle)) : all;
  }, [q, events, user]);

  useEffect(() => { setSel(0); }, [q]);

  const onKey = (e: any) => {
    const k = e.nativeEvent.key;
    if (k === 'ArrowDown') { e.preventDefault?.(); setSel((s) => Math.min(entries.length - 1, s + 1)); }
    else if (k === 'ArrowUp') { e.preventDefault?.(); setSel((s) => Math.max(0, s - 1)); }
    else if (k === 'Enter') entries[sel]?.run();
    else if (k === 'Escape') onClose();
  };

  let lastGroup = '';
  return (
    <Modal transparent visible={open} animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.panel} onPress={() => {}}>
          <View style={styles.inputRow}>
            <Icon name="search" size={18} color={colors.muted} />
            <TextInput ref={inputRef} value={q} onChangeText={setQ} onKeyPress={onKey} placeholder="Search events, pages and actions…" placeholderTextColor="#98a2b3" style={styles.input} />
            <View style={styles.esc}><Text style={styles.escText}>Esc</Text></View>
          </View>
          <View style={{ maxHeight: 380, overflow: 'scroll' as any }}>
            {entries.length === 0 && <Text style={styles.none}>No results for "{q}"</Text>}
            {entries.slice(0, 40).map((e, i) => {
              const head = e.group !== lastGroup ? (lastGroup = e.group) : null;
              return (
                <React.Fragment key={e.key}>
                  {head ? <Text style={styles.group}>{head}</Text> : null}
                  <Pressable onPress={e.run} onHoverIn={() => setSel(i)} style={[styles.item, i === sel && styles.itemActive]}>
                    <Icon name={e.icon} size={16} color={i === sel ? colors.primary : colors.muted} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label} numberOfLines={1}>{e.label}</Text>
                      {e.sub ? <Text style={styles.sub} numberOfLines={1}>{e.sub}</Text> : null}
                    </View>
                    {i === sel && <Text style={styles.enter}>Enter ↵</Text>}
                  </Pressable>
                </React.Fragment>
              );
            })}
          </View>
          <View style={styles.footer}>
            <Text style={styles.foot}>↑↓ navigate</Text><Text style={styles.foot}>↵ open</Text><Text style={styles.foot}>Esc close</Text>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(11,16,32,0.5)', alignItems: 'center', paddingTop: 90 },
  panel: { width: 600, maxWidth: '92%', backgroundColor: desk.pane, borderRadius: radius.lg, borderWidth: 1, borderColor: desk.line, overflow: 'hidden', ...shadow.lift },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, height: 52, borderBottomWidth: 1, borderBottomColor: desk.line },
  input: { flex: 1, fontSize: 15, color: colors.text, ...({ outlineStyle: 'none' } as any) },
  esc: { borderWidth: 1, borderColor: desk.line, borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2 },
  escText: { fontSize: 11, color: colors.muted, fontWeight: '700' },
  group: { fontSize: 11, fontWeight: '800', color: colors.muted, letterSpacing: 0.8, textTransform: 'uppercase', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 9 },
  itemActive: { backgroundColor: colors.primarySoft },
  label: { fontSize: 14, fontWeight: '700', color: colors.text },
  sub: { fontSize: 12, color: colors.muted },
  enter: { fontSize: 11, color: colors.primary, fontWeight: '700' },
  none: { padding: 24, textAlign: 'center', color: colors.muted },
  footer: { flexDirection: 'row', gap: 16, paddingHorizontal: 16, paddingVertical: 9, borderTopWidth: 1, borderTopColor: desk.line, backgroundColor: desk.workspace },
  foot: { fontSize: 11, color: colors.muted },
});
