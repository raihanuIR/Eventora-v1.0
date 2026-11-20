import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Stack, usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../lib/auth';
import { colors, shadow } from '../../lib/theme';
import { Icon, IconName } from '../Icon';
import { UpdateBanner } from '../UpdateBanner';

/** Screens that are tab roots (the tab bar is only shown on these). */
const TAB_ROOTS = ['/', '/events', '/account', '/account/tickets'];

type Tab = { key: string; label: string; icon: IconName; to: string; match: (p: string) => boolean };

function TabBar() {
  const router = useRouter();
  const path = usePathname();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();

  const tabs: Tab[] = [
    { key: 'home', label: 'Home', icon: 'home', to: '/', match: (p) => p === '/' },
    { key: 'explore', label: 'Explore', icon: 'compass', to: '/events', match: (p) => p === '/events' },
    user?.role === 'ADMIN'
      ? { key: 'admin', label: 'Admin', icon: 'bar-chart-2', to: '/admin', match: (p) => p.startsWith('/admin') }
      : { key: 'tickets', label: 'Tickets', icon: 'tag', to: user ? '/account/tickets' : '/login', match: (p) => p === '/account/tickets' },
    { key: 'me', label: user ? 'Profile' : 'Sign in', icon: 'user', to: user ? '/account' : '/login', match: (p) => p === '/account' },
  ];

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {tabs.map((t) => {
        const active = t.match(path);
        return (
          <Pressable key={t.key} onPress={() => !active && router.navigate(t.to as any)} style={styles.tab} android_ripple={{ color: colors.primarySoft, borderless: true, radius: 36 }}>
            <View style={[styles.pill, active && styles.pillActive]}>
              <Icon name={t.icon} size={22} color={active ? colors.primary : colors.muted} />
            </View>
            <Text style={[styles.label, active && { color: colors.primary }]}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The Android app shell: native stack navigation (swipe back, slide transitions) plus a bottom tab bar. */
export function MobileShell() {
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const showTabs = TAB_ROOTS.includes(path);
  // the event page has a full-bleed photo that runs under the status bar
  const edgeToEdge = /^\/events\/\d+$/.test(path);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: edgeToEdge ? 0 : insets.top }}>
      <UpdateBanner />
      <View style={{ flex: 1 }}>
        <Stack
          screenOptions={{
            headerShown: false,
            animation: Platform.OS === 'web' ? 'none' : 'slide_from_right',
            contentStyle: { backgroundColor: colors.bg },
          }}
        />
      </View>
      {showTabs ? <TabBar /> : <View style={{ height: insets.bottom, backgroundColor: colors.surface }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: colors.surface, paddingTop: 8, ...shadow.lift, borderTopWidth: 1, borderTopColor: colors.border },
  tab: { flex: 1, alignItems: 'center', gap: 3 },
  pill: { width: 56, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  pillActive: { backgroundColor: colors.primarySoft },
  label: { fontSize: 11, fontWeight: '700', color: colors.muted },
});
