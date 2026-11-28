import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { API_URL } from '../../lib/config';
import { useAuth } from '../../lib/auth';
import { getItem, setItem } from '../../lib/storage';
import { colors, desk, radius } from '../../lib/theme';
import { Icon } from '../Icon';
import { BrandLogo } from '../Brand';
import { Avatar } from '../ui';
import { CommandPalette } from './CommandPalette';
import { ShortcutsModal } from './ShortcutsModal';
import { UpdateBanner } from '../UpdateBanner';
import { navFor } from './nav';

const drag = { WebkitAppRegion: 'drag' } as any;
const noDrag = { WebkitAppRegion: 'no-drag' } as any;

/** Polls the API so the status bar can show whether the server is reachable. */
function useApiStatus() {
  const [state, setState] = useState<{ online: boolean | null; ms: number | null }>({ online: null, ms: null });
  useEffect(() => {
    let alive = true;
    const ping = async () => {
      const t0 = Date.now();
      try {
        const c = new AbortController();
        const timer = setTimeout(() => c.abort(), 4000);
        const r = await fetch(`${API_URL}/api/health`, { signal: c.signal });
        clearTimeout(timer);
        if (alive) setState({ online: r.ok, ms: Date.now() - t0 });
      } catch { if (alive) setState({ online: false, ms: null }); }
    };
    ping();
    const id = setInterval(ping, 10000);
    return () => { alive = false; clearInterval(id); };
  }, []);
  return state;
}

function useClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 15000); return () => clearInterval(id); }, []);
  return now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function TitleBar({ onSearch }: { onSearch: () => void }) {
  const router = useRouter();
  const { user } = useAuth();
  return (
    <View style={[styles.title, drag]}>
      <Pressable onPress={() => router.navigate('/')} style={[styles.brand, noDrag]}>
        <BrandLogo size="sm" light tag="Desktop" />
      </Pressable>
      <View style={{ flex: 1, alignItems: 'center' }}>
        <Pressable onPress={onSearch} style={({ hovered }: any) => [styles.search, noDrag, hovered && { backgroundColor: desk.chromeInputHover }]}>
          <Icon name="search" size={16} color={desk.sidebarText} />
          <Text style={styles.searchText}>Search events, pages, actions…</Text>
          <View style={styles.key}><Text style={styles.keyText}>Ctrl K</Text></View>
        </Pressable>
      </View>
      <View style={[styles.who, noDrag]}>
        {user ? (
          <Pressable onPress={() => router.navigate('/account/profile')} style={styles.chip}>
            <Avatar name={user.name} size={22} />
            <Text style={styles.chipText}>{user.name.split(' ')[0]}</Text>
          </Pressable>
        ) : (
          <Pressable onPress={() => router.navigate('/login')} style={styles.signin}><Text style={styles.signinText}>Sign in</Text></Pressable>
        )}
      </View>
      {/* space for the Windows minimise / maximise / close buttons */}
      <View style={{ width: 140 }} />
    </View>
  );
}

