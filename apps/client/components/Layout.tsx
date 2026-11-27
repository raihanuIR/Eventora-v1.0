import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useBreakpoint } from '../hooks/useBreakpoint';
import { SITE } from '../lib/site';
import { colors, desk } from '../lib/theme';
import { getMode } from '../lib/mode';
import { Icon } from './Icon';
import { BrandLogo } from './Brand';
import { AppBar } from './mobile/AppBar';

/** Centers content to a readable width with responsive side padding. */
export function Container({ children, style, max = 1180 }: { children: React.ReactNode; style?: ViewStyle; max?: number }) {
  const { isPhone } = useBreakpoint();
  return (
    <View style={[{ width: '100%', maxWidth: max, alignSelf: 'center', paddingHorizontal: isPhone ? 16 : 24 }, style]}>
      {children}
    </View>
  );
}

/**
 * Scrollable page. Website: with footer. Mobile app: plain scroll area. Desktop software: workspace pane.
 * `bottomBar` stays pinned under the scroll area (checkout bars).
 */
export function Page({
  children, footer = true, bottomBar, max, overlay, bg: bgOverride,
}: { children: React.ReactNode; footer?: boolean; bottomBar?: React.ReactNode; max?: number; overlay?: React.ReactNode; bg?: string }) {
  const mode = getMode();
  const bg = bgOverride ?? (mode === 'desktop' ? desk.workspace : colors.bg);
  return (
    <View style={{ flex: 1, backgroundColor: bg }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }}>
        <View style={{ flex: 1 }}>
          {max ? <Container max={max}>{children}</Container> : children}
        </View>
        {footer && mode === 'website' && <SiteFooter />}
      </ScrollView>
      {bottomBar}
      {overlay}
    </View>
  );
}

/** Dark banner at the top of inner pages. */
export function PageHero({
  title, subtitle, crumbs, children,
}: { title: string; subtitle?: string; crumbs?: { label: string; to?: string }[]; children?: React.ReactNode }) {
  const router = useRouter();
  const { isPhone } = useBreakpoint();
  const mode = getMode();

  if (mode === 'mobile') {
    return (
      <View style={{ backgroundColor: colors.bg }}>
        <AppBar title="" back={!!crumbs && crumbs.length > 1} />
        <View style={{ paddingHorizontal: 20, paddingBottom: 12 }}>
          <Text style={{ fontSize: 30, fontWeight: '700', color: colors.text, letterSpacing: -0.8 }}>{title}</Text>
          {subtitle ? <Text style={{ fontSize: 14, color: colors.muted, marginTop: 4 }}>{subtitle}</Text> : null}
          {children}
        </View>
      </View>
    );
  }
  if (mode === 'desktop') {
    return (
      <View style={{ backgroundColor: desk.pane, borderBottomWidth: 1, borderBottomColor: desk.line, paddingHorizontal: 24, paddingVertical: 16, gap: 2 }}>
        <Text style={{ fontSize: 20, fontWeight: '700', color: colors.text, letterSpacing: -0.4 }}>{title}</Text>
        {subtitle ? <Text style={{ fontSize: 13, color: colors.muted }}>{subtitle}</Text> : null}
        {children}
      </View>
    );
  }
  return (
    <LinearGradient colors={['#0f0f12', '#2b121b', '#4c0519']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
      <Container style={{ paddingTop: isPhone ? 28 : 44, paddingBottom: isPhone ? 28 : 44, gap: 10 }}>
        {crumbs && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {crumbs.map((c, i) => (
              <React.Fragment key={c.label}>
                {i > 0 && <Icon name="chevron-right" size={14} color="rgba(255,255,255,0.5)" />}
                <Pressable disabled={!c.to} onPress={() => c.to && router.push(c.to as any)}>
                  <Text style={{ color: c.to ? 'rgba(255,255,255,0.75)' : '#fff', fontSize: 13, fontWeight: '600' }}>{c.label}</Text>
                </Pressable>
              </React.Fragment>
            ))}
          </View>
        )}
        <Text style={[styles.heroTitle, isPhone && { fontSize: 30 }]}>{title}</Text>
        {subtitle ? <Text style={styles.heroSub}>{subtitle}</Text> : null}
        {children}
      </Container>
    </LinearGradient>
  );
}

export function Section({ children, style, tint }: { children: React.ReactNode; style?: ViewStyle; tint?: boolean }) {
  const { isPhone } = useBreakpoint();
  return (
    <View style={[{ paddingVertical: isPhone ? 36 : 56, backgroundColor: tint ? colors.surface : 'transparent' }, style]}>
      <Container>{children}</Container>
    </View>
  );
}

