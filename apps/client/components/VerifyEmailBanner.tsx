import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { colors, radius } from '../lib/theme';
import { Icon } from './Icon';

let dismissedThisSession = false; // remembered until the app or tab is closed

/** One slim line: never blocks anything and can be dismissed. Shown only while the account's email is unverified. */
export function VerifyEmailBanner() {
  const { user, syncMe } = useAuth();
  const [hidden, setHidden] = useState(dismissedThisSession);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const unverified = !!user && user.email_verified === false;

  // After the person opens the link in their mailbox and comes back, pick up the new state by itself.
  useEffect(() => {
    if (!unverified || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onFocus = () => { void syncMe(); };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [unverified, syncMe]);

  if (!unverified || hidden) return null;

  const resend = async () => {
    setBusy(true); setMsg(null);
    try {
      const r = await api.resendVerification();
      if (r.already_verified) await syncMe(); else setMsg(`Sent to ${user!.email}`);
    } catch (e: any) { setMsg(e?.message ?? 'Could not send. Try again.'); }
    finally { setBusy(false); }
  };

  return (
    <View style={styles.bar} accessibilityRole="alert">
      <Icon name="mail" size={16} color={colors.warning} />
      <Text style={styles.text} numberOfLines={2}>{msg ?? 'Verify your email to get ticket receipts'}</Text>
      <Pressable onPress={resend} disabled={busy} hitSlop={8} accessibilityRole="button" accessibilityLabel="Resend verification email">
        <Text style={[styles.action, busy && { opacity: 0.5 }]}>Resend</Text>
      </Pressable>
      <Pressable onPress={() => { dismissedThisSession = true; setHidden(true); }} hitSlop={10} accessibilityRole="button" accessibilityLabel="Dismiss">
        <Icon name="x" size={16} color={colors.warning} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.warningSoft, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 8, minHeight: 38 },
  text: { flex: 1, color: colors.warning, fontSize: 13, fontWeight: '500' },
  action: { color: colors.warning, fontSize: 13, fontWeight: '600', textDecorationLine: 'underline' },
});
