import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { api } from '../lib/api';
import { colors } from '../lib/theme';
import { AuthShell } from '../components/AuthShell';
import { Button, ErrorText, Input } from '../components/ui';

/** Opened from the link in the reset email: /reset-password?token=... */
export default function ResetPassword() {
  const router = useRouter();
  const { token } = useLocalSearchParams<{ token?: string }>();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mismatch = confirm.length > 0 && password !== confirm;
  const ready = password.length >= 8 && password === confirm && !!token;

  const submit = async () => {
    if (!ready) return;
    setBusy(true); setError(null);
    try {
      await api.resetPassword(String(token), password);
      setDone(true);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <AuthShell
      title="Choose a new password"
      subtitle="Pick something you have not used before. You will be signed out everywhere else."
      footer={
        <Pressable onPress={() => router.replace('/forgot-password')}>
          <Text style={styles.link}>Need a new link?</Text>
        </Pressable>
      }
    >
      {done ? (
        <View style={{ gap: 14 }}>
          <View style={styles.done}>
            <Text style={styles.doneTitle}>Password updated</Text>
            <Text style={styles.doneText}>You can now log in with your new password.</Text>
          </View>
          <Button title="Log in" size="lg" onPress={() => router.replace('/login')} />
        </View>
      ) : (
        <>
          {!token ? <ErrorText>This page needs the link from your email. Request a new one.</ErrorText> : null}
          <Input label="New password" icon="lock" placeholder="At least 8 characters" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} />
          <Input label="Confirm password" icon="lock" placeholder="Type it again" value={confirm} onChangeText={setConfirm} secureTextEntry autoCapitalize="none" autoCorrect={false} onSubmitEditing={submit} />
          {mismatch ? <ErrorText>The two passwords do not match.</ErrorText> : null}
          <ErrorText>{error}</ErrorText>
          <Button title="Save new password" size="lg" onPress={submit} loading={busy} disabled={!ready} />
        </>
      )}
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  link: { color: colors.primary, fontWeight: '600' },
  done: { gap: 6, backgroundColor: colors.successSoft, borderRadius: 12, padding: 16 },
  doneTitle: { fontWeight: '700', color: colors.success, fontSize: 15 },
  doneText: { color: colors.textSoft, lineHeight: 20 },
});
