import React from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../../lib/auth';
import { colors, radius } from '../../lib/theme';
import { Icon, IconName } from '../../components/Icon';
import { LargeTitle } from '../../components/mobile/AppBar';
import { Avatar, Badge, Button, EmptyState } from '../../components/ui';
import { VerifyEmailBanner } from '../../components/VerifyEmailBanner';

async function checkForMobileUpdate() {
  if (Platform.OS === 'web' || __DEV__) {
    Alert.alert('Updates', 'In-app OTA updates run on installed Android builds.');
    return;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Updates = require('expo-updates');
    if (!Updates?.isEnabled) {
      Alert.alert('Updates not enabled', 'This APK was built before expo-updates was enabled. Rebuild the APK once.');
      return;
    }
    const res = await Updates.checkForUpdateAsync();
    if (res.isAvailable) {
      Alert.alert('Update available', 'A new Eventora update is ready. Download and restart now?', [
        { text: 'Later', style: 'cancel' },
        {
          text: 'Update now',
          onPress: async () => {
            try {
              await Updates.fetchUpdateAsync();
              await Updates.reloadAsync();
            } catch (e) {
              Alert.alert('Update failed', (e as Error).message);
            }
          },
        },
      ]);
    } else {
      Alert.alert(
        'Up to date',
        `You are on the latest version.\nChannel: ${Updates.channel || 'none'} · Runtime: ${Updates.runtimeVersion || '0.1.0'}`,
      );
    }
  } catch (e) {
    Alert.alert('Update check failed', (e as Error).message || 'Could not reach update server.');
  }
}

type Row = { icon: IconName; label: string; to?: string; danger?: boolean; onPress?: () => void };

function Group({ title, rows }: { title?: string; rows: Row[] }) {
  const router = useRouter();
  return (
    <View style={{ gap: 8 }}>
      {title ? <Text style={styles.groupTitle}>{title}</Text> : null}
      <View style={styles.group}>
        {rows.map((r, i) => (
          <Pressable key={r.label} onPress={() => (r.onPress ? r.onPress() : r.to && router.push(r.to as any))} android_ripple={{ color: colors.surfaceAlt }} style={[styles.row, i > 0 && styles.rowBorder]}>
            <View style={[styles.iconBox, r.danger && { backgroundColor: colors.dangerSoft }]}><Icon name={r.icon} size={18} color={r.danger ? colors.danger : colors.primary} /></View>
            <Text style={[styles.label, r.danger && { color: colors.danger }]}>{r.label}</Text>
            {!r.danger && <Icon name="chevron-right" size={18} color={colors.muted} />}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export default function MobileProfile() {
  const router = useRouter();
  const { user, signOut } = useAuth();

  if (!user) {
    return (
      <View style={{ flex: 1 }}>
        <LargeTitle title="Profile" />
        <EmptyState icon="user" title="You're not signed in" text="Sign in to book seats, see your tickets and manage orders." action={<View style={{ gap: 10 }}><Button title="Sign in" size="lg" onPress={() => router.push('/login')} /><Button title="Create account" variant="ghost" size="lg" onPress={() => router.push('/register')} /></View>} />
        <View style={{ paddingHorizontal: 20 }}><Group title="Help" rows={[{ icon: 'download', label: 'Check for updates', onPress: checkForMobileUpdate }, { icon: 'help-circle', label: 'How it works', to: '/how-it-works' }, { icon: 'message-circle', label: 'FAQ', to: '/faq' }, { icon: 'mail', label: 'Contact us', to: '/contact' }]} /></View>
      </View>
    );
  }

  const manage: Row[] = [
    ...(user.role === 'ORGANIZER' ? [{ icon: 'briefcase', label: 'Organizer dashboard', to: '/organizer' } as Row] : []),
    ...(user.role === 'ADMIN' ? [{ icon: 'bar-chart-2', label: 'Admin dashboard', to: '/admin' } as Row] : []),
    ...(user.role === 'STAFF' || user.role === 'ADMIN' ? [{ icon: 'camera', label: 'Scan tickets', to: '/staff' } as Row] : []),
    ...(user.role === 'STAFF' || user.role === 'ORGANIZER' || user.role === 'ADMIN' ? [{ icon: 'monitor', label: 'Box office', to: '/staff/box-office' } as Row] : []),
  ];

  const accountRows: Row[] = [
    ...(user.role !== 'ADMIN'
      ? [
          { icon: 'shopping-bag', label: 'Orders', to: '/account/orders' } as Row,
          { icon: 'user-check', label: 'Roles & invitations', to: '/account/roles' } as Row,
        ]
      : []),
    { icon: 'user', label: 'Profile & security', to: '/account/profile' },
  ];

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
      <LargeTitle title="Profile" />
      <View style={{ paddingHorizontal: 20, gap: 22, paddingTop: 6 }}>
        <View style={styles.me}>
          <Avatar name={user.name} size={64} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.name}>{user.name}</Text>
            <Text style={styles.email} numberOfLines={1}>{user.email}</Text>
            <Badge label={user.role.charAt(0) + user.role.slice(1).toLowerCase()} tone="primary" />
          </View>
        </View>

        <VerifyEmailBanner />

        <Group title="Account" rows={accountRows} />
        {manage.length > 0 && <Group title="Manage" rows={manage} />}
        <Group title="Help" rows={[
          { icon: 'download', label: 'Check for updates', onPress: checkForMobileUpdate },
          { icon: 'help-circle', label: 'How it works', to: '/how-it-works' },
          { icon: 'message-circle', label: 'FAQ', to: '/faq' },
          { icon: 'mail', label: 'Contact us', to: '/contact' },
          { icon: 'info', label: 'About Eventora', to: '/about' },
        ]} />
        <Group rows={[{ icon: 'log-out', label: 'Sign out', danger: true, onPress: async () => { await signOut(); router.replace('/'); } }]} />
        <Text style={styles.version}>Eventora · version 0.1.0</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  me: { flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: colors.surface, padding: 18, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border },
  name: { fontSize: 20, fontWeight: '800', color: colors.text },
  email: { fontSize: 13, color: colors.muted },
  groupTitle: { fontSize: 12, fontWeight: '800', color: colors.muted, letterSpacing: 0.8, textTransform: 'uppercase', marginLeft: 4 },
  group: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 14, paddingVertical: 14 },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  iconBox: { width: 36, height: 36, borderRadius: 11, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  label: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text },
  version: { textAlign: 'center', color: colors.muted, fontSize: 12 },
});
