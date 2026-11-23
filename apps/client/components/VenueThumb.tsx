import React from 'react';
import Svg, { Circle, Rect } from 'react-native-svg';
import { colors, tierColorFor } from '../lib/theme';

export interface SectionSummary { section: string; seat_type: string; rows: number; seats_per_row: number }

/** A tiny picture of a venue's seating: a stage bar, then each section as a block of dots coloured by seat type. */
export function VenueThumb({ sections, width = 88, height = 60 }: { sections?: SectionSummary[] | null; width?: number; height?: number }) {
  const list = (sections ?? []).slice(0, 6);
  if (list.length === 0) return <Svg width={width} height={height}><Rect x={0} y={0} width={width} height={height} rx={8} fill={colors.surfaceAlt} /></Svg>;
  const STEP = 4;
  const maxCols = 16;
  const maxRowsEach = Math.max(2, Math.floor((height - 14) / STEP / list.length));
  const dots: React.ReactNode[] = [];
  let y = 12;
  list.forEach((s) => {
    const cols = Math.min(maxCols, Math.max(1, s.seats_per_row));
    const rows = Math.min(maxRowsEach, Math.max(1, s.rows));
    const x0 = (width - cols * STEP) / 2 + STEP / 2;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        dots.push(<Circle key={`${s.section}-${r}-${c}`} cx={x0 + c * STEP} cy={y + r * STEP} r={1.3} fill={tierColorFor(s.seat_type)} />);
      }
    }
    y += rows * STEP + 2;
  });
  return (
    <Svg width={width} height={height} accessibilityLabel="Seat layout preview">
      <Rect x={0} y={0} width={width} height={height} rx={8} fill={colors.surfaceAlt} />
      <Rect x={width * 0.25} y={3} width={width * 0.5} height={4} rx={2} fill={colors.muted} />
      {dots}
    </Svg>
  );
}
