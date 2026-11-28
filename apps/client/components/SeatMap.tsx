import React, { useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop, G, Text as SvgText } from 'react-native-svg';
import type { EventSeat } from '@eventora/shared';
import { formatMoney } from '../lib/format';
import { colors, font, radius, seatState, tierColorFor } from '../lib/theme';
import { Icon } from './Icon';

const GAP = 6;
const LABEL_W = 34;
const SECTION_GAP = 34;
const PAD = 8;
const AISLE = 18;
export const STAGE_H = 56;
const CURVE_PX = 18;

interface Props {
  seats: EventSeat[];
  selected: Set<number>;
  onToggle: (seat: EventSeat) => void;
  /** Tallest the map may be. The map is only as tall as its rows unless `fill` is set. */
  height?: number;
  fill?: boolean;
  /** 0 flat rows, 1 strongly curved toward the stage (venue setting) */
  curve?: number | null;
  /** "STAGE", "SCREEN" or "PITCH" */
  stageLabel?: string;
  /** seat tile size in px; 36 on phones so seats are easy to hit */
  seatSize?: number;
}

type Placeable = Pick<EventSeat, 'section' | 'row_label' | 'seat_number' | 'seat_type' | 'price' | 'gap_after'>;

/** Where every seat, row letter and section title goes. Shared with the gate's check-in map. */
export function layoutSeats<T extends Placeable>(seats: T[], bow: number, SEAT: number, title: (section: string, list: T[]) => string) {
  const STEP = SEAT + GAP;
  const items: { seat: T; x: number; y: number }[] = [];
  const labels: { text: string; x: number; y: number; bold?: boolean; end?: boolean }[] = [];
  const dots: { x: number; y: number; color: string }[] = [];
  const bySection = new Map<string, Map<string, T[]>>();
  for (const s of seats) {
    if (!bySection.has(s.section)) bySection.set(s.section, new Map());
    const rows = bySection.get(s.section)!;
    if (!rows.has(s.row_label)) rows.set(s.row_label, []);
    rows.get(s.row_label)!.push(s);
  }
  let y = STAGE_H + PAD + 12;
  let maxW = 0;
  const rowEnds: { text: string; y: number; list: T[] }[] = [];
  // priciest sections first, so the best seats sit nearest the stage
  const price = (rows: Map<string, T[]>) => Number([...rows.values()][0]?.[0]?.price ?? 0);
  const ordered = [...bySection.entries()].sort((a, b) => price(b[1]) - price(a[1]));
  for (const [section, rows] of ordered) {
    const first = [...rows.values()][0]?.[0];
    if (first) dots.push({ x: PAD + 5, y: y + 8, color: tierColorFor(first.seat_type) });
    labels.push({ text: title(section, [...rows.values()].flat()), x: PAD + 16, y: y + 12, bold: true });
    y += 24;
    for (const [row, list] of rows) {
      list.sort((a, b) => a.seat_number - b.seat_number);
      const gaps = new Set<number>(list.flatMap((s) => s.gap_after ?? []));
      const rowW = list.length * STEP + gaps.size * AISLE;
      const mid = (list.length - 1) / 2 || 1;
      let x = PAD + LABEL_W;
      list.forEach((seat, i) => {
        const t = (i - (list.length - 1) / 2) / mid;
        items.push({ seat, x, y: y + bow * CURVE_PX * t * t });
        x += STEP + (gaps.has(seat.seat_number) ? AISLE : 0);
      });
      labels.push({ text: row, x: PAD + 8, y: y + SEAT * 0.66 });
      rowEnds.push({ text: row, y: y + SEAT * 0.66, list });
      maxW = Math.max(maxW, x);
      y += STEP;
    }
    y += SECTION_GAP - 22 + bow * CURVE_PX;
  }
  const width = Math.max(maxW + LABEL_W + PAD, 240);
  // row letters on the right as well, so the far end of a long row is easy to read
  rowEnds.forEach((r) => labels.push({ text: r.text, x: maxW + 8, y: r.y }));
  return { items, labels, dots, width, height: y + PAD };
}

