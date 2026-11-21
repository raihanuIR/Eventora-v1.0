import React, { useEffect, useState } from 'react';
import { AppState, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { useAuth } from '../lib/auth';
import { API_URL } from '../lib/config';
import { colors, radius } from '../lib/theme';

export const GOOGLE_CLIENT_ID =
  '868415687430-7d3bucbgsbecskhmq5pmmsbiiqr9tjms.apps.googleusercontent.com';

let gsiPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Google Sign-In is only available in a browser environment'));
  }
  if ((window as any).google?.accounts?.oauth2) return Promise.resolve();
  if (gsiPromise) return gsiPromise;
  gsiPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiPromise = null;
      reject(new Error('Failed to load Google Sign-In. Check your internet connection.'));
    };
    document.head.appendChild(script);
  });
  return gsiPromise;
}

function GoogleIcon() {
  return (
    <Svg width={18} height={18} viewBox="0 0 48 48">
      <Path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <Path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <Path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <Path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </Svg>
  );
}

export function GoogleSignInButton({
  next,
  onError,
}: {
  next?: string;
  onError?: (msg: string) => void;
}) {
  const router = useRouter();
  const { signInWithGoogle } = useAuth();
  const [busy, setBusy] = useState(false);

  // On native Android/iOS, reset busy spinner if user backs out of the browser without finishing.
  useEffect(() => {
    if (Platform.OS === 'web' || !busy) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setTimeout(() => setBusy(false), 1200);
      }
    });
    return () => sub.remove();
  }, [busy]);

  const handlePress = async () => {
    if (busy) return;
    setBusy(true);
    onError?.('');

    // Native Mobile (Android/iOS): open live HTTPS OAuth bridge in system browser -> redirects back to eventora://google-auth
    if (Platform.OS !== 'web') {
      try {
        const base = (API_URL || 'https://eventora-bd.eastasia.cloudapp.azure.com').replace(/\/$/, '');
        await Linking.openURL(`${base}/api/auth/google/mobile-start`);
      } catch (e) {
        setBusy(false);
        onError?.((e as Error).message || 'Could not open Google Sign-In');
      }
      return;
    }

    // Windows Desktop (Electron): open system browser -> Azure HTTPS OAuth bridge -> localhost callback
    const desktopBridge = typeof window !== 'undefined' ? (window as any).eventoraDesktop : null;
    if (desktopBridge?.startGoogleSignIn) {
      try {
        const base = (API_URL || 'https://eventora-bd.eastasia.cloudapp.azure.com').replace(/\/$/, '');
        const resp = await desktopBridge.startGoogleSignIn(base);
        if (!resp?.access_token) {
          if (resp?.error && resp.error !== 'cancelled') {
            onError?.(`Google Sign-In failed: ${resp.error}`);
          }
          return;
        }
        await signInWithGoogle({ access_token: resp.access_token });
        router.replace((next as any) || '/');
      } catch (e) {
        onError?.((e as Error).message || 'Google Sign-In failed');
      } finally {
        setBusy(false);
      }
      return;
    }

    // Web Browser: Google Identity Services popup
    try {
      await loadGoogleIdentityScript();
      const oauth2 = (window as any).google?.accounts?.oauth2;
      if (!oauth2) throw new Error('Google Sign-In unavailable');

      const client = oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: 'openid email profile',
        prompt: 'select_account',
        callback: async (resp: { access_token?: string; error?: string }) => {
          if (resp.error || !resp.access_token) {
            setBusy(false);
            if (resp.error && resp.error !== 'popup_closed_by_user') {
              onError?.(`Google Sign-In failed: ${resp.error}`);
            }
            return;
          }
          try {
            await signInWithGoogle({ access_token: resp.access_token });
            router.replace((next as any) || '/');
          } catch (e) {
            onError?.((e as Error).message);
          } finally {
            setBusy(false);
          }
        },
        error_callback: () => {
          setBusy(false);
        },
      });
      client.requestAccessToken();
    } catch (e) {
      setBusy(false);
      onError?.((e as Error).message);
    }
  };

  return (
    <View style={{ gap: 14 }}>
      <Pressable
        onPress={handlePress}
        disabled={busy}
        style={({ hovered }: any) => [
          styles.btn,
          hovered && { backgroundColor: colors.surfaceAlt, borderColor: colors.textSoft },
          busy && { opacity: 0.65 },
        ]}
      >
        <GoogleIcon />
        <Text style={styles.text}>{busy ? 'Connecting to Google…' : 'Continue with Google'}</Text>
      </Pressable>
      <View style={styles.dividerRow}>
        <View style={styles.line} />
        <Text style={styles.or}>or continue with email</Text>
        <View style={styles.line} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    height: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
  },
  text: { fontSize: 14, fontWeight: '700', color: colors.text },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  line: { flex: 1, height: 1, backgroundColor: colors.border },
  or: { fontSize: 12, color: colors.muted, fontWeight: '600' },
});