function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const router = useRouter();
  const path = usePathname();
  const { user, signOut } = useAuth();
  const sections = navFor(user?.role ?? null);
  const isActive = (to: string, exact?: boolean) =>
    exact
      ? path === to
      : path === to || path.startsWith(to + '/') || (to === '/admin/events' && path.startsWith('/organizer/events/'));

  return (
    <View style={[styles.side, { width: collapsed ? desk.sidebarCollapsed : desk.sidebarWidth }]}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: 8, paddingBottom: 8 }} showsVerticalScrollIndicator={false}>
        {sections.map((sec) => (
          <View key={sec.title} style={{ marginBottom: 10 }}>
            {!collapsed && <Text style={styles.secTitle}>{sec.title}</Text>}
            {sec.items.map((i) => {
              const active = isActive(i.to, i.exact);
              return (
                <Pressable
                  key={i.to}
                  onPress={() => router.navigate(i.to as any)}
                  {...({ title: collapsed ? i.label : undefined } as any)}
                  style={({ hovered }: any) => [styles.item, collapsed && { justifyContent: 'center', paddingHorizontal: 0 }, hovered && { backgroundColor: desk.sidebarHover }, active && { backgroundColor: desk.sidebarActive }]}
                >
                  {active && <View style={styles.bar} />}
                  <Icon name={i.icon} size={18} color={active ? '#fff' : desk.sidebarText} />
                  {!collapsed && <Text style={[styles.itemText, active && { color: '#fff' }]}>{i.label}</Text>}
                </Pressable>
              );
            })}
          </View>
        ))}
      </ScrollView>

      <View style={styles.foot}>
        {user ? (
          <View style={[styles.userCard, collapsed && { justifyContent: 'center', padding: 6 }]}>
            <Avatar name={user.name} size={30} />
            {!collapsed && (
              <View style={{ flex: 1 }}>
                <Text style={styles.userName} numberOfLines={1}>{user.name}</Text>
                <Text style={styles.userRole}>{user.role.charAt(0) + user.role.slice(1).toLowerCase()}</Text>
              </View>
            )}
            {!collapsed && (
              <Pressable onPress={async () => { await signOut(); router.replace('/'); }} hitSlop={8} {...({ title: 'Sign out' } as any)}>
                <Icon name="log-out" size={16} color={desk.sidebarText} />
              </Pressable>
            )}
          </View>
        ) : (
          !collapsed && <Pressable onPress={() => router.navigate('/login')} style={styles.signBtn}><Text style={styles.signBtnText}>Sign in</Text></Pressable>
        )}
        <Pressable onPress={onToggle} style={({ hovered }: any) => [styles.collapse, hovered && { backgroundColor: desk.sidebarHover }]} {...({ title: 'Collapse sidebar (Ctrl+B)' } as any)}>
          <Icon name={collapsed ? 'chevrons-right' : 'chevrons-left'} size={16} color={desk.sidebarMuted} />
          {!collapsed && <Text style={styles.collapseText}>Collapse</Text>}
        </Pressable>
      </View>
    </View>
  );
}

function StatusBar({ onShortcuts }: { onShortcuts: () => void }) {
  const path = usePathname();
  const { user } = useAuth();
  const { online, ms } = useApiStatus();
  const time = useClock();
  // Only the installed app knows its version; the ?ui=desktop browser preview shows none.
  const version: string | undefined = typeof window !== 'undefined' ? (window as any).eventoraDesktop?.version : undefined;
  return (
    <View style={styles.status}>
      <View style={styles.sItem}>
        <View style={[styles.dot, { backgroundColor: online == null ? '#f59e0b' : online ? '#22c55e' : '#ef4444' }]} />
        <Text style={styles.sText}>{online == null ? 'Connecting…' : online ? `Server online${ms != null ? ` · ${ms} ms` : ''}` : 'Server offline'}</Text>
      </View>
      <Text style={styles.sText}>{path}</Text>
      <View style={{ flex: 1 }} />
      <Pressable onPress={onShortcuts} hitSlop={6}>
        <Text style={styles.sText}>Shortcuts (Ctrl+/)</Text>
      </Pressable>
      <Text style={styles.sText}>{user ? `${user.email} · ${user.role.toLowerCase()}` : 'Not signed in'}</Text>
      <Text style={styles.sText}>Eventora Desktop{version ? ` · v${version}` : ''}</Text>
      <Text style={styles.sText}>{time}</Text>
    </View>
  );
}

