import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors as lightColors, darkTheme, font, radius } from '../lib/theme';
import { formatDate, formatTime } from '../lib/format';

const colors = { ...lightColors, ...darkTheme };
import type { ScanKind } from '../lib/scanFeedback';
import type { GateEvent, GateScan, ScanOutcome } from '../hooks/useGate';
import { Icon, IconName } from './Icon';

/** One look per result. Colour is never the only cue: every kind also has its own icon and its own big word. */
export const KIND: Record<ScanKind, { bg: string; icon: IconName; label: string }> = {
  VALID: { bg: '#12a150', icon: 'check-circle', label: 'Let them in' },
  ALREADY_USED: { bg: '#d97706', icon: 'alert-triangle', label: 'Do not admit twice' },
  WRONG_EVENT: { bg: '#dc2626', icon: 'alert-octagon', label: 'Send to the right gate' },
  INVALID: { bg: '#dc2626', icon: 'x-circle', label: 'Do not admit' },
  PENDING: { bg: '#475569', icon: 'clock', label: 'Check again when online' },
};

export const clock = (d: Date | string) =>
  new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** Full-screen answer for the gate: readable at arm's length, tap to dismiss, otherwise gone after 2 seconds. */
export function ScanOverlay({ outcome, onClose, ms = 2000 }: { outcome: ScanOutcome | null; onClose: () => void; ms?: number }) {
  useEffect(() => {
    if (!outcome) return;
    const t = setTimeout(onClose, ms);
    return () => clearTimeout(t);
  }, [outcome, onClose, ms]);
  if (!outcome) return null;
  const k = KIND[outcome.kind];
  return (
    <Pressable onPress={onClose} style={[styles.overlay, { backgroundColor: k.bg }]} accessibilityRole="alert" accessibilityLabel={`${outcome.title}. ${outcome.subtitle ?? ''}`}>
      <Icon name={k.icon} size={96} color="#fff" />
      <Text style={styles.bigWord} adjustsFontSizeToFit numberOfLines={2}>{outcome.title}</Text>
      {outcome.subtitle ? <Text style={styles.sub} adjustsFontSizeToFit numberOfLines={3}>{outcome.subtitle}</Text> : null}
      {outcome.detail ? <Text style={styles.detail} adjustsFontSizeToFit numberOfLines={2}>{outcome.detail}</Text> : null}
      <Text style={styles.hint}>{k.label} · tap to continue</Text>
    </Pressable>
  );
}

/** Slim bar shown while the connection is down. */
export function OfflineBar({ pending }: { pending: number }) {
  return (
    <View style={styles.offline} accessibilityRole="alert">
      <Icon name="wifi-off" size={16} color="#fff" />
      <Text style={styles.offlineText}>
        Offline. Scans are saved and will be checked when you are back online{pending ? ` (${pending} waiting)` : ''}.
      </Text>
    </View>
  );
}

const when = (e: GateEvent) => `${e.open ? 'Today' : formatDate(e.event_date)} · ${formatTime(e.start_time)} · ${e.venue_name}`;

