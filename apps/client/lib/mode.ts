import { Platform } from 'react-native';

/**
 * Which UI to show. The app has three different interfaces over one backend:
 *  - website: a normal browser
 *  - mobile : the Android app (native)
 *  - desktop: the Windows software (Electron window)
 *
 * For previews in a browser, add ?ui=mobile or ?ui=desktop to any address (it is remembered for the tab).
 */
export type AppMode = 'website' | 'mobile' | 'desktop';

let cached: AppMode | null = null;

export function getMode(): AppMode {
  if (cached) return cached;
  let mode: AppMode = Platform.OS === 'web' ? 'website' : 'mobile';
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      const fromUrl = new URLSearchParams(window.location.search).get('ui');
      const stored = window.sessionStorage.getItem('ui-mode');
      const pick = fromUrl ?? stored;
      if (pick === 'mobile' || pick === 'desktop' || pick === 'website') {
        mode = pick;
        window.sessionStorage.setItem('ui-mode', pick);
      } else if ((window as any).eventoraDesktop?.isDesktop) {
        mode = 'desktop';
      }
    } catch {
      /* storage blocked: keep the default */
    }
  }
  cached = mode;
  return mode;
}

export const useMode = (): AppMode => getMode();

/** Pick a value by mode. */
export function byMode<T>(v: { website: T; mobile?: T; desktop?: T }): T {
  const m = getMode();
  return (m === 'mobile' ? v.mobile : m === 'desktop' ? v.desktop : v.website) ?? v.website;
}