/** The Windows software window: title bar, sidebar, workspace and status bar. */
export function DesktopShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { user } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [palette, setPalette] = useState(false);
  const [shortcuts, setShortcuts] = useState(false);
  const router = useRouter();

  // native menu (Help > ...) navigates inside the app without reloading it
  useEffect(() => {
    const bridge = (window as any).eventoraDesktop;
    if (!bridge?.onNavigate) return;
    return bridge.onNavigate((to: string) => router.navigate(to as any));
  }, [router]);

  useEffect(() => { getItem('desk-collapsed').then((v) => setCollapsed(v === '1')); }, []);
  const toggle = useCallback(() => setCollapsed((c) => { setItem('desk-collapsed', c ? '0' : '1'); return !c; }), []);

  // keyboard shortcuts: Ctrl+K palette, Ctrl+B sidebar, Ctrl+P print, Ctrl+/ help, Ctrl+1..4 nav
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const quick: Record<string, string> =
      user?.role === 'ADMIN'
        ? { '1': '/events', '2': '/venues', '3': '/admin', '4': '/admin/bookings' }
        : { '1': '/events', '2': '/venues', '3': '/account/tickets', '4': '/account/orders' };
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'k') { e.preventDefault(); setPalette((p) => !p); }
      else if (k === 'b') { e.preventDefault(); toggle(); }
      else if (k === '/') { e.preventDefault(); setShortcuts((s) => !s); }
      else if (k === 'p') {
        e.preventDefault();
        const ev = new CustomEvent('eventora:print', { cancelable: true });
        if (window.dispatchEvent(ev)) window.print();
      } else if (quick[k]) {
        e.preventDefault();
        router.navigate(quick[k] as any);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle, router, user?.role]);

  const authScreen = path === '/login' || path === '/register';

  return (
    <View style={{ flex: 1, backgroundColor: desk.workspace }}>
      <TitleBar onSearch={() => setPalette(true)} />
      <UpdateBanner />
      <View style={{ flex: 1, flexDirection: 'row' }}>
        {!authScreen && <Sidebar collapsed={collapsed} onToggle={toggle} />}
        <View style={{ flex: 1, minWidth: 0 }}>{children}</View>
      </View>
      <StatusBar onShortcuts={() => setShortcuts(true)} />
      <CommandPalette open={palette} onClose={() => setPalette(false)} onOpenShortcuts={() => setShortcuts(true)} />
      <ShortcutsModal open={shortcuts} onClose={() => setShortcuts(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  title: { height: desk.titlebarHeight, backgroundColor: desk.titlebar, flexDirection: 'row', alignItems: 'center', paddingLeft: 14 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, width: 200 },
  logo: { width: 26, height: 26, borderRadius: 7, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  brandText: { color: '#fff', fontWeight: '700', fontSize: 15, letterSpacing: -0.2 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, width: 560, maxWidth: '100%', height: 36, borderRadius: 10, paddingHorizontal: 14, backgroundColor: desk.chromeInput, borderWidth: 1, borderColor: desk.chromeBorder },
  searchText: { flex: 1, color: desk.sidebarText, fontSize: 14 },
  key: { borderWidth: 1, borderColor: '#3a3a46', borderRadius: 5, paddingHorizontal: 7, paddingVertical: 2 },
  keyText: { color: desk.sidebarText, fontSize: 12, fontWeight: '700' },
  who: { paddingHorizontal: 10 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4, paddingLeft: 4, paddingRight: 11, borderRadius: 999, backgroundColor: desk.chromeInput },
  chipText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  signin: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 7, backgroundColor: colors.primary },
  signinText: { color: '#fff', fontWeight: '700', fontSize: 13 },

  side: { backgroundColor: desk.sidebar, borderRightWidth: 1, borderRightColor: desk.chromeBorder },
  secTitle: { color: desk.sidebarMuted, fontSize: 11, fontWeight: '700', letterSpacing: 0.9, textTransform: 'uppercase', paddingHorizontal: 18, paddingTop: 14, paddingBottom: 6 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 8, paddingHorizontal: 12, height: 38, borderRadius: radius.sm, position: 'relative' },
  itemText: { color: desk.sidebarText, fontSize: 14, fontWeight: '600' },
  bar: { position: 'absolute', left: -8, top: 8, bottom: 8, width: 3, borderRadius: 2, backgroundColor: colors.primary },
  foot: { padding: 10, gap: 8, borderTopWidth: 1, borderTopColor: desk.chromeBorder },
  userCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 9, borderRadius: radius.md, backgroundColor: desk.chromeInput },
  userName: { color: '#fff', fontWeight: '700', fontSize: 13 },
  userRole: { color: desk.sidebarMuted, fontSize: 12 },
  signBtn: { alignItems: 'center', paddingVertical: 10, borderRadius: radius.sm, backgroundColor: colors.primary },
  signBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  collapse: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 34, borderRadius: radius.sm },
  collapseText: { color: desk.sidebarMuted, fontSize: 13, fontWeight: '600' },

  status: { height: 28, backgroundColor: desk.statusbar, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 14 },
  sItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  sText: { color: desk.sidebarText, fontSize: 12 },
});