/** The event this gate is working, always visible; press it to choose from today's and upcoming events. */
export function EventPicker({ events, selected, onSelect }: { events: GateEvent[]; selected: number | null; onSelect: (id: number) => void }) {
  const [choosing, setChoosing] = useState(false);
  const current = events.find((e) => e.event_id === selected) ?? null;
  const groups = [
    { title: 'Today', list: events.filter((e) => e.open) },
    { title: 'Upcoming', list: events.filter((e) => !e.open) },
  ].filter((g) => g.list.length);
  const choose = (id: number) => { onSelect(id); setChoosing(false); };

  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.fieldLabel}>Event</Text>
      <Pressable
        onPress={() => setChoosing(true)}
        style={({ pressed }) => [styles.eventCard, pressed && { opacity: 0.85 }]}
        accessibilityRole="button"
        accessibilityLabel={current ? `Event: ${current.title}. Change event` : 'Choose an event'}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.eventTitle} numberOfLines={2}>{current?.title ?? 'Choose an event'}</Text>
          {current ? <Text style={styles.eventMeta} numberOfLines={2}>{when(current)}</Text> : null}
        </View>
        {current?.live ? <View style={styles.liveChip}><Text style={styles.liveText}>LIVE</Text></View> : null}
        <View style={styles.change}>
          <Text style={styles.changeText}>Change</Text>
          <Icon name="chevron-down" size={16} color={colors.text} />
        </View>
      </Pressable>

      <Modal visible={choosing} transparent animationType="fade" onRequestClose={() => setChoosing(false)}>
        <Pressable style={styles.backdrop} onPress={() => setChoosing(false)} accessibilityLabel="Close event list">
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <View style={styles.sheetHead}>
              <Text accessibilityRole="header" style={styles.sheetTitle}>Choose an event</Text>
              <Pressable onPress={() => setChoosing(false)} hitSlop={10} style={styles.mute} accessibilityRole="button" accessibilityLabel="Close">
                <Icon name="x" size={20} color={colors.textSoft} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 4 }}>
              {groups.map((g) => (
                <View key={g.title} style={{ gap: 8 }}>
                  <Text style={styles.group}>{g.title}</Text>
                  {g.list.map((e) => {
                    const on = e.event_id === selected;
                    return (
                      <Pressable key={e.event_id} onPress={() => choose(e.event_id)} style={[styles.option, on && styles.optionOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.eventTitle} numberOfLines={2}>{e.title}</Text>
                          <Text style={styles.eventMeta} numberOfLines={2}>{when(e)}</Text>
                        </View>
                        {e.live ? <View style={styles.liveChip}><Text style={styles.liveText}>LIVE</Text></View> : null}
                        {on ? <Icon name="check" size={20} color={colors.success} /> : null}
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

/** Shown in place of scanning when the selected event is on another day. */
export function ClosedNotice({ event }: { event: GateEvent }) {
  return (
    <View style={styles.closed} accessibilityRole="alert">
      <Icon name="lock" size={28} color={colors.muted} />
      <Text style={styles.closedTitle}>Check-in opens {formatDate(event.event_date)}</Text>
      <Text style={styles.closedText}>You can look at the seat map and counts now. To scan tickets, choose an event that is on today.</Text>
    </View>
  );
}

/** "Checked in 12 / 114" with a progress bar. */
export function LiveCount({ stats }: { stats: { sold: number; checked_in: number } | null }) {
  const sold = stats?.sold ?? 0;
  const done = stats?.checked_in ?? 0;
  const pct = sold ? Math.min(100, Math.round((done / sold) * 100)) : 0;
  return (
    <View style={styles.count}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Text style={styles.countLabel}>Checked in</Text>
        <Text style={styles.countNums}><Text style={styles.countBig}>{stats ? done : '–'}</Text> / {stats ? sold : '–'}</Text>
      </View>
      <View style={styles.bar}><View style={[styles.barFill, { width: `${pct}%` }]} /></View>
    </View>
  );
}

/** The latest check-ins for the chosen event (from the server, so every gate sees the same list). */
export function RecentScans({ scans, empty = 'No one checked in yet.' }: { scans: GateScan[]; empty?: string }) {
  if (scans.length === 0) return <Text style={styles.muted}>{empty}</Text>;
  return (
    <View>
      {scans.map((s) => (
        <View key={s.ticket_id} style={styles.row}>
          <Icon name="check-circle" size={18} color={colors.success} />
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle} numberOfLines={1}>{s.holder}</Text>
            <Text style={styles.rowSub} numberOfLines={1}>{s.seat} · {s.seat_type}</Text>
          </View>
          <Text style={styles.rowTime}>{clock(s.used_at)}</Text>
        </View>
      ))}
    </View>
  );
}

/** Small mute/unmute button (sound and vibration). */
export function MuteButton({ muted, onPress, light = false }: { muted: boolean; onPress: () => void; light?: boolean }) {
  return (
    <Pressable onPress={onPress} hitSlop={10} accessibilityRole="button" accessibilityLabel={muted ? 'Turn scan sounds on' : 'Mute scan sounds'} style={[styles.mute, light && { backgroundColor: 'rgba(255,255,255,0.16)' }]}>
      <Icon name={muted ? 'volume-x' : 'volume-2'} size={20} color={light ? '#fff' : colors.textSoft} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill as object, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 28, zIndex: 50 },
  bigWord: { color: '#fff', fontSize: 72, fontFamily: font.display, letterSpacing: -1, textAlign: 'center', alignSelf: 'stretch' },
  sub: { color: '#fff', fontSize: 22, fontWeight: '600', textAlign: 'center', alignSelf: 'stretch' },
  detail: { color: 'rgba(255,255,255,0.92)', fontSize: 17, textAlign: 'center', alignSelf: 'stretch' },
  hint: { marginTop: 22, color: 'rgba(255,255,255,0.85)', fontSize: 14, textAlign: 'center' },
  offline: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#b45309', paddingHorizontal: 14, paddingVertical: 10 },
  offlineText: { flex: 1, color: '#fff', fontSize: 13, fontWeight: '600' },
  eventCard: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 14 },
  eventTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  eventMeta: { fontSize: 13, color: colors.muted, marginTop: 2 },
  liveChip: { backgroundColor: colors.dangerSoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  liveText: { color: colors.danger, fontSize: 11, fontWeight: '600', letterSpacing: 0.6 },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: colors.muted },
  change: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36, paddingHorizontal: 10, borderRadius: radius.sm, backgroundColor: colors.surfaceAlt },
  changeText: { fontSize: 13, fontWeight: '600', color: colors.text },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  sheet: { width: '100%', maxWidth: 520, maxHeight: '85%', backgroundColor: colors.bg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 16, gap: 12 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  sheetTitle: { fontSize: 20, fontWeight: '700', color: colors.text },
  group: { fontSize: 13, fontWeight: '600', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 6 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, paddingVertical: 10 },
  optionOn: { borderColor: colors.success, borderWidth: 2 },
  closed: { alignItems: 'center', gap: 8, padding: 22, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  closedTitle: { fontSize: 20, fontWeight: '700', color: colors.text, textAlign: 'center' },
  closedText: { fontSize: 14, lineHeight: 21, color: colors.muted, textAlign: 'center', maxWidth: 420 },
  count: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 10 },
  countLabel: { fontSize: 13, fontWeight: '500', color: colors.muted },
  countNums: { fontSize: 16, color: colors.muted },
  countBig: { fontSize: 64, fontFamily: font.display, color: colors.text, lineHeight: 68 },
  bar: { height: 8, borderRadius: 4, backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4, backgroundColor: colors.success },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border },
  rowTitle: { fontSize: 14, fontWeight: '600', color: colors.text },
  rowSub: { fontSize: 12, color: colors.muted },
  rowTime: { fontSize: 12, color: colors.muted },
  muted: { color: colors.muted, fontSize: 14 },
  mute: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
});
