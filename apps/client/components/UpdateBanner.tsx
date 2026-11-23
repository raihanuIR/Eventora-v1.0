import React, { useEffect, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { getMode } from '../lib/mode';
import { colors, radius } from '../lib/theme';
import { Icon } from './Icon';

type BannerState =
  | { kind: 'idle' }
  | { kind: 'available'; version?: string }
  | { kind: 'downloading'; percent?: number }
  | { kind: 'ready'; version?: string }
  | { kind: 'error'; message: string };

/**
 * In-app software update banner:
 * - Windows Desktop (Electron): listens to electron-updater IPC events, lets user Download & Restart to Install.
 * - Android/iOS Mobile (Expo Updates): checks for OTA updates on launch, downloads in background & lets user Restart.
 */
export function UpdateBanner() {
  const mode = getMode();
  const [state, setState] = useState<BannerState>({ kind: 'idle' });
  const [dismissed, setDismissed] = useState(false);

  // ---- Desktop: electron-updater IPC bridge ----
  useEffect(() => {
    if (mode !== 'desktop' || typeof window === 'undefined') return;
    const bridge = (window as any).eventoraDesktop;
    if (!bridge?.onUpdateStatus) return;
    return bridge.onUpdateStatus((p: { status: string; version?: string; percent?: number; message?: string }) => {
      if (p.status === 'available') {
        setDismissed(false);
        setState({ kind: 'available', version: p.version });
      } else if (p.status === 'progress') {
        setDismissed(false);
        setState({ kind: 'downloading', percent: Math.round(p.percent ?? 0) });
      } else if (p.status === 'downloaded') {
        setDismissed(false);
        setState({ kind: 'ready', version: p.version });
      } else if (p.status === 'error') {
        setState({ kind: 'error', message: p.message || 'Update check failed' });
      }
    });
  }, [mode]);

  // ---- Mobile: expo-updates OTA check (on launch + whenever app returns to foreground) ----
  useEffect(() => {
    if (mode !== 'mobile' || Platform.OS === 'web' || __DEV__) return;
    let alive = true;
    const check = async () => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const Updates = require('expo-updates');
        if (!Updates?.isEnabled) return;
        const res = await Updates.checkForUpdateAsync();
        if (alive && res.isAvailable) {
          setDismissed(false);
          setState((cur) => (cur.kind === 'downloading' || cur.kind === 'ready' ? cur : { kind: 'available' }));
        }
      } catch {
        // Offline or running inside Expo Go: ignore silently
      }
    };
    check();
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') check();
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, [mode]);

  if (dismissed || state.kind === 'idle') return null;

  const startDownload = async () => {
    if (mode === 'desktop') {
      setState({ kind: 'downloading', percent: 0 });
      try {
        await (window as any).eventoraDesktop?.downloadUpdate?.();
      } catch (e) {
        setState({ kind: 'error', message: (e as Error).message });
      }
    } else if (mode === 'mobile') {
      setState({ kind: 'downloading' });
      try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const Updates = require('expo-updates');
        await Updates.fetchUpdateAsync();
        setState({ kind: 'ready' });
      } catch (e) {
        setState({ kind: 'error', message: (e as Error).message });
      }
    }
  };

  const installNow = async () => {
    if (mode === 'desktop') {
      await (window as any).eventoraDesktop?.installUpdate?.();
    } else if (mode === 'mobile') {
      try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const Updates = require('expo-updates');
        await Updates.reloadAsync();
      } catch {}
    }
  };

  return (
    <View style={[styles.bar, state.kind === 'error' && styles.barError]}>
      <Icon
        name={state.kind === 'ready' ? 'check-circle' : state.kind === 'error' ? 'alert-triangle' : 'download'}
        size={16}
        color="#fff"
      />
      <View style={{ flex: 1, minWidth: 140 }}>
        <Text style={styles.text} numberOfLines={2}>
          {state.kind === 'available' &&
            `Eventora${state.version ? ` v${state.version}` : ''} update is available.`}
          {state.kind === 'downloading' &&
            `Downloading update in background${state.percent != null ? ` (${state.percent}%)` : '…'}`}
          {state.kind === 'ready' &&
            `Update${state.version ? ` v${state.version}` : ''} downloaded and ready to install.`}
          {state.kind === 'error' && state.message}
        </Text>
        {state.kind === 'downloading' && state.percent != null && (
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${Math.min(100, Math.max(4, state.percent))}%` }]} />
          </View>
        )}
      </View>
      {state.kind === 'available' && (
        <Pressable onPress={startDownload} style={styles.btn}>
          <Text style={styles.btnText}>Update now</Text>
        </Pressable>
      )}
      {state.kind === 'ready' && (
        <Pressable onPress={installNow} style={styles.btn}>
          <Text style={styles.btnText}>Restart & install</Text>
        </Pressable>
      )}
      {state.kind !== 'downloading' && (
        <Pressable onPress={() => setDismissed(true)} hitSlop={8} style={{ padding: 2 }}>
          <Icon name="x" size={15} color="rgba(255,255,255,0.8)" />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  barError: { backgroundColor: colors.danger },
  text: { color: '#fff', fontSize: 13, fontWeight: '700' },
  progressTrack: { height: 4, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.28)', marginTop: 5, overflow: 'hidden' },
  progressFill: { height: 4, backgroundColor: '#fff', borderRadius: 4 },
  btn: { backgroundColor: '#fff', paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.sm },
  btnText: { color: colors.ink, fontSize: 12, fontWeight: '700' },
});
