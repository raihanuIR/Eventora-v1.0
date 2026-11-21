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
        <View style={[styles.iconBox, active && styles.iconBoxActive]}>
          <Icon name={t.icon} size={22} color={active ? '#E11D48' : '#5B6B8C'} />
        </View>
        <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>
          {t.label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.dockOverlay, { paddingBottom: Math.max(insets.bottom, 10) }]} pointerEvents="box-none">
      <View style={styles.barWrap} pointerEvents="box-none">
        {/* Frosted translucent floating pill bar overlapping content */}
        <View style={styles.bar}>
          <View style={styles.sideGroup}>{leftTabs.map(renderTab)}</View>
          <View style={styles.centerSpacer} />
          <View style={styles.sideGroup}>{rightTabs.map(renderTab)}</View>
        </View>

        {/* Center raised circular dark-navy AI orb sitting over the top edge */}
        <Pressable
          onPress={() => !aiActive && router.navigate('/ai' as any)}
          style={styles.aiSlot}
          accessibilityRole="button"
          accessibilityLabel="Open Eventora AI"
        >
          <View style={styles.aiOuterRing}>
            <LinearGradient
              colors={aiActive ? ['#8B5CF6', '#EC4899', '#F97316'] : ['#060D1E', '#0B1633', '#091229']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.aiOrb}
            >
              <AiOrbIcon size={26} />
            </LinearGradient>
          </View>
        </Pressable>
      </View>
    </View>
  );
}

/** The Android app shell: native stack navigation plus a frosted floating bottom dock overlapping content with center AI orb. */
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
            contentStyle: { backgroundColor: colors.bg, paddingBottom: showTabs ? 92 : 0 },
          }}
        />
      </View>
      {showTabs ? <TabBar /> : <View style={{ height: insets.bottom, backgroundColor: colors.surface }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  dockOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 10,
    zIndex: 50,
  },
  barWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingTop: 22,
  },
  bar: {
    width: '100%',
    height: 70,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.86)',
    borderRadius: 34,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    shadowColor: '#0F172A',
    shadowOpacity: 0.14,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 14,
  },
  sideGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  centerSpacer: {
    width: 78,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  iconBox: {
    width: 44,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxActive: {
    backgroundColor: 'rgba(251, 146, 60, 0.16)',
  },
  label: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#5B6B8C',
  },
  labelActive: {
    color: '#E11D48',
    fontWeight: '700',
  },
  aiSlot: {
    position: 'absolute',
    top: 0,
    alignSelf: 'center',
    zIndex: 20,
  },
  aiOuterRing: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#060D1E',
    shadowOpacity: 0.28,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 18,
  },
  aiOrb: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
