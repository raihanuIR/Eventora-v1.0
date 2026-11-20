import { Platform } from 'react-native';

// Where the API lives.
// - Web / Windows app: the same machine (or the same site when served by Docker, see docker/web.Dockerfile).
// - Android emulator: `localhost`, reached through the adb tunnel that `npm run dev:android` sets up
//   (the emulator's 10.0.2.2 address hangs for app traffic on some machines).
// - A real phone: set EXPO_PUBLIC_API_URL=http://<your-pc-ip>:4000 before starting.
const defaultHost = 'http://localhost:4000';

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? defaultHost;
void Platform;
