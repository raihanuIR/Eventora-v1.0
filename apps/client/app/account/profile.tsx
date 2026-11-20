import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../../lib/auth';
import { api } from '../../lib/api';
import { colors } from '../../lib/theme';
import { DashHeader, Panel } from '../../components/Dashboard';
import { Avatar, Badge, Button, ErrorText, Input, SuccessText } from '../../components/ui';

function WebProfile() {
  const { user, refresh } = useAuth();
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

  if (!user) return null;

  const save = async () => {
    setSaving(true); setError(null); setSaved(null);
    try { await refresh(await api.updateProfile({ name: name.trim(), phone: phone.trim() })); setSaved('Profile updated.'); }
    catch (e) { setError((e as Error).message); }
    finally { setSaving(false); }
  };
  const changePw = async () => {
    setPwBusy(true); setPwErr(null); setPwMsg(null);
    try { await api.changePassword(current, next); setPwMsg('Password changed.'); setCurrent(''); setNext(''); }
    catch (e) { setPwErr((e as Error).message); }
    finally { setPwBusy(false); }
  };

  return (
    <>
      <DashHeader title="Profile & security" subtitle="Manage your details and password." />
      <Panel title="Your details">
        <View style={styles.who}>
          <Avatar name={user.name} size={56} />
          <View style={{ gap: 4 }}>
            <Text style={styles.email}>{user.email}</Text>
            <Badge label={user.role.charAt(0) + user.role.slice(1).toLowerCase()} tone="primary" />
          </View>
        </View>
        <Input label="Full name" icon="user" value={name} onChangeText={setName} />
        <Input label="Phone" icon="phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="01XXXXXXXXX" />
        <ErrorText>{error}</ErrorText>
        <SuccessText>{saved}</SuccessText>
        <View style={{ alignSelf: 'flex-start' }}><Button title="Save changes" onPress={save} loading={saving} disabled={!name.trim()} /></View>
      </Panel>

      <Panel title="Change password">
        <Input label="Current password" icon="lock" value={current} onChangeText={setCurrent} secureTextEntry autoCapitalize="none" autoCorrect={false} />
        <Input label="New password" icon="key" value={next} onChangeText={setNext} secureTextEntry autoCapitalize="none" autoCorrect={false} hint="At least 8 characters." />
        <ErrorText>{pwErr}</ErrorText>
        <SuccessText>{pwMsg}</SuccessText>
        <View style={{ alignSelf: 'flex-start' }}><Button title="Update password" variant="dark" onPress={changePw} loading={pwBusy} disabled={!current || next.length < 8} /></View>
      </Panel>
    </>
  );
}

const styles = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingBottom: 6 },
  email: { fontWeight: '700', color: colors.text, fontSize: 16 },
});

// switcher: each interface (website / mobile app / desktop software) has its own screen
import { getMode } from '../../lib/mode';
import { MobileScreen } from '../../components/mobile/MobileScreen';
export default function ProfileRoute() {
  return getMode() === 'mobile' ? <MobileScreen title="Profile & security"><WebProfile /></MobileScreen> : <WebProfile />;
}
