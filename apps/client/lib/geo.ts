/** Small, dependency-free helpers for the venue map. No network and no location of the visitor is ever used. */

export interface LatLng { lat: number; lng: number }

const inRange = (lat: number, lng: number) => Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;

export const hasPin = (v?: { latitude?: number | null; longitude?: number | null } | null): boolean =>
  !!v && typeof v.latitude === 'number' && typeof v.longitude === 'number' && inRange(v.latitude, v.longitude);

/** OpenStreetMap embed address for a small map centred on the pin (about 500 m across) with a marker on it. */
export function osmEmbedUrl(lat: number, lng: number, span = 0.0045): string {
  const bbox = [lng - span, lat - span * 0.7, lng + span, lat + span * 0.7].map((n) => n.toFixed(6)).join(',');
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat.toFixed(6)}%2C${lng.toFixed(6)}`;
}

/** Link that opens turn-by-turn directions in Google Maps (the app on phones). Falls back to the address text. */
export function directionsUrl(v: { latitude?: number | null; longitude?: number | null; address?: string | null; city?: string | null; name?: string | null }): string | null {
  if (hasPin(v)) return `https://www.google.com/maps/dir/?api=1&destination=${v.latitude},${v.longitude}`;
  const text = [v.name, v.address, v.city].filter(Boolean).join(', ');
  return text ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(text)}` : null;
}

/**
 * Reads coordinates out of what an organizer pastes: "23.81, 90.35", "23.81 90.35", or a Google Maps link containing
 * @lat,lng, !3dLAT!4dLNG, ?q=lat,lng, ll=lat,lng or destination=lat,lng. Short links (maps.app.goo.gl) are not followed:
 * they carry no coordinates, so the caller shows "paste the full link or drop the pin" instead.
 */
export function parseCoords(input: string): LatLng | null {
  let text = (input || '').trim().replace(/\+/g, ' ');
  try { text = decodeURIComponent(text); } catch { /* a stray % : read the text as typed */ }
  text = text.trim();
  if (!text) return null;
  const num = '(-?\\d{1,3}(?:\\.\\d+)?)';
  const patterns = [
    new RegExp(`^${num}\\s*[,;\\s]\\s*${num}$`),
    new RegExp(`@${num},${num}`),
    new RegExp(`!3d${num}!4d${num}`),
    new RegExp(`[?&](?:q|ll|query|destination|center)=${num},\\s*${num}`),
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (inRange(lat, lng)) return { lat, lng };
    }
  }
  return null;
}
