import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import QRCode from 'react-native-qrcode-svg';
import { colors, darkTheme, font, radius, tierColorFor } from '../lib/theme';
import { formatMmSs } from '../hooks/useCountdown';
import { Icon } from './Icon';
import { Perforation } from './Perforation';

/** 1. A small seat grid (6 rows by 9 seats) in tier colours, with three seats chosen. */
export function SeatGridArt({ size = 260 }: { size?: number }) {
  const rows = 6; const cols = 9; const cell = size / cols; const s = cell * 0.78;
  const chosen = new Set(['3-3', '3-4', '3-5']);
  const taken = new Set(['1-2', '2-6', '4-1', '5-7', '0-4']);
  const tier = (r: number) => (r < 2 ? 'VIP' : r < 4 ? 'PREMIUM' : 'REGULAR');
  return (
    <Svg width={size} height={cell * rows + 22} accessibilityLabel="A grid of seats with three chosen">
      <Rect x={size * 0.2} y={0} width={size * 0.6} height={8} rx={4} fill="rgba(255,255,255,0.35)" />
      {Array.from({ length: rows }).flatMap((_, r) => Array.from({ length: cols }).map((__, c) => {
        const key = `${r}-${c}`;
        const on = chosen.has(key);
        const x = c * cell + (cell - s) / 2; const y = 22 + r * cell;
        return (
          <React.Fragment key={key}>
            <Rect x={x} y={y} width={s} height={s} rx={s * 0.28} fill={on ? '#fff' : taken.has(key) ? 'rgba(255,255,255,0.18)' : tierColorFor(tier(r))} />
            {on ? <Path d={`M${x + s * 0.27} ${y + s * 0.52} l${s * 0.16} ${s * 0.16} l${s * 0.3} ${-s * 0.34}`} stroke={darkTheme.bg} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
          </React.Fragment>
        );
      }))}
    </Svg>
  );
}

/** 2. A ticket-shaped card with two seats and a timer that counts down from 10 minutes. */
export function HoldArt({ width = 280 }: { width?: number }) {
  const [left, setLeft] = useState(598);
  useEffect(() => { const t = setInterval(() => setLeft((s) => (s > 1 ? s - 1 : 598)), 1000); return () => clearInterval(t); }, []);
  return (
    <View style={[art.card, { width }]} accessibilityLabel={`Two seats held, ${formatMmSs(left)} left`}>
      <View style={{ padding: 18, gap: 6 }}>
        <Text style={art.kicker}>HELD FOR YOU</Text>
        <Text style={art.big}>Row C, seats 4 and 5</Text>
        <Text style={art.muted}>PREMIUM · 2 seats</Text>
      </View>
      <Perforation notchColor={darkTheme.bg} lineColor="#3d3946" />
      <View style={[art.row, { padding: 18 }]}>
        <Icon name="clock" size={20} color={colors.gold} />
        <Text style={art.timer}>{formatMmSs(left)}</Text>
        <Text style={art.muted}>to pay</Text>
      </View>
    </View>
  );
}

/** 3. A ticket with a QR code and a green "Valid" badge. */
export function TicketArt({ width = 280 }: { width?: number }) {
  return (
    <View style={[art.card, { width }]} accessibilityLabel="A valid ticket with a QR code">
      <View style={{ padding: 18, gap: 6 }}>
        <View style={art.valid}><Icon name="check" size={13} color="#fff" /><Text style={art.validText}>Valid</Text></View>
        <Text style={art.big}>Friday 28 Nov</Text>
        <Text style={art.muted}>Section A · Row C · Seat 4</Text>
      </View>
      <Perforation notchColor={darkTheme.bg} lineColor="#3d3946" />
      <View style={{ alignItems: 'center', padding: 18 }}>
        <View style={{ backgroundColor: '#fff', padding: 10, borderRadius: radius.md }}><QRCode value="eventora-demo-ticket" size={110} backgroundColor="#fff" /></View>
      </View>
    </View>
  );
}

const art = StyleSheet.create({
  card: { backgroundColor: darkTheme.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: darkTheme.border },
  kicker: { fontSize: 11, letterSpacing: 1.4, color: colors.gold, fontWeight: '600' },
  big: { fontFamily: font.display, fontSize: 22, color: '#fff' },
  muted: { color: 'rgba(255,255,255,0.7)', fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  timer: { fontFamily: font.display, fontSize: 34, color: '#fff', minWidth: 90 },
  valid: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', backgroundColor: colors.success, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 },
  validText: { color: '#fff', fontSize: 12, fontWeight: '600' },
});
