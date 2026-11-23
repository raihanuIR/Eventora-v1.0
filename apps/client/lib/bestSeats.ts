import type { EventSeat } from '@eventora/shared';

/**
 * Picks `count` seats side by side, as close to the middle of a row as possible, front rows first.
 * Works in the lowest-priced section that has room (or `prefer`, when the customer has already chosen a section).
 * Done on the seat list the page already has; nothing is locked until the customer continues.
 */
export function bestSeats(seats: EventSeat[], count: number, prefer?: string | null): EventSeat[] {
  if (count < 1) return [];
  const sections = new Map<string, EventSeat[]>();
  seats.forEach((s) => sections.set(s.section, [...(sections.get(s.section) ?? []), s]));

  const price = (list: EventSeat[]) => Math.min(...list.map((s) => Number(s.price)));
  const order = [...sections.entries()].sort((a, b) => (a[0] === prefer ? -1 : b[0] === prefer ? 1 : price(a[1]) - price(b[1])));

  for (const [, list] of order) {
    const rows = new Map<string, EventSeat[]>();
    list.forEach((s) => rows.set(s.row_label, [...(rows.get(s.row_label) ?? []), s]));
    let best: { run: EventSeat[]; score: number } | null = null;
    let rowIndex = 0;
    for (const [, rowSeats] of rows) {
      const sorted = [...rowSeats].sort((a, b) => a.seat_number - b.seat_number);
      const mid = (sorted[0].seat_number + sorted[sorted.length - 1].seat_number) / 2;
      for (let i = 0; i + count <= sorted.length; i += 1) {
        const run = sorted.slice(i, i + count);
        const adjacent = run.every((s, k) => s.status === 'AVAILABLE' && (k === 0 || s.seat_number === run[k - 1].seat_number + 1));
        if (!adjacent) continue;
        const centre = (run[0].seat_number + run[count - 1].seat_number) / 2;
        const score = Math.abs(centre - mid) + rowIndex * 0.5; // closeness to the middle, then nearness to the stage
        if (!best || score < best.score) best = { run, score };
      }
      rowIndex += 1;
    }
    if (best) return best.run;
  }
  return [];
}
