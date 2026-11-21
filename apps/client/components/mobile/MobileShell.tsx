import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Stack, usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useAuth } from '../../lib/auth';
import { colors } from '../../lib/theme';
import { Icon, IconName } from '../Icon';
import { UpdateBanner } from '../UpdateBanner';

/** Screens that are tab roots (the floating bottom bar is shown on these). */
const TAB_ROOTS = ['/', '/events', '/account', '/account/tickets'];

const ACTIVE = '#F04444';
const INACTIVE = '#5C6B8A';

type Tab = { key: string; label: string; icon: IconName; to: string; match: (p: string) => boolean };

/** Crisp white AI sparkle inside the dark circular center orb. */
function AiSparkIcon({ size = 28 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M10.5 3.2L12.5 9L18.3 11L12.5 13L10.5 18.8L8.5 13L2.7 11L8.5 9L10.5 3.2Z" fill="#FFFFFF" />
      <Path d="M18.6 13.5L19.5 16.1L22.1 17L19.5 17.9L18.6 20.5L17.7 17.9L15.1 17L17.7 16.1L18.6 13.5Z" fill="#FFFFFF" />
      <Path d="M18 2.5L18.6 4.4L20.5 5L18.6 5.6L18 7.5L17.4 5.6L15.5 5L17.4 4.4L18 2.5Z" fill="#FFFFFF" />
    </Svg>
  );
}

/**
 * Builds the exact full-pill SVG path with a smooth curved center U-cradle
 * hugging the floating circular center orb with a uniform ~8px gap.
 */
function buildNotchedPillPath(w: number, h: number, notchDepth: number) {
  const r = h / 2;
  const cx = w / 2;
  const halfSpan = Math.min(62, Math.max(52, w * 0.165));
  const c1 = halfSpan * 0.62;
  const c2 = halfSpan * 0.56;

  return [
    `M ${r} 0`,
    `L ${cx - halfSpan} 0`,
    `C ${cx - c1} 0, ${cx - c2} ${notchDepth}, ${cx} ${notchDepth}`,
    `C ${cx + c2} ${notchDepth}, ${cx + c1} 0, ${cx + halfSpan} 0`,
    `L ${w - r} 0`,
    `A ${r} ${r} 0 0 1 ${w - r} ${h}`,
    `L ${r} ${h}`,
    `A ${r} ${r} 0 0 1 ${r} 0`,
    'Z',
  ].join(' ');
}

function TabBar() {
  const router = useRouter();
  const path = usePathname();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();

  const barW = Math.max(300, Math.min(winW - 20, 520));
  const barH = 74;
  const orbSize = 66;
  const topRise = 36; // ~55% of the dark circle rises cleanly above the white bar
  const notchDepth = 38; // shallow smooth cradle hugging the lower ~45% of the orb with ~8px gap
  const svgPad = 14; // room for soft drop shadow around the SVG pill

  const pillD = buildNotchedPillPath(barW, barH, notchDepth);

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
          <Icon name={t.icon} size={22} color={active ? ACTIVE : INACTIVE} />
        </View>
        <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>
          {t.label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.dock, { paddingBottom: Math.max(insets.bottom, 8) + 4 }]} pointerEvents="box-none">
      <View style={[styles.shell, { width: barW, height: topRise + barH }]} pointerEvents="box-none">
        {/* Curved notched frosted-white pill SVG */}
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: topRise - svgPad,
            left: -svgPad,
            width: barW + svgPad * 2,
            height: barH + svgPad * 2,
          }}
        >
          <Svg
            width={barW + svgPad * 2}
            height={barH + svgPad * 2}
            viewBox={`${-svgPad} ${-svgPad} ${barW + svgPad * 2} ${barH + svgPad * 2}`}
          >
            {/* Layered soft elevation shadow that works identically on Android & Web */}
            <Path d={pillD} fill="rgba(15, 23, 42, 0.04)" transform="translate(0, 7)" />
            <Path d={pillD} fill="rgba(15, 23, 42, 0.06)" transform="translate(0, 3)" />
            <Path
              d={pillD}
              fill="rgba(255, 255, 255, 0.94)"
              stroke="rgba(226, 232, 240, 0.85)"
              strokeWidth={1.2}
            />
          </Svg>
        </View>

        {/* Tab buttons aligned inside the left & right wings of the notched pill */}
        <View style={[styles.tabsRow, { top: topRise, height: barH }]}>
          <View style={styles.wing}>{leftTabs.map(renderTab)}</View>
          <View style={{ width: 82 }} />
          <View style={styles.wing}>{rightTabs.map(renderTab)}</View>
        </View>

        {/* Dark circular center AI button nested inside the curved U-cradle */}
        <Pressable
          onPress={() => !aiActive && router.navigate('/ai' as any)}
          style={({ pressed }) => [
            styles.orb,
            {
              width: orbSize,
              height: orbSize,
              borderRadius: orbSize / 2,
              left: (barW - orbSize) / 2,
              top: 0,
            },
            aiActive && styles.orbActive,
            pressed && { transform: [{ scale: 0.95 }] },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Open Eventora AI"
        >
          <View style={styles.orbInnerRing}>
            <AiSparkIcon size={28} />
          </View>
        </Pressable>
      </View>
    </View>
  );
}

/** Android app shell: native stack + curved-notch floating bottom bar with center AI orb. */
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

const styles = StyleSheet.create({
  dock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    zIndex: 50,
  },
  shell: {
    position: 'relative',
  },
  tabsRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  wing: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    // Web/WebView: no square tap highlight or focus box around the pressed tab.
    ...(Platform.OS === 'web'
      ? ({ outlineStyle: 'none', outlineWidth: 0, WebkitTapHighlightColor: 'transparent' } as any)
      : {}),
  },
  iconBox: {
    width: 44,
    height: 34,
    borderRadius: 17, // exact half-height: always a clean pill, never squared off
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxActive: {
    backgroundColor: 'rgba(254, 240, 224, 0.92)',
  },
  label: {
    fontSize: 12,
    fontWeight: '500',
    color: INACTIVE,
    letterSpacing: -0.1,
  },
  labelActive: {
    color: ACTIVE,
    fontWeight: '700',
  },
  orb: {
    position: 'absolute',
    backgroundColor: '#060D1E',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#1E293B',
    shadowColor: '#060D1E',
    shadowOpacity: 0.34,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 14,
  },
  orbActive: {
    backgroundColor: '#1E1B4B',
    borderColor: '#EC4899',
  },
  orbInnerRing: {
    width: '92%',
    height: '92%',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
