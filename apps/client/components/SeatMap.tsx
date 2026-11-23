import React, { useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import type { EventSeat } from '@eventora/shared';
import { formatMoney } from '../lib/format';
import { colors, radius, seatState, tierColorFor } from '../lib/theme';
import { Icon } from './Icon';

const SEAT = 28;
const GAP = 6;
const STEP = SEAT + GAP;
const LABEL_W = 34;
const SECTION_GAP = 34;
const PAD = 8;
const AISLE = 18;

interface Props {
  seats: EventSeat[];
  selected: Set<number>;
  onToggle: (seat: EventSeat) => void;
  height?: number;
}

/**
 * SVG seat map shared by Android, web and the Windows app.
 * Available seats are coloured by tier, held seats are amber, booked seats grey, yours dark with a tick.
 */
export function SeatMap({ seats, selected, onToggle, height = 460 }: Props) {
  const [zoom, setZoom] = useState(1);
  const [hover, setHover] = useState<EventSeat | null>(null);
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null);
  const stageRef = useRef<any>(null);

  const layout = useMemo(() => {
    const items: { seat: EventSeat; x: number; y: number }[] = [];
    const labels: { text: string; x: number; y: number; bold?: boolean }[] = [];
    const bySection = new Map<string, Map<string, EventSeat[]>>();
    for (const s of seats) {
      if (!bySection.has(s.section)) bySection.set(s.section, new Map());
      const rows = bySection.get(s.section)!;
      if (!rows.has(s.row_label)) rows.set(s.row_label, []);
      rows.get(s.row_label)!.push(s);
    }
    let y = PAD + 4;
    let maxW = 0;
    // priciest sections first, so the best seats sit nearest the stage
    const price = (rows: Map<string, EventSeat[]>) => Number([...rows.values()][0]?.[0]?.price ?? 0);
    const ordered = [...bySection.entries()].sort((a, b) => price(b[1]) - price(a[1]));
    for (const [section, rows] of ordered) {
      const first = [...rows.values()][0]?.[0];
      labels.push({ text: `${section}${first ? `  ·  ${first.seat_type}` : ''}`, x: PAD, y: y + 12, bold: true });
      y += 22;
      for (const [row, list] of rows) {
        labels.push({ text: row, x: PAD + 4, y: y + SEAT * 0.68 });
        // aisles: any seat in the row may list the seat numbers after which a gap is drawn
        const gaps = new Set<number>(list.flatMap((s) => s.gap_after ?? []));
        let x = PAD + LABEL_W;
        list.sort((a, b) => a.seat_number - b.seat_number).forEach((seat) => {
          items.push({ seat, x, y });
          x += STEP + (gaps.has(seat.seat_number) ? AISLE : 0);
        });
        maxW = Math.max(maxW, x);
        y += STEP;
      }
      y += SECTION_GAP - 22;
    }
    return { items, labels, width: Math.max(maxW + PAD, 200), height: y + PAD };
  }, [seats]);

  const tiers = useMemo(() => {
    const m = new Map<string, number>();
    seats.forEach((s) => m.set(s.seat_type, Math.min(m.get(s.seat_type) ?? Infinity, Number(s.price))));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [seats]);

  const wheel = Platform.OS === 'web'
    ? { onWheel: (e: any) => { if (e.ctrlKey || e.metaKey) { e.preventDefault?.(); setZoom((z) => clamp(z + (e.deltaY < 0 ? 0.1 : -0.1))); } } }
    : {};

  return (
    <View>
      <View style={styles.toolbar}>
        <View style={styles.legend}>
          {tiers.map(([type, price]) => (
            <LegendItem key={type} color={tierColorFor(type)} label={`${type} · ${formatMoney(price)}`} />
          ))}
          <LegendItem color={seatState.SELECTED} label="Selected" />
          <LegendItem color={seatState.HELD} label="Held" mark="clock" />
          <LegendItem color={seatState.BOOKED} label="Taken" mark="x" />
        </View>
        <View style={styles.zoom}>
          <ZoomBtn label="−" onPress={() => setZoom((z) => clamp(z - 0.2))} />
          <Text style={styles.zoomText}>{Math.round(zoom * 100)}%</Text>
          <ZoomBtn label="+" onPress={() => setZoom((z) => clamp(z + 0.2))} />
        </View>
      </View>

      <View ref={stageRef} style={[styles.stage, { height }]} {...(wheel as any)}>
        {hover && tip ? (
          <View pointerEvents="none" style={[styles.tip, { left: Math.max(8, tip.x - 80), top: Math.max(4, tip.y - 66) }]}>
            <Text style={styles.tipTitle}>Row {hover.row_label}, seat {hover.seat_number}</Text>
            <Text style={styles.tipText}>{hover.section} · {hover.seat_type}</Text>
            <Text style={styles.tipText}>{formatMoney(hover.price)}{hover.status === 'AVAILABLE' ? '' : ` · ${hover.status === 'HELD' ? 'held' : 'taken'}`}</Text>
          </View>
        ) : null}
        <View style={styles.screenWrap}>
          <View style={styles.screenBar} />
          <Text style={styles.screenText}>STAGE / SCREEN</Text>
        </View>
        <ScrollView style={{ flex: 1 }} nestedScrollEnabled>
          <ScrollView horizontal nestedScrollEnabled contentContainerStyle={{ minWidth: '100%', justifyContent: 'center' }}>
          <Svg width={layout.width * zoom} height={layout.height * zoom} viewBox={`0 0 ${layout.width} ${layout.height}`}>
            {layout.labels.map((l, i) => (
              <SvgText key={i} x={l.x} y={l.y} fontFamily="system-ui, -apple-system, Segoe UI, Roboto, sans-serif" fill={l.bold ? colors.textSoft : colors.muted} fontSize={l.bold ? 12 : 11} fontWeight={l.bold ? 'bold' : 'normal'}>
                {l.text}
              </SvgText>
            ))}
            {layout.items.map(({ seat, x, y }) => {
              const isSel = selected.has(seat.event_seat_id);
              const fill = isSel ? seatState.SELECTED
                : seat.status === 'AVAILABLE' ? tierColorFor(seat.seat_type)
                : seat.status === 'HELD' ? seatState.HELD : seatState.BOOKED;
              const clickable = isSel || seat.status === 'AVAILABLE';
              const hoverProps = Platform.OS === 'web'
                ? { onMouseEnter: (e: any) => {
                    setHover(seat);
                    const r = e.currentTarget?.getBoundingClientRect?.(); const st = stageRef.current?.getBoundingClientRect?.();
                    if (r && st) setTip({ x: r.left - st.left + r.width / 2, y: r.top - st.top });
                  },
                  onMouseLeave: () => { setHover(null); setTip(null); }, style: { cursor: clickable ? 'pointer' : 'not-allowed' } }
                : {};
              return (
                <G key={seat.event_seat_id} onPress={() => clickable && onToggle(seat)} {...(hoverProps as any)}>
                  <Rect x={x} y={y} width={SEAT} height={SEAT} rx={8} fill={fill} opacity={clickable ? 1 : 0.9} />
                  {zoom >= 1 && !isSel && seat.status === 'AVAILABLE' && (
                    <SvgText x={x + SEAT / 2} y={y + SEAT / 2 + 4} fontSize={11} fontWeight="bold" fill="#fff" textAnchor="middle">{seat.seat_number}</SvgText>
                  )}
                  {isSel && (
                    <Path d={`M${x + 8} ${y + 14.5} l4.5 4.5 l8 -9`} stroke="#fff" strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                  )}
                  {seat.status === 'HELD' && !isSel && (
                    <>
                      <Circle cx={x + 14} cy={y + 14} r={6.5} stroke="#fff" strokeWidth={1.8} fill="none" />
                      <Path d={`M${x + 14} ${y + 10.5} v3.8 l2.6 1.6`} stroke="#fff" strokeWidth={1.8} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                    </>
                  )}
                  {seat.status === 'BOOKED' && !isSel && (
                    <Path d={`M${x + 9} ${y + 9} l10 10 M${x + 19} ${y + 9} l-10 10`} stroke="#fff" strokeWidth={2} strokeLinecap="round" />
                  )}
                </G>
              );
            })}
          </Svg>
          </ScrollView>
        </ScrollView>
      </View>

      <Text style={styles.hint}>
        {hover
          ? `Section ${hover.section} · Row ${hover.row_label} · Seat ${hover.seat_number} · ${hover.seat_type} · ${formatMoney(hover.price)} · ${hover.status.toLowerCase()}`
          : Platform.OS === 'web' ? 'Hover a seat for details. Ctrl + scroll to zoom.' : 'Tap a seat to select it. Scroll the map or use − / + to zoom.'}
      </Text>
    </View>
  );
}

const clamp = (z: number) => Math.min(2.5, Math.max(0.6, z));

function LegendItem({ color, label, mark }: { color: string; label: string; mark?: 'clock' | 'x' }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: color, alignItems: 'center', justifyContent: 'center' }]}>
        {mark ? <Icon name={mark} size={9} color="#fff" /> : null}
      </View>
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

