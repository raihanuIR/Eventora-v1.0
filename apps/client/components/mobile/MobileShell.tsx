import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Stack, usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useAuth } from '../../lib/auth';
import { colors } from '../../lib/theme';
import { Icon, IconName } from '../Icon';
import { UpdateBanner } from '../UpdateBanner';

/** Screens that are tab roots (the floating bottom bar is shown on these). */
const TAB_ROOTS = ['/', '/events', '/ai', '/account', '/account/tickets'];

/** Space screens should leave at the bottom so their last item clears the floating bar. */
export const MOBILE_TAB_SPACE = 120;

const ACTIVE = '#EF4444';
const INACTIVE = '#5B6A99';

type Tab = { key: string; label: string; icon: IconName; to: string; match: (p: string) => boolean };

/** Bold white AI sparkle shown inside the dark center orb. */
function AiSparkIcon({ size = 30 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M10.5 3.5L12.4 9.1L18 11L12.4 12.9L10.5 18.5L8.6 12.9L3 11L8.6 9.1L10.5 3.5Z" fill="#FFFFFF" />
      <Path d="M18.5 13.5L19.4 16.1L22 17L19.4 17.9L18.5 20.5L17.6 17.9L15 17L17.6 16.1L18.5 13.5Z" fill="#FFFFFF" />
      <Path d="M18 2.5L18.6 4.4L20.5 5L18.6 5.6L18 7.5L17.4 5.6L15.5 5L17.4 4.4L18 2.5Z" fill="#FFFFFF" />
    </Svg>
  );
}

function TabBar() {
  const router = useRouter();
  const path = usePathname();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();

  const leftTabs: Tab[] = [
    { key: 'home', label: 'Home', icon: 'home', to: '/', match: (p) => p === '/' },
    { key: 'explore', label: 'Explore', icon: 'compass', to: '/events', match: (p) => p === '/events' },
  ];
  const rightTabs: Tab[] = [
    user?.role === 'ADMIN'
      ? { key: 'admin', label: 'Admin', icon: 'bar-chart-2', to: '/admin', match: (p) => p.startsWith('/admin') }
      : { key: 'tickets', label: 'Tickets', icon: 'tag', to: user ? '/account/tickets' : '/login', match: (p) => p === '/account/tickets' },
    { key: 'me', label: user ? 'Profile' : 'Sign in', icon: 'user', to: user ? '/account' : '/login', match: (p) => p === '/account' },
  ];
  const aiActive = path === '/ai';

  const renderTab = (t: Tab) => {
    const active = t.match(path);
    return (
      <Pressable key={t.key} onPress={() => !active && router.navigate(t.to as any)} style={styles.tab}>
        <View style={[styles.iconBox, active && styles.iconBoxActive]}>
          <Icon name={t.icon} size={24} color={active ? ACTIVE : INACTIVE} />
        </View>
        <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>
          {t.label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.dock, { paddingBottom: Math.max(insets.bottom, 8) + 6 }]} pointerEvents="box-none">
      <View style={styles.shell} pointerEvents="box-none">
        {/* outer white rim */}
        <View style={styles.rim}>
          {/* frosted glass bar */}
          <View style={styles.glass}>
            {leftTabs.map(renderTab)}
            <View style={styles.centerGap} />
            {rightTabs.map(renderTab)}
          </View>
        </View>

        {/* solid navy center orb sitting on the top edge */}
        <Pressable
          onPress={() => !aiActive && router.navigate('/ai' as any)}
          style={({ pressed }) => [styles.orb, aiActive && styles.orbActive, pressed && { transform: [{ scale: 0.95 }] }]}
          accessibilityRole="button"
          accessibilityLabel="Open Eventora AI"
        >
          <AiSparkIcon size={30} />
        </Pressable>
      </View>
    </View>
  );
}

/** Android app shell: native stack + floating frosted bottom bar with a center AI orb (content scrolls underneath). */
export function MobileShell() {
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const showTabs = TAB_ROOTS.includes(path);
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

const ORB = 64;
const BAR_H = 70;

const styles = StyleSheet.create({
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 10, zIndex: 50 },
  shell: { paddingTop: ORB / 2, justifyContent: 'flex-end' },
  rim: {
    borderRadius: 34,
    padding: 3,
    backgroundColor: 'rgba(255,255,255,0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.95)',
    shadowColor: '#0F172A',
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  glass: {
    height: BAR_H,
    borderRadius: 31,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    backgroundColor: 'rgba(255,255,255,0.62)',
  },
  centerGap: { width: ORB + 18 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, paddingTop: 2 },
  iconBox: { width: 56, height: 34, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  iconBoxActive: { backgroundColor: 'rgba(253, 220, 196, 0.85)' },
  label: { fontSize: 13, fontWeight: '500', color: INACTIVE, letterSpacing: -0.1 },
  labelActive: { color: ACTIVE, fontWeight: '800' },
  orb: {
    position: 'absolute',
    top: 0,
    alignSelf: 'center',
    width: ORB,
    height: ORB,
    borderRadius: ORB / 2,
    backgroundColor: '#0B1120',
    borderWidth: 2,
    borderColor: 'rgba(203, 213, 225, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0B1120',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 14,
  },
  orbActive: { backgroundColor: '#1E1B4B', borderColor: '#F472B6' },
});
