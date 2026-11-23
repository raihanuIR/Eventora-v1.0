import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '../lib/auth';
import { colors } from '../lib/theme';
import { AuthShell } from '../components/AuthShell';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { Button, Chip, ErrorText, Input } from '../components/ui';

const DEMO = [
  ['Customer', 'customer@eventora.test'],
  ['Organizer', 'organizer@eventora.test'],
  ['Staff', 'staff@eventora.test'],
  ['Admin', 'admin@eventora.test'],
];

export default function Login() {
  const router = useRouter();
  const params = useLocalSearchParams<{ next?: string }>();
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true); setError(null);
    try {
      await signIn(email.trim(), password);
      router.replace((params.next as any) || '/');
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in to book seats and see your tickets."
      footer={
        <View style={styles.switch}>
          <Text style={styles.switchText}>New to Eventora?</Text>
          <Pressable onPress={() => router.replace({ pathname: '/register', params: params.next ? { next: params.next } : {} })}>
            <Text style={styles.switchLink}>Create an account</Text>
          </Pressable>
        </View>
      }
    >
      <GoogleSignInButton next={params.next} onError={(m) => setError(m || null)} />
      <Input label="Email" icon="mail" placeholder="you@example.com" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" />
      <Input label="Password" icon="lock" placeholder="Your password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} onSubmitEditing={submit} />
      <ErrorText>{error}</ErrorText>
      <Pressable onPress={() => router.push('/forgot-password')} style={{ alignSelf: 'flex-end', marginTop: -6 }}>
        <Text style={styles.switchLink}>Forgot password?</Text>
      </Pressable>
      <Button title="Log in" size="lg" onPress={submit} loading={busy} disabled={!email || !password} />

      {__DEV__ && (
        <View style={styles.demo}>
          <Text style={styles.demoTitle}>Demo accounts (password: password123)</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {DEMO.map(([label, mail]) => <Chip key={mail} label={label} onPress={() => { setEmail(mail); setPassword('password123'); }} />)}
          </View>
        </View>
      )}
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  switch: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  switchText: { color: colors.muted },
  switchLink: { color: colors.primary, fontWeight: '600' },
  demo: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 16, gap: 10, marginTop: 4 },
  demoTitle: { fontSize: 12, fontWeight: '700', color: colors.muted },
});