function ZoomBtn({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ hovered }: any) => [styles.zoomBtn, hovered && { backgroundColor: colors.border }]}>
      <Text style={styles.zoomBtnText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, flex: 1 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 14, height: 14, borderRadius: 5 },
  legendText: { color: colors.textSoft, fontSize: 12, fontWeight: '600' },
  zoom: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  zoomText: { color: colors.muted, fontSize: 12, minWidth: 38, textAlign: 'center' },
  zoomBtn: { backgroundColor: colors.surfaceAlt, width: 32, height: 32, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  zoomBtnText: { color: colors.text, fontSize: 18, fontWeight: '700', lineHeight: 20 },
  stage: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 14, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  screenWrap: { alignItems: 'center', marginBottom: 10 },
  screenBar: { width: '55%', height: 6, borderRadius: 6, backgroundColor: colors.border },
  screenText: { color: colors.muted, fontSize: 10, letterSpacing: 3, marginTop: 6, fontWeight: '700' },
  tip: { position: 'absolute', zIndex: 20, width: 160, backgroundColor: colors.text, borderRadius: radius.md, paddingHorizontal: 10, paddingVertical: 7, gap: 1 },
  tipTitle: { color: '#fff', fontSize: 13, fontWeight: '600' },
  tipText: { color: 'rgba(255,255,255,0.8)', fontSize: 12 },
  hint: { color: colors.muted, fontSize: 12, marginTop: 10, minHeight: 16 },
});
