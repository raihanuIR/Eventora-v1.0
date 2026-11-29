import React, { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { usePathname, useRouter } from 'expo-router';
import { useAuth } from '../lib/auth';
import { colors, radius, shadow } from '../lib/theme';
import { useBreakpoint } from '../hooks/useBreakpoint';
import { Icon, IconName } from './Icon';
import { BrandLogo } from './Brand';
import { Avatar, Button } from './ui';

export function Logo({ onPress, light }: { onPress?: () => void; light?: boolean }) {
  return (
    <Pressable onPress={onPress} style={styles.logo} accessibilityRole="link">
      <BrandLogo size="md" light={light} />
    </Pressable>
  );
}

const NAV = [
  { label: 'Events', to: '/events' },
  { label: 'Venues', to: '/venues' },
  { label: 'Eventora AI', to: '/ai' },
  { label: 'How it works', to: '/how-it-works' },
  { label: 'Download', to: '/download' },
];

const isActive = (path: string, to: string) => (to === '/' ? path === '/' : path === to || path.startsWith(to + '/'));

function NavLink({ label, to, active }: { label: string; to: string; active: boolean }) {
  const router = useRouter();
  return (
    <Pressable onPress={() => router.push(to as any)} style={({ hovered }: any) => [styles.link, hovered && { backgroundColor: colors.surfaceAlt }]}>
      <Text style={[styles.linkText, active && { color: colors.primary }]}>{label}</Text>
      {active && <View style={styles.underline} />}
    </Pressable>
  );
}

type MenuItem = { icon: IconName; label: string; to: string };

/** The signed-in links for a role: shared by the account menu and the phone menu. */
function accountItems(role: string): MenuItem[] {
  const all: (MenuItem & { show: boolean })[] = [
    { icon: 'tag', label: 'My tickets', to: '/account/tickets', show: role !== 'ADMIN' },
    { icon: 'shopping-bag', label: 'Orders', to: '/account/orders', show: role !== 'ADMIN' },
    { icon: 'user', label: 'Profile & security', to: '/account/profile', show: true },
    { icon: 'briefcase', label: 'Organizer dashboard', to: '/organizer', show: role === 'ORGANIZER' },
    { icon: 'bar-chart-2', label: 'Admin dashboard', to: '/admin', show: role === 'ADMIN' },
    { icon: 'camera', label: 'Scan tickets', to: '/staff', show: role === 'STAFF' || role === 'ADMIN' },
    { icon: 'monitor', label: 'Box office', to: '/staff/box-office', show: role === 'STAFF' || role === 'ORGANIZER' || role === 'ADMIN' },
  ];
  return all.filter((i) => i.show);
}

const SITE_PAGES: MenuItem[] = [
  { icon: 'calendar', label: 'Events', to: '/events' },
  { icon: 'map-pin', label: 'Venues', to: '/venues' },
  { icon: 'zap', label: 'Eventora AI', to: '/ai' },
  { icon: 'download', label: 'Download the app', to: '/download' },
  { icon: 'book-open', label: 'How it works', to: '/how-it-works' },
  { icon: 'help-circle', label: 'FAQ', to: '/faq' },
  { icon: 'info', label: 'About', to: '/about' },
  { icon: 'mail', label: 'Contact us', to: '/contact' },
];

function AccountMenu() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const { width } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  if (!user) return null;

  const items = accountItems(user.role);
  const go = (to: string) => { setOpen(false); router.push(to as any); };
  const right = Math.max(16, (width - 1180) / 2 + 16);

  return (
    <>
      <Pressable onPress={() => setOpen(true)} style={({ hovered }: any) => [styles.user, hovered && { backgroundColor: colors.surfaceAlt }]}>
        <Avatar name={user.name} size={30} />
        <Text style={styles.userName}>{user.name.split(' ')[0]}</Text>
        <Icon name="chevron-down" size={16} color={colors.muted} />
      </Pressable>
      <Modal transparent visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} />
        <View style={[styles.menu, { right }]}>
          <View style={styles.menuHead}>
            <Avatar name={user.name} size={40} />
            <View style={{ flex: 1 }}>
              <Text style={styles.menuName} numberOfLines={1}>{user.name}</Text>
              <Text style={styles.menuEmail} numberOfLines={1}>{user.email}</Text>
            </View>
          </View>
          {items.map((i) => (
            <Pressable key={i.to} onPress={() => go(i.to)} style={({ hovered }: any) => [styles.menuItem, hovered && { backgroundColor: colors.surfaceAlt }]}>
              <Icon name={i.icon} size={17} color={colors.textSoft} />
              <Text style={styles.menuText}>{i.label}</Text>
            </Pressable>
          ))}
          <View style={styles.menuDivider} />
          <Pressable onPress={async () => { setOpen(false); await signOut(); router.replace('/'); }} style={({ hovered }: any) => [styles.menuItem, hovered && { backgroundColor: colors.surfaceAlt }]}>
            <Icon name="log-out" size={17} color={colors.danger} />
            <Text style={[styles.menuText, { color: colors.danger }]}>Log out</Text>
          </Pressable>
        </View>
      </Modal>
    </>
  );
}

