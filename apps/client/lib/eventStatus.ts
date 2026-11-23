export type StatusTone = 'success' | 'danger' | 'neutral' | 'warning';

/** Plain words and a colour for an event's status; the chip always carries the word, never colour alone. */
export const statusTone = (s: string): StatusTone => (s === 'PUBLISHED' ? 'success' : s === 'CANCELLED' ? 'danger' : s === 'COMPLETED' ? 'neutral' : 'warning');
export const statusLabel = (s: string) => (s === 'PUBLISHED' ? 'On sale' : s === 'DRAFT' ? 'Draft' : s === 'CANCELLED' ? 'Cancelled' : 'Finished');
