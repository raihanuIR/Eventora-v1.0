import React, { memo, useMemo } from 'react';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

type Palette = { base: string; accent: string };
const PALETTE: Record<string, Palette> = {
  Concert: { base: '#2a1245', accent: '#e11d48' },
  Tech: { base: '#0b2545', accent: '#38bdf8' },
  Sports: { base: '#0b3b2e', accent: '#f2b84b' },
  Theatre: { base: '#3b0d1c', accent: '#f2b84b' },
  Comedy: { base: '#4a2208', accent: '#fcd34d' },
  Festival: { base: '#4a0f35', accent: '#fb923c' },
  Other: { base: '#1c1824', accent: '#a1a1aa' },
};

/** Small deterministic random generator, so one event always gets the same poster and two events differ. */
function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const W = 400; const H = 225; // drawn on a 16:9 board and scaled to fill (slice), so any shape gets a full poster

/**
 * Generated artwork for events and venues without a photo: a deep colour with one repeated motif per category.
 * No icon, no text. Position, rotation and scale come from `seed`.
 */
export const PosterArt = memo(function PosterArt({ category, seed, width, height }: { category?: string | null; seed: string | number; width?: number | string; height?: number | string }) {
  const pal = PALETTE[category ?? 'Other'] ?? PALETTE.Other;
  const key = category && PALETTE[category] ? category : 'Other';
  const art = useMemo(() => {
    const r = rng(`${key}-${seed}`);
    const cx = W * (0.55 + r() * 0.35);
    const cy = H * (0.25 + r() * 0.5);
    const rot = r() * 360;
    const scale = 0.8 + r() * 0.6;
    const A = pal.accent;
    const items: React.ReactNode[] = [];
    switch (key) {
      case 'Concert':
        for (let i = 1; i <= 7; i += 1) items.push(<Circle key={i} cx={cx} cy={cy} r={i * 26 * scale} stroke={A} strokeWidth={2.5} strokeOpacity={0.9 - i * 0.11} fill="none" />);
        break;
      case 'Tech': {
        const pts: [number, number][] = [];
        for (let gx = 0; gx < 16; gx += 1) for (let gy = 0; gy < 9; gy += 1) items.push(<Circle key={`d${gx}-${gy}`} cx={20 + gx * 25} cy={20 + gy * 25} r={1.8} fill={A} fillOpacity={0.35} />);
        for (let i = 0; i < 6; i += 1) pts.push([20 + Math.floor(r() * 16) * 25, 20 + Math.floor(r() * 9) * 25]);
        pts.forEach((p, i) => { if (i) items.push(<Path key={`l${i}`} d={`M${pts[i - 1][0]} ${pts[i - 1][1]} L${p[0]} ${p[1]}`} stroke={A} strokeWidth={1.6} strokeOpacity={0.8} />); items.push(<Circle key={`n${i}`} cx={p[0]} cy={p[1]} r={5} fill={A} />); });
        break;
      }
      case 'Sports':
        for (let i = -4; i < 14; i += 1) items.push(<Path key={i} d={`M${i * 40} ${H} L${i * 40 + 120} 0`} stroke={A} strokeWidth={10} strokeOpacity={0.14} />);
        items.push(<Circle key="c" cx={cx} cy={cy} r={42 * scale} fill={A} fillOpacity={0.9} />);
        break;
      case 'Theatre':
        for (let i = 0; i < 9; i += 1) items.push(<Path key={i} d={`M${i * 50 - 10} 0 Q${i * 50 + 25} ${H / 2} ${i * 50 - 10} ${H}`} stroke={A} strokeWidth={14} strokeOpacity={0.12 + (i % 2) * 0.12} fill="none" />);
        break;
      case 'Comedy':
        for (let i = 0; i < 18; i += 1) {
          const a = (i / 18) * Math.PI * 2 + (rot * Math.PI) / 180;
          const a2 = a + 0.1;
          const R = 520;
          items.push(<Path key={i} d={`M${cx} ${cy} L${cx + Math.cos(a) * R} ${cy + Math.sin(a) * R} L${cx + Math.cos(a2) * R} ${cy + Math.sin(a2) * R} Z`} fill={A} fillOpacity={i % 2 ? 0.1 : 0.28} />);
        }
        break;
      case 'Festival':
        for (let i = 0; i < 34; i += 1) {
          const x = r() * W; const y = r() * H; const s = 5 + r() * 12; const k = Math.floor(r() * 3);
          items.push(k === 0 ? <Circle key={i} cx={x} cy={y} r={s / 2} fill={A} fillOpacity={0.8} />
            : k === 1 ? <Rect key={i} x={x} y={y} width={s} height={s / 2.5} fill="#fff" fillOpacity={0.55} transform={`rotate(${r() * 180} ${x} ${y})`} />
              : <Path key={i} d={`M${x} ${y} l${s} 0 l${-s / 2} ${-s} Z`} fill={A} fillOpacity={0.6} transform={`rotate(${r() * 180} ${x} ${y})`} />);
        }
        break;
      default:
        items.push(<Circle key="c" cx={cx} cy={cy} r={58 * scale} fill={A} fillOpacity={0.35} />);
        for (let i = 0; i < 60; i += 1) items.push(<Circle key={`g${i}`} cx={r() * W} cy={r() * H} r={0.8 + r() * 1.2} fill="#fff" fillOpacity={0.22} />);
    }
    return items;
  }, [key, seed, pal.accent]);

  return (
    <Svg width={width ?? '100%'} height={height ?? '100%'} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" accessibilityLabel="Event artwork">
      <Defs>
        <LinearGradient id="pa-shade" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#000" stopOpacity="0" />
          <Stop offset="1" stopColor="#000" stopOpacity="0.4" />
        </LinearGradient>
      </Defs>
      <Rect width={W} height={H} fill={pal.base} />
      <G>{art}</G>
      <Rect width={W} height={H} fill="url(#pa-shade)" />
    </Svg>
  );
});
