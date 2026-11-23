import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '../lib/auth';
import { colors } from '../lib/theme';
import { AuthShell } from '../components/AuthShell';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { Button, ErrorText, Input } from '../components/ui';

export default function Register() {
  const router = useRouter();
  const params = useLocalSearchParams<{ next?: string }>();
  const { signUp } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true); setError(null);
    try {
      await signUp({ name: name.trim(), email: email.trim(), password, phone: phone.trim() || undefined });
      router.replace((params.next as any) || '/');
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <AuthShell
      title="Create your account"
      subtitle="Book seats in seconds. It's free."
      footer={
        <View style={styles.switch}>
          <Text style={styles.switchText}>Already have an account?</Text>
          <Pressable onPress={() => router.replace({ pathname: '/login', params: params.next ? { next: params.next } : {} })}>
            <Text style={styles.switchLink}>Log in</Text>
          </Pressable>
        </View>
      }
    >
      <GoogleSignInButton next={params.next} onError={(m) => setError(m || null)} />
      <Input label="Full name" icon="user" placeholder="Your name" value={name} onChangeText={setName} />
      <Input label="Email" icon="mail" placeholder="you@example.com" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" />
      <Input label="Phone (optional)" icon="phone" placeholder="01XXXXXXXXX" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <Input label="Password" icon="lock" placeholder="At least 8 characters" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} onSubmitEditing={submit} hint="Use 8 or more characters." />
      <ErrorText>{error}</ErrorText>
      <Button title="Create account" size="lg" onPress={submit} loading={busy} disabled={!name.trim() || !email || password.length < 8} />
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  switch: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  switchText: { color: colors.muted },
  switchLink: { color: colors.primary, fontWeight: '600' },
});
