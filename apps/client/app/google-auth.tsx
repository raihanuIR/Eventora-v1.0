import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '../lib/auth';
import { colors } from '../lib/theme';
import { Button } from '../components/ui';

/**
 * Deep-link callback route for Android/iOS Google Sign-In:
 * eventora://google-auth?access_token=...
 */
export default function GoogleAuthCallback() {
  const router = useRouter();
  const params = useLocalSearchParams<{ access_token?: string; error?: string }>();
  const { signInWithGoogle } = useAuth();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = typeof params.access_token === 'string' ? params.access_token : '';
    const err = typeof params.error === 'string' ? params.error : '';

    if (err && !token) {
      setError(err === 'cancelled' ? 'Google Sign-In was cancelled.' : `Google Sign-In failed: ${err}`);
      return;
    }
    if (!token) {
      router.replace('/login');
      return;
    }

    let alive = true;
    signInWithGoogle({ access_token: token })
      .then(() => {
        if (alive) router.replace('/');
      })
      .catch((e: Error) => {
        if (alive) setError(e.message || 'Google Sign-In failed');
      });
    return () => {
      alive = false;
    };
  }, [params.access_token, params.error, router, signInWithGoogle]);

  return (
    <View style={styles.wrap}>
      {error ? (
        <View style={styles.box}>
          <Text style={styles.title}>Could not sign in</Text>
          <Text style={styles.msg}>{error}</Text>
          <Button title="Back to Log in" onPress={() => router.replace('/login')} />
        </View>
      ) : (
        <View style={styles.box}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.title}>Signing in with Google…</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: 24 },
  box: { alignItems: 'center', gap: 14, maxWidth: 320 },
  title: { fontSize: 18, fontWeight: '800', color: colors.text, textAlign: 'center' },
  msg: { fontSize: 14, color: colors.muted, textAlign: 'center' },
});