/** Phone-width website: every page the top bar has no room for, plus the links for the signed-in role. */
function PhoneMenu() {
  const router = useRouter();
  const path = usePathname();
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const go = (to: string) => { setOpen(false); router.push(to as any); };

  const row = (i: MenuItem) => {
    const active = path === i.to;
    return (
      <Pressable key={i.to} onPress={() => go(i.to)} accessibilityRole="link" style={[styles.sheetItem, active && { backgroundColor: colors.primarySoft }]}>
        <Icon name={i.icon} size={19} color={active ? colors.primary : colors.textSoft} />
        <Text style={[styles.sheetText, active && { color: colors.primary }]}>{i.label}</Text>
      </Pressable>
    );
  };

  return (
    <>
      <Pressable onPress={() => setOpen(true)} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Open menu">
        <Icon name="menu" size={24} color={colors.text} />
      </Pressable>
      <Modal visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.sheet}>
          <View style={styles.sheetHead}>
            <Logo onPress={() => go('/')} />
            <Pressable onPress={() => setOpen(false)} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Close menu">
              <Icon name="x" size={24} color={colors.text} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.sheetBody}>
            {user ? (
              <>
                <View style={styles.sheetUser}>
                  <Avatar name={user.name} size={40} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.menuName} numberOfLines={1}>{user.name}</Text>
                    <Text style={styles.menuEmail} numberOfLines={1}>{user.email}</Text>
                  </View>
                </View>
                {accountItems(user.role).map(row)}
                <View style={styles.menuDivider} />
              </>
            ) : null}
            {SITE_PAGES.map(row)}
            <View style={styles.menuDivider} />
            {user ? (
              <Pressable onPress={async () => { setOpen(false); await signOut(); router.replace('/'); }} accessibilityRole="button" style={styles.sheetItem}>
                <Icon name="log-out" size={19} color={colors.danger} />
                <Text style={[styles.sheetText, { color: colors.danger }]}>Log out</Text>
              </Pressable>
            ) : (
              <View style={{ gap: 10, padding: 12 }}>
                <Button title="Log in" variant="secondary" onPress={() => go('/login')} />
                <Button title="Sign up" onPress={() => go('/register')} />
              </View>
            )}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

/** Sticky top bar. On phones it shows the logo, a login button and a menu; the bottom bar covers the main tabs. */
export function Header() {
  const router = useRouter();
  const path = usePathname();
  const { user, loading } = useAuth();
  const { isPhone } = useBreakpoint();

  return (
    <View style={styles.bar}>
      <View style={styles.inner}>
        <Logo onPress={() => router.push('/')} />
        {!isPhone && (
          <View style={styles.nav}>
            {NAV.map((n) => <NavLink key={n.to} {...n} active={isActive(path, n.to) || (n.to === '/events' && path.startsWith('/checkout'))} />)}
          </View>
        )}
        <View style={styles.right}>
          {loading ? null : user ? (
            !isPhone && <AccountMenu />
          ) : (
            <>
              {!isPhone && <Button title="Log in" size="sm" variant="ghost" onPress={() => router.push('/login')} />}
              <Button title={isPhone ? 'Log in' : 'Sign up'} size="sm" onPress={() => router.push(isPhone ? '/login' : '/register')} />
            </>
          )}
          {isPhone && <PhoneMenu />}
        </View>
      </View>
    </View>
  );
}