/** Wording for the stage by event category. */
export const stageLabelFor = (category?: string | null) => (category === 'Sports' ? 'PITCH' : category === 'Tech' ? 'SCREEN' : 'STAGE');

/**
 * SVG seat map shared by Android, web and the Windows app. Draws a real stage, aisles (`gap_after`), rows that bow toward
 * the stage (venue `seat_curve`) and a label per section with its price. Seat ids, locking and selection are untouched.
 * Available seats are coloured by tier, held amber with a clock, taken grey with a cross, yours ink with a tick.
 */
export function SeatMap({ seats, selected, onToggle, height = 640, fill = false, curve, stageLabel = 'STAGE', seatSize = 28 }: Props) {
  const SEAT = seatSize;
  const [zoom, setZoom] = useState(1);
  const [hover, setHover] = useState<EventSeat | null>(null);
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null);
  const stageRef = useRef<any>(null);
  const [box, setBox] = useState(0);
  const fitted = useRef(false);
  const bow = Math.max(0, Math.min(1, Number(curve ?? 0)));

  const layout = useMemo(
    () => layoutSeats(seats, bow, SEAT, (section, [first]) => `${section}  ·  ${first.seat_type}  ·  ${formatMoney(first.price)}`),
    [seats, bow, SEAT],
  );

  const tiers = useMemo(() => {
    const m = new Map<string, { price: number; total: number; free: number }>();
    seats.forEach((s) => {
      const t = m.get(s.seat_type) ?? { price: Infinity, total: 0, free: 0 };
      t.price = Math.min(t.price, Number(s.price)); t.total += 1; if (s.status === 'AVAILABLE') t.free += 1;
      m.set(s.seat_type, t);
    });
    return [...m.entries()].sort((a, b) => b[1].price - a[1].price);
  }, [seats]);

  const wheel = Platform.OS === 'web'
    ? { onWheel: (e: any) => { if (e.ctrlKey || e.metaKey) { e.preventDefault?.(); setZoom((z) => clamp(z + (e.deltaY < 0 ? 0.1 : -0.1))); } } }
    : {};

  // on a narrow screen start zoomed out so the whole row fits, but never below a 28 px seat; pan for the rest
  const fitZoom = box > 0 ? clamp(Math.max((box - 20) / layout.width, 28 / SEAT)) : 1;
  React.useEffect(() => { if (box > 0 && !fitted.current && layout.width > 240) { fitted.current = true; setZoom(Math.min(1, fitZoom)); } }, [box, fitZoom, layout.width]);

  // the card hugs the rows: no big empty area under the last row
  const contentH = layout.height * zoom + 28;
  const stageH = fill ? height : Math.max(280, Math.min(height, contentH));
  const select = (seat: EventSeat) => {
    if (Platform.OS !== 'web') {
      try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        require('expo-haptics').impactAsync?.('light');
      } catch { /* older app build without haptics */ }
    }
    onToggle(seat);
  };

  const sw = layout.width;
  return (
    <View>
      <View style={styles.toolbar}>
        <View style={styles.legend}>
          {tiers.map(([type, t]) => (
            <LegendItem
              key={type}
              color={tierColorFor(type)}
              label={`${type} · ${formatMoney(t.price)}`}
              note={t.free === 0 ? 'Sold out' : t.free / t.total < 0.15 ? `Only ${t.free} left` : undefined}
            />
          ))}
          <LegendItem color={seatState.SELECTED} label="Selected" mark="check" />
          <LegendItem color={seatState.HELD} label="Held" mark="clock" />
          <LegendItem color={seatState.BOOKED} label="Taken" mark="x" />
        </View>
        <View style={styles.zoom}>
          <ZoomBtn label="Fit" onPress={() => setZoom(Math.min(1, fitZoom))} />
          <ZoomBtn label="−" onPress={() => setZoom((z) => clamp(z - 0.2))} />
          <Text style={styles.zoomText}>{Math.round(zoom * 100)}%</Text>
          <ZoomBtn label="+" onPress={() => setZoom((z) => clamp(z + 0.2))} />
        </View>
      </View>

      <View ref={stageRef} onLayout={(e) => setBox(Math.round(e.nativeEvent.layout.width))} style={[styles.stage, { height: stageH }]} {...(wheel as any)}>
        {hover && tip ? (
          <View pointerEvents="none" style={[styles.tip, { left: Math.max(8, tip.x - 80), top: Math.max(4, tip.y - 66) }]}>
            <Text style={styles.tipTitle}>Row {hover.row_label}, seat {hover.seat_number}</Text>
            <Text style={styles.tipText}>{hover.section} · {hover.seat_type}</Text>
            <Text style={styles.tipText}>{formatMoney(hover.price)}{hover.status === 'AVAILABLE' ? '' : ` · ${hover.status === 'HELD' ? 'held' : 'taken'}`}</Text>
          </View>
        ) : null}
        <ScrollView style={{ flex: 1 }} nestedScrollEnabled>
          <ScrollView horizontal nestedScrollEnabled contentContainerStyle={{ minWidth: '100%', justifyContent: 'center' }}>
            <Svg width={sw * zoom} height={layout.height * zoom} viewBox={`0 0 ${sw} ${layout.height}`}>
              <Defs>
                <LinearGradient id="stage-glow" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={colors.primary} stopOpacity="0.28" />
                  <Stop offset="1" stopColor={colors.primary} stopOpacity="0" />
                </LinearGradient>
              </Defs>
              {/* the stage: a trapezoid, narrower at the back, with a soft glow in front of it */}
              <Rect x={sw * 0.2} y={STAGE_H - 4} width={sw * 0.6} height={26} fill="url(#stage-glow)" />
              <Path d={`M${sw * 0.2} ${STAGE_H - 4} L${sw * 0.26} 8 L${sw * 0.74} 8 L${sw * 0.8} ${STAGE_H - 4} Z`} fill={colors.ink} />
              <SvgText x={sw / 2} y={STAGE_H / 2 + 8} fontFamily="system-ui, -apple-system, Segoe UI, Roboto, sans-serif" fontSize={11} fontWeight="bold" fill="#fff" textAnchor="middle" letterSpacing={3}>{stageLabel}</SvgText>

              {layout.dots.map((d, i) => <Circle key={i} cx={d.x} cy={d.y} r={4} fill={d.color} />)}
              {layout.labels.map((l, i) => (
                <SvgText key={i} x={l.x} y={l.y} fontFamily="system-ui, -apple-system, Segoe UI, Roboto, sans-serif" fill={l.bold ? colors.textSoft : colors.muted} fontSize={l.bold ? 12 : 11} fontWeight={l.bold ? 'bold' : 'normal'}>
                  {l.text}
                </SvgText>
              ))}
              {layout.items.map(({ seat, x, y }) => {
                const isSel = selected.has(seat.event_seat_id);
                const fill2 = isSel ? seatState.SELECTED
                  : seat.status === 'AVAILABLE' ? tierColorFor(seat.seat_type)
                  : seat.status === 'HELD' ? seatState.HELD : seatState.BOOKED;
                const clickable = isSel || seat.status === 'AVAILABLE';
                const hoverProps = Platform.OS === 'web'
                  ? {
                    onMouseEnter: (e: any) => {
                      setHover(seat);
                      const r = e.currentTarget?.getBoundingClientRect?.(); const st = stageRef.current?.getBoundingClientRect?.();
                      if (r && st) setTip({ x: r.left - st.left + r.width / 2, y: r.top - st.top });
                    },
                    onMouseLeave: () => { setHover(null); setTip(null); },
                    style: { cursor: clickable ? 'pointer' : 'not-allowed' },
                  }
                  : {};
                const c = SEAT / 2;
                return (
                  <G key={seat.event_seat_id} onPress={() => clickable && select(seat)} {...(hoverProps as any)} {...(isSel ? { transform: `translate(${x + c} ${y + c}) scale(1.1) translate(${-(x + c)} ${-(y + c)})` } : {})}>
                    <Rect x={x} y={y} width={SEAT} height={SEAT} rx={8} fill={fill2} opacity={clickable ? 1 : 0.9} />
                    {zoom >= 1 && !isSel && seat.status === 'AVAILABLE' && (
                      <SvgText x={x + c} y={y + c + 4} fontSize={11} fontWeight="bold" fill="#fff" textAnchor="middle">{seat.seat_number}</SvgText>
                    )}
                    {isSel && (
                      <Path d={`M${x + SEAT * 0.29} ${y + SEAT * 0.52} l${SEAT * 0.16} ${SEAT * 0.16} l${SEAT * 0.28} ${-SEAT * 0.32}`} stroke="#fff" strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                    )}
                    {seat.status === 'HELD' && !isSel && (
                      <>
                        <Circle cx={x + c} cy={y + c} r={SEAT * 0.23} stroke="#fff" strokeWidth={1.8} fill="none" />
                        <Path d={`M${x + c} ${y + c - 3.5} v3.8 l2.6 1.6`} stroke="#fff" strokeWidth={1.8} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                      </>
                    )}
                    {seat.status === 'BOOKED' && !isSel && (
                      <Path d={`M${x + SEAT * 0.32} ${y + SEAT * 0.32} l${SEAT * 0.36} ${SEAT * 0.36} M${x + SEAT * 0.68} ${y + SEAT * 0.32} l${-SEAT * 0.36} ${SEAT * 0.36}`} stroke="#fff" strokeWidth={2} strokeLinecap="round" />
                    )}
                  </G>
                );
              })}
            </Svg>
          </ScrollView>
        </ScrollView>
      </View>

      <Text style={styles.hint}>
        {Platform.OS === 'web' ? 'Hover a seat for details. Ctrl + scroll to zoom.' : 'Tap a seat to choose it. Scroll the map or use − / + to zoom.'}
      </Text>
    </View>
  );
}

