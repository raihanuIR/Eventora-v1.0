import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { colors, radius } from '../lib/theme';
import { Icon } from './Icon';
import { Button } from './ui';

/** Shown only while the signed-in account's email is not verified yet. */
export function VerifyEmailBanner() {
  const { user, syncMe } = useAuth();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (!user || user.email_verified !== false) return null;

  const resend = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.resendVerification();
      if (r.already_verified) await syncMe();
      else setMsg(`We sent a new link to ${user.email}. It works for 24 hours.`);
    } catch (e: any) {
      setMsg(e?.message ?? 'Could not send the email. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const check = async () => {
    setBusy(true);
    await syncMe();
    setBusy(false);
    setMsg('Not verified yet. Open the link in the email first, then tap this again.');
  };

  return (
    <View style={styles.box}>
      <View style={styles.head}>
        <Icon name="mail" size={20} color={colors.warning} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.title}>Verify your email</Text>
          <Text style={styles.text}>We emailed a link to {user.email}. Open it to confirm your address.</Text>
        </View>
      </View>
      {msg ? <Text style={styles.msg}>{msg}</Text> : null}
      <View style={styles.actions}>
        <Button title="Resend email" size="sm" variant="secondary" loading={busy} onPress={resend} />
        <Button title="I've verified" size="sm" variant="ghost" disabled={busy} onPress={check} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.warningSoft, borderRadius: radius.md, padding: 14, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  title: { color: colors.warning, fontSize: 15, fontWeight: '800' },
  text: { color: colors.warning, fontSize: 13 },
  msg: { color: colors.warning, fontSize: 13, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
});
