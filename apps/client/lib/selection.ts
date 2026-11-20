// Keeps the chosen seats while the user logs in and comes back to the seat page.
const store = new Map<number, number[]>();

export const saveSelection = (eventId: number, ids: number[]) => store.set(eventId, ids);
export const loadSelection = (eventId: number) => store.get(eventId) ?? [];
export const clearSelection = (eventId: number) => store.delete(eventId);