const clamp = (z: number) => Math.min(2.5, Math.max(0.5, z));

function LegendItem({ color, label, mark, note }: { color: string; label: string; mark?: 'clock' | 'x' | 'check'; note?: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: color, alignItems: 'center', justifyContent: 'center' }]}>
        {mark ? <Icon name={mark} size={9} color="#fff" /> : null}
      </View>
      <Text style={styles.legendText}>{label}</Text>
      {note ? <Text style={styles.legendNote}>{note}</Text> : null}
    </View>
  );
}

function ZoomBtn({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ hovered }: any) => [styles.zoomBtn, hovered && { backgroundColor: colors.border }]} accessibilityRole="button" accessibilityLabel={label === '+' ? 'Zoom in' : label === 'Fit' ? 'Fit map to screen' : 'Zoom out'}>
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
  legendNote: { color: colors.warning, fontSize: 12, fontWeight: '600' },
  zoom: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  zoomText: { color: colors.muted, fontSize: 12, minWidth: 38, textAlign: 'center' },
  zoomBtn: { backgroundColor: colors.surfaceAlt, minWidth: 36, paddingHorizontal: 8, height: 36, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  zoomBtnText: { color: colors.text, fontSize: 18, fontWeight: '700', lineHeight: 20 },
  stage: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 10, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  tip: { position: 'absolute', zIndex: 20, width: 160, backgroundColor: colors.text, borderRadius: radius.md, paddingHorizontal: 10, paddingVertical: 7, gap: 1 },
  tipTitle: { color: '#fff', fontSize: 13, fontFamily: font.displayMedium },
  tipText: { color: 'rgba(255,255,255,0.8)', fontSize: 12 },
  hint: { color: colors.muted, fontSize: 12, marginTop: 10, minHeight: 16 },
});