/** Phone-only bottom navigation. */
export function BottomNav() {
  const router = useRouter();
  const path = usePathname();
  const { user } = useAuth();
  const { isPhone } = useBreakpoint();
  if (!isPhone) return null;

  const items: { label: string; icon: IconName; to: string; match: (p: string) => boolean }[] = [
    { label: 'Home', icon: 'home', to: '/', match: (p) => p === '/' },
    { label: 'Events', icon: 'search', to: '/events', match: (p) => p.startsWith('/events') || p.startsWith('/venues') || p.startsWith('/checkout') },
    user?.role === 'ADMIN'
      ? { label: 'Admin', icon: 'bar-chart-2', to: '/admin', match: (p) => p.startsWith('/admin') }
      : { label: 'Tickets', icon: 'tag', to: user ? '/account/tickets' : '/login', match: (p) => p.startsWith('/account/tickets') || p.startsWith('/confirmation') },
    { label: user ? 'Account' : 'Log in', icon: 'user', to: user ? '/account' : '/login', match: (p) => (p.startsWith('/account') && !p.startsWith('/account/tickets')) || p.startsWith('/login') || p.startsWith('/register') || p.startsWith('/organizer') || (user?.role !== 'ADMIN' && p.startsWith('/admin')) || p.startsWith('/staff') },
  ];
  return (
    <View style={styles.bottom}>
      {items.map((i) => {
        const active = i.match(path);
        return (
          <Pressable key={i.label} onPress={() => router.push(i.to as any)} style={styles.tab}>
            <Icon name={i.icon} size={22} color={active ? colors.primary : colors.muted} />
            <Text style={[styles.tabText, active && { color: colors.primary }]}>{i.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border, zIndex: 10, ...(Platform.OS === 'web' ? ({ position: 'sticky', top: 0 } as any) : null) },
  inner: { flexDirection: 'row', alignItems: 'center', gap: 24, width: '100%', maxWidth: 1180, alignSelf: 'center', paddingHorizontal: 16, minHeight: 64 },
  logo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoMark: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  brand: { color: colors.text, fontSize: 20, fontWeight: '700', letterSpacing: -0.4 },
  nav: { flexDirection: 'row', gap: 2, flex: 1, marginLeft: 12 },
  link: { paddingHorizontal: 14, paddingVertical: 20, position: 'relative' },
  linkText: { color: colors.textSoft, fontWeight: '600', fontSize: 14 },
  underline: { position: 'absolute', left: 14, right: 14, bottom: 0, height: 3, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: colors.primary },
  right: { flexDirection: 'row', gap: 8, alignItems: 'center', marginLeft: 'auto' },
  user: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5, paddingLeft: 5, paddingRight: 10, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  userName: { color: colors.text, fontWeight: '600' },
  menu: { position: 'absolute', top: 66, width: 270, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, paddingVertical: 6, ...shadow.lift },
  menuHead: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderBottomWidth: 1, borderBottomColor: colors.border, marginBottom: 4 },
  menuName: { fontWeight: '600', color: colors.text },
  menuEmail: { color: colors.muted, fontSize: 12 },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 11 },
  menuText: { color: colors.text, fontWeight: '600', fontSize: 14 },
  menuDivider: { height: 1, backgroundColor: colors.border, marginVertical: 4 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md },
  sheet: { flex: 1, backgroundColor: colors.surface },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 64, paddingLeft: 16, paddingRight: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  sheetBody: { padding: 8, paddingBottom: 32 },
  sheetUser: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  sheetItem: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 12, minHeight: 48, borderRadius: radius.md },
  sheetText: { color: colors.text, fontWeight: '600', fontSize: 16 },
  bottom: { flexDirection: 'row', backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, paddingBottom: 6, paddingTop: 8 },
  tab: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: 2 },
  tabText: { fontSize: 11, fontWeight: '700', color: colors.muted },
});
