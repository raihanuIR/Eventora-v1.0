import React, { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors as lightColors, darkTheme, font, radius } from '../lib/theme';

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

/** Today's events for this gate. One event shows as a card, several as tappable chips. */
export function EventPicker({ events, selected, onSelect }: { events: GateEvent[]; selected: number | null; onSelect: (id: number) => void }) {
  if (events.length === 1) {
    const e = events[0];
    return (
      <View style={styles.eventCard}>
        <View style={{ flex: 1 }}>
          <Text style={styles.eventTitle} numberOfLines={1}>{e.title}</Text>
          <Text style={styles.eventMeta}>{e.start_time.slice(0, 5)} · {e.venue_name}</Text>
        </View>
        {e.live ? <View style={styles.liveChip}><Text style={styles.liveText}>LIVE</Text></View> : null}
      </View>
    );
  }
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {events.map((e) => {
        const on = e.event_id === selected;
        return (
          <Pressable key={e.event_id} onPress={() => onSelect(e.event_id)} style={[styles.chip, on && styles.chipOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
            <Text style={[styles.chipTitle, on && { color: '#fff' }]} numberOfLines={1}>{e.title}</Text>
            <Text style={[styles.chipMeta, on && { color: 'rgba(255,255,255,0.8)' }]}>{e.start_time.slice(0, 5)}{e.live ? ' · LIVE' : ''}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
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
  chip: { maxWidth: 220, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, paddingVertical: 10 },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipTitle: { fontSize: 14, fontWeight: '600', color: colors.text },
  chipMeta: { fontSize: 12, color: colors.muted, marginTop: 2 },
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
