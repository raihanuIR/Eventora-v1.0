import React, { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { colors as lightColors, darkTheme, radius } from '../lib/theme';
import { useGateMap, type DoorState, type GateSeat } from '../hooks/useGateMap';
import { layoutSeats, STAGE_H, stageLabelFor } from './SeatMap';
import { clock } from './GateParts';
import { Icon } from './Icon';
import { Skeleton } from './ui';

const colors = { ...lightColors, ...darkTheme };
const SEAT = 28;
const FONT = 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif';

/** Checked in carries a tick as well as a colour, so the two sold states differ without colour vision. */
const LOOK: Record<DoorState, { fill: string; label: string }> = {
  IN: { fill: '#12a150', label: 'Checked in' },
  EXPECTED: { fill: lightColors.gold, label: 'Not here yet' },
  EMPTY: { fill: colors.surfaceAlt, label: 'Not sold' },
};

/** The room as the door sees it: who has come in, seat by seat, updating as any gate scans. */
export function CheckInMap({ eventId, onChange }: { eventId: number | null; onChange?: () => void }) {
  const { map, stale, fresh } = useGateMap(eventId, onChange);
  const [box, setBox] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [picked, setPicked] = useState<number | null>(null);

  const seats = map?.seats;
  const layout = useMemo(
    () => (seats
      ? layoutSeats<GateSeat>(seats, Math.max(0, Math.min(1, Number(map?.seat_curve ?? 0))), SEAT, (section, list) => {
        const sold = list.filter((s) => s.state !== 'EMPTY').length;
        return `${section}  ·  ${sold ? `${list.filter((s) => s.state === 'IN').length} of ${sold} in` : 'none sold'}`;
      })
      : null),
    [seats, map?.seat_curve],
  );

  const counts = useMemo(() => {
    const c: Record<DoorState, number> = { IN: 0, EXPECTED: 0, EMPTY: 0 };
    seats?.forEach((s) => { c[s.state] += 1; });
    return c;
  }, [seats]);

  if (eventId == null) return null;
  // the whole room fits the width at 100%; zoom in from there
  const scale = layout && box ? Math.min(1, (box - 20) / layout.width) * zoom : 0;
  const seat = seats?.find((s) => s.event_seat_id === picked) ?? null;
  const sw = layout?.width ?? 0;

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={styles.title}>Seat map</Text>
        <View style={styles.zoom}>
          <ZoomButton label="Zoom out" icon="minus" onPress={() => setZoom((z) => Math.max(1, z - 0.5))} />
          <ZoomButton label="Zoom in" icon="plus" onPress={() => setZoom((z) => Math.min(4, z + 0.5))} />
        </View>
      </View>

      <View style={styles.legend}>
        {(Object.keys(LOOK) as DoorState[]).map((k) => (
          <View key={k} style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: LOOK[k].fill }]}>{k === 'IN' ? <Icon name="check" size={10} color="#fff" /> : null}</View>
            <Text style={styles.legendText}>{LOOK[k].label}{seats ? ` ${counts[k]}` : ''}</Text>
          </View>
        ))}
      </View>

      {stale ? <Text style={styles.stale} accessibilityRole="alert">Not updating right now. Trying again.</Text> : null}

      <View onLayout={(e) => setBox(Math.round(e.nativeEvent.layout.width))} style={styles.room}>
        {!layout ? (stale ? null : <Skeleton height={220} />) : layout.items.length === 0 ? (
          <Text style={styles.muted}>This event has no seats.</Text>
        ) : (
          <ScrollView horizontal nestedScrollEnabled contentContainerStyle={{ minWidth: '100%', justifyContent: 'center' }}>
            <Svg width={sw * scale} height={layout.height * scale} viewBox={`0 0 ${sw} ${layout.height}`}>
              <Path d={`M${sw * 0.2} ${STAGE_H - 4} L${sw * 0.26} 8 L${sw * 0.74} 8 L${sw * 0.8} ${STAGE_H - 4} Z`} fill={colors.border} />
              <SvgText x={sw / 2} y={STAGE_H / 2 + 8} fontFamily={FONT} fontSize={11} fontWeight="bold" fill={colors.text} textAnchor="middle" letterSpacing={3}>{stageLabelFor(map?.category)}</SvgText>
              {layout.labels.map((l, i) => (
                <SvgText key={i} x={l.x} y={l.y} fontFamily={FONT} fill={l.bold ? colors.text : colors.muted} fontSize={l.bold ? 13 : 11} fontWeight={l.bold ? 'bold' : 'normal'}>{l.text}</SvgText>
              ))}
              {layout.items.map(({ seat: s, x, y }) => {
                const c = SEAT / 2;
                const ring = fresh.has(s.event_seat_id) ? '#fff' : picked === s.event_seat_id ? lightColors.primary : null;
                return (
                  <G
                    key={s.event_seat_id}
                    onPress={() => setPicked(s.event_seat_id)}
                    {...((Platform.OS === 'web' ? { onMouseEnter: () => setPicked(s.event_seat_id) } : {}) as any)}
                  >
                    <Rect x={x} y={y} width={SEAT} height={SEAT} rx={8} fill={LOOK[s.state].fill} />
                    {s.state === 'IN'
                      ? <Path d={`M${x + SEAT * 0.29} ${y + SEAT * 0.52} l${SEAT * 0.16} ${SEAT * 0.16} l${SEAT * 0.28} ${-SEAT * 0.32}`} stroke="#fff" strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                      : <SvgText x={x + c} y={y + c + 4} fontFamily={FONT} fontSize={11} fontWeight="bold" fill={s.state === 'EXPECTED' ? lightColors.ink : colors.muted} textAnchor="middle">{s.seat_number}</SvgText>}
                    {ring ? <Rect x={x - 3} y={y - 3} width={SEAT + 6} height={SEAT + 6} rx={11} fill="none" stroke={ring} strokeWidth={3} /> : null}
                  </G>
                );
              })}
            </Svg>
          </ScrollView>
        )}
      </View>

      <Text style={styles.detail}>
        {seat
          ? `${seat.section} · Row ${seat.row_label} · Seat ${seat.seat_number}: ${LOOK[seat.state].label.toLowerCase()}${seat.used_at ? ` (${clock(seat.used_at)})` : ''}`
          : Platform.OS === 'web' ? 'Point at a seat to see its details.' : 'Tap a seat to see its details.'}
      </Text>
    </View>
  );
}

function ZoomButton({ label, icon, onPress }: { label: string; icon: 'plus' | 'minus'; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.zoomBtn, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={label}>
      <Icon name={icon} size={18} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { fontSize: 17, fontWeight: '700', color: colors.text },
  zoom: { flexDirection: 'row', gap: 8 },
  zoomBtn: { width: 40, height: 40, borderRadius: radius.sm, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 14, height: 14, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  legendText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  stale: { color: lightColors.gold, fontSize: 13, fontWeight: '600' },
  room: { minHeight: 80, justifyContent: 'center' },
  muted: { color: colors.muted, fontSize: 14, textAlign: 'center' },
  detail: { color: colors.muted, fontSize: 13, minHeight: 18 },
});
