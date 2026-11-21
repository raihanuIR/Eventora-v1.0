import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useAuth } from '../../lib/auth';
import { colors } from '../../lib/theme';
import { Icon, IconName } from '../Icon';
import { UpdateBanner } from '../UpdateBanner';

/** Screens that are tab roots (the floating bottom bar is shown on these). */
const TAB_ROOTS = ['/', '/events', '/ai', '/account', '/account/tickets'];

type Tab = { key: string; label: string; icon: IconName; to: string; match: (p: string) => boolean };

function AiOrbIcon({ size = 24 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 2.5L14.3 9.2L21 11.5L14.3 13.8L12 20.5L9.7 13.8L3 11.5L9.7 9.2L12 2.5Z"
        fill="#FFFFFF"
      />
      <Path
        d="M19.2 3L20 5.1L22.1 5.9L20 6.7L19.2 8.8L18.4 6.7L16.3 5.9L18.4 5.1L19.2 3Z"
        fill="#FDE68A"
      />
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
      <Pressable
        key={t.key}
        onPress={() => !active && router.navigate(t.to as any)}
        style={styles.tab}
        android_ripple={{ color: colors.primarySoft, borderless: true, radius: 34 }}
      >
        <View style={[styles.iconPill, active && styles.iconPillActive]}>
          <Icon name={t.icon} size={21} color={active ? colors.primary : '#64748B'} />
        </View>
        <Text style={[styles.label, active && { color: colors.primary }]}>{t.label}</Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.dockOuter, { paddingBottom: Math.max(insets.bottom, 10) }]} pointerEvents="box-none">
      <View style={styles.barWrap}>
        <View style={styles.bar}>
          <View style={styles.sideGroup}>{leftTabs.map(renderTab)}</View>
          <View style={styles.centerSpacer} />
          <View style={styles.sideGroup}>{rightTabs.map(renderTab)}</View>
        </View>

        {/* Center raised circular AI button */}
        <Pressable
          onPress={() => !aiActive && router.navigate('/ai' as any)}
          style={styles.aiSlot}
          accessibilityRole="button"
          accessibilityLabel="Open Eventora AI"
        >
          <View style={styles.aiHalo}>
            <LinearGradient
              colors={aiActive ? ['#8B5CF6', '#EC4899', '#F97316'] : ['#09090B', '#1E1B4B', '#312E81']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.aiOrb}
            >
              <AiOrbIcon size={25} />
            </LinearGradient>
          </View>
        </Pressable>
      </View>
    </View>
  );
}

/** The Android app shell: native stack navigation (swipe back, slide transitions) plus a floating bottom tab bar with center AI orb. */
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
  dockOuter: {
    backgroundColor: 'transparent',
    paddingHorizontal: 12,
    paddingTop: 18,
  },
  barWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  bar: {
    width: '100%',
    height: 66,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderRadius: 30,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.9)',
    shadowColor: '#09090B',
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 12,
  },
  sideGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  centerSpacer: {
    width: 72,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  iconPill: {
    width: 44,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPillActive: {
    backgroundColor: colors.primarySoft,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  aiSlot: {
    position: 'absolute',
    top: -20,
    alignSelf: 'center',
    zIndex: 10,
  },
  aiHalo: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#09090B',
    shadowOpacity: 0.22,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 16,
  },
  aiOrb: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
