import { Platform } from 'react-native';

// Where the API lives.
// - Web / Windows app: the same machine (or the same site when served by Docker, see docker/web.Dockerfile).
// - Android emulator: `localhost`, reached through the adb tunnel that `npm run dev:android` sets up
//   (the emulator's 10.0.2.2 address hangs for app traffic on some machines).
// - A real phone: set EXPO_PUBLIC_API_URL=http://<your-pc-ip>:4000 before starting.
const defaultHost = 'http://localhost:4000';

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? defaultHost;
void Platform;

/**
 * Map tiles for the venue maps. The default is OpenStreetMap's volunteer-run server, which is fine for a small site but
 * not for heavy traffic (see https://operations.osmfoundation.org/policies/tiles/). To move to a paid tile host without
 * changing code, set EXPO_PUBLIC_MAP_TILE_URL (for example https://api.maptiler.com/maps/streets/{z}/{x}/{y}.png?key=...)
 * and, if the host asks for it, EXPO_PUBLIC_MAP_ATTRIBUTION.
 */
export const MAP_TILE_URL = process.env.EXPO_PUBLIC_MAP_TILE_URL ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const MAP_ATTRIBUTION = process.env.EXPO_PUBLIC_MAP_ATTRIBUTION ?? '&copy; OpenStreetMap contributors';