export function SectionTitle({ title, subtitle, right, dark }: { title: string; subtitle?: string; right?: React.ReactNode; dark?: boolean }) {
  return (
    <View style={styles.sectionRow}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={[styles.sectionTitle, dark && { color: '#fff' }]}>{title}</Text>
        {subtitle ? <Text style={[styles.sectionSub, dark && { color: 'rgba(255,255,255,0.6)' }]}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

/** Responsive grid built from rows (works the same on web and native). */
export function Grid<T>({ items, columns, gap = 20, render }: { items: T[]; columns: number; gap?: number; render: (item: T, i: number) => React.ReactNode }) {
  const rows: T[][] = [];
  items.forEach((it, i) => { if (i % columns === 0) rows.push([]); rows[rows.length - 1].push(it); });
  return (
    <View style={{ gap }}>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row', gap }}>
          {row.map((it, c) => <View key={c} style={{ flex: 1, minWidth: 0 }}>{render(it, r * columns + c)}</View>)}
          {Array.from({ length: columns - row.length }).map((_, k) => <View key={`p${k}`} style={{ flex: 1 }} />)}
        </View>
      ))}
    </View>
  );
}

function FooterLink({ label, to }: { label: string; to: string }) {
  const router = useRouter();
  return (
    <Pressable onPress={() => router.push(to as any)}>
      {({ hovered }: any) => <Text style={[styles.footLink, hovered && { color: '#fff' }]}>{label}</Text>}
    </Pressable>
  );
}

export function SiteFooter() {
  const { isPhone } = useBreakpoint();
  return (
    <View style={styles.footer}>
      <Container>
        <View style={[styles.footCols, isPhone && { flexDirection: 'column', gap: 28 }]}>
          <View style={[{ flex: 1.6, gap: 10 }, isPhone && styles.footStack]}>
            <BrandLogo size="md" light />
            <Text style={styles.footText}>Book live events with real-time seat selection. Your seat is held while you pay, so nobody can take the one you chose.</Text>
          </View>
          <View style={[styles.footCol, isPhone && styles.footStack]}>
            <Text style={styles.footHead}>Explore</Text>
            <FooterLink label="All events" to="/events" />
            <FooterLink label="Venues" to="/venues" />
            <FooterLink label="Concerts" to="/events?category=Concert" />
            <FooterLink label="Sports" to="/events?category=Sports" />
          </View>
          <View style={[styles.footCol, isPhone && styles.footStack]}>
            <Text style={styles.footHead}>Help</Text>
            <FooterLink label="How it works" to="/how-it-works" />
            <FooterLink label="FAQ" to="/faq" />
            <FooterLink label="Download the app" to="/download" />
            <FooterLink label="Contact us" to="/contact" />
          </View>
          <View style={[styles.footCol, isPhone && styles.footStack]}>
            <Text style={styles.footHead}>Company</Text>
            <FooterLink label="About" to="/about" />
            <FooterLink label="Log in" to="/login" />
            <FooterLink label="Create account" to="/register" />
          </View>
        </View>
        <View style={styles.footBottom}>
          <Text style={styles.footSmall}>© {new Date().getFullYear()} {SITE.name}. A BUBT Rupnagar Campus project.</Text>
        </View>
      </Container>
    </View>
  );
}

const styles = StyleSheet.create({
  heroTitle: { color: '#fff', fontSize: 42, fontWeight: '700', letterSpacing: -1 },
  heroSub: { color: 'rgba(255,255,255,0.8)', fontSize: 17, lineHeight: 26, maxWidth: 640 },
  sectionRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 22, gap: 12 },
  sectionTitle: { color: colors.text, fontSize: 28, fontWeight: '700', letterSpacing: -0.6 },
  sectionSub: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  footer: { backgroundColor: colors.ink, paddingTop: 48, paddingBottom: 24, marginTop: 24 },
  footCols: { flexDirection: 'row', gap: 32 },
  footCol: { flex: 1, gap: 10 },
  footStack: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
  footBrand: { color: '#fff', fontSize: 22, fontWeight: '700', letterSpacing: -0.4 },
  footText: { color: 'rgba(255,255,255,0.6)', fontSize: 14, lineHeight: 22, maxWidth: 340 },
  footHead: { color: '#fff', fontWeight: '700', fontSize: 14, marginBottom: 2 },
  footLink: { color: 'rgba(255,255,255,0.6)', fontSize: 14 },
  footBottom: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.12)', marginTop: 36, paddingTop: 18 },
  footSmall: { color: 'rgba(255,255,255,0.45)', fontSize: 13 },
});
