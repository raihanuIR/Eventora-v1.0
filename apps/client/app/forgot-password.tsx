import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '../lib/api';
import { colors } from '../lib/theme';
import { AuthShell } from '../components/AuthShell';
import { Button, ErrorText, Input } from '../components/ui';

export default function ForgotPassword() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true); setError(null);
    try {
      await api.forgotPassword(email.trim());
      setSent(true);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <AuthShell
      title="Forgot your password?"
      subtitle="Enter your email and we will send you a link to choose a new one."
      footer={
        <Pressable onPress={() => router.replace('/login')}>
          <Text style={styles.link}>Back to log in</Text>
        </Pressable>
      }
    >
      {sent ? (
        <View style={styles.done}>
          <Text style={styles.doneTitle}>Check your inbox</Text>
          <Text style={styles.doneText}>If an account exists for {email.trim()}, a reset link is on its way. It works for one hour. Check your spam folder if you cannot see it.</Text>
        </View>
      ) : (
        <>
          <Input label="Email" icon="mail" placeholder="you@example.com" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" onSubmitEditing={submit} />
          <ErrorText>{error}</ErrorText>
          <Button title="Send reset link" size="lg" onPress={submit} loading={busy} disabled={!email.trim()} />
        </>
      )}
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  link: { color: colors.primary, fontWeight: '800' },
  done: { gap: 6, backgroundColor: colors.successSoft, borderRadius: 12, padding: 16 },
  doneTitle: { fontWeight: '800', color: colors.success, fontSize: 15 },
  doneText: { color: colors.textSoft, lineHeight: 20 },
});
