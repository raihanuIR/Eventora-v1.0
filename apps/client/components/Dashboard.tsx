import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { colors, desk, radius, shadow, font } from '../lib/theme';
import { getMode } from '../lib/mode';
import { AppBar } from './mobile/AppBar';
import { useBreakpoint } from '../hooks/useBreakpoint';
import { Icon, IconName } from './Icon';
import { Container } from './Layout';
import { Card } from './ui';

export interface NavItem { label: string; to: string; icon: IconName; exact?: boolean }

/** Sidebar layout used by the account, organizer and admin areas. Each area wraps its pages in this. */
export function DashboardShell({
  title, subtitle, items, children,
}: { title: string; subtitle?: string; items: NavItem[]; children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const { isDesktop } = useBreakpoint();
  const mode = getMode();
  const active = (i: NavItem) => (i.exact ? path === i.to : path === i.to || path.startsWith(i.to + '/'));

  // Desktop software: the sidebar lives in the window shell, so this is just the workspace.
  if (mode === 'desktop') {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: desk.workspace }} contentContainerStyle={{ padding: 24, gap: 18, paddingBottom: 40 }}>
        {children}
      </ScrollView>
    );
  }
  // Mobile app: app bar, section chips and a scrolling body.
  if (mode === 'mobile') {
    return (
      <View style={{ flex: 1 }}>
        <AppBar title={title} />
        <View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 10 }}>
            {items.map((i) => (
              <Pressable key={i.to} onPress={() => router.replace(i.to as any)} style={[styles.pill, active(i) && { backgroundColor: colors.ink, borderColor: colors.ink }]}>
                <Icon name={i.icon} size={15} color={active(i) ? '#fff' : colors.textSoft} />
                <Text style={[styles.pillText, active(i) && { color: '#fff' }]}>{i.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>{children}</ScrollView>
      </View>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ flexGrow: 1 }}>
      <Container style={{ paddingTop: 28, paddingBottom: 48 }}>
        <View style={[{ gap: 24 }, isDesktop && { flexDirection: 'row', alignItems: 'flex-start' }]}>
          {isDesktop ? (
            <View style={styles.side}>
              <View style={{ paddingHorizontal: 12, paddingBottom: 12 }}>
                <Text style={styles.sideTitle}>{title}</Text>
                {subtitle ? <Text style={styles.sideSub}>{subtitle}</Text> : null}
              </View>
              {items.map((i) => (
                <Pressable key={i.to} onPress={() => router.push(i.to as any)} style={({ hovered }: any) => [styles.item, hovered && { backgroundColor: colors.surfaceAlt }, active(i) && { backgroundColor: colors.primarySoft }]}>
                  <Icon name={i.icon} size={18} color={active(i) ? colors.primary : colors.muted} />
                  <Text style={[styles.itemText, active(i) && { color: colors.primary }]}>{i.label}</Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              <Text style={styles.sideTitle}>{title}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {items.map((i) => (
                  <Pressable key={i.to} onPress={() => router.push(i.to as any)} style={[styles.pill, active(i) && { backgroundColor: colors.ink, borderColor: colors.ink }]}>
                    <Icon name={i.icon} size={15} color={active(i) ? '#fff' : colors.textSoft} />
                    <Text style={[styles.pillText, active(i) && { color: '#fff' }]}>{i.label}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          )}
          <View style={{ flex: 1, minWidth: 0, gap: 20 }}>{children}</View>
        </View>
      </Container>
    </ScrollView>
  );
}

export function DashHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  const mode = getMode();
  const desktop = mode === 'desktop';
  const mobile = mode === 'mobile';
  return (
    <View style={[styles.head, mobile && { flexDirection: 'column', alignItems: 'stretch', gap: 10 }]}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={[styles.h1, desktop && { fontSize: 22 }, mobile && { fontSize: 24 }]}>{title}</Text>
        {subtitle ? <Text style={styles.sub}>{subtitle}</Text> : null}
      </View>
      {action}
    </View>
  );
}

/**
 * A number with its label above it. No icon square: icons are for navigation cards. `trend` (for example
 * "+3 vs last week") shows only when the screen has the data for it.
 */
export function StatCard({ label, value, hint, trend, onPress }: { icon?: IconName; label: string; value: string; hint?: string; tone?: 'primary' | 'success' | 'warning' | 'accent'; trend?: { text: string; up?: boolean }; onPress?: () => void }) {
  const body = (
    <>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
      {trend ? <Text style={[styles.statHint, { color: trend.up === false ? colors.danger : colors.success, fontWeight: '600' }]}>{trend.up === false ? '▼' : '▲'} {trend.text}</Text> : null}
      {hint ? <Text style={styles.statHint}>{hint}</Text> : null}
    </>
  );
  if (!onPress) return <View style={styles.stat}>{body}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={`${label}: ${value}`} style={({ hovered }: any) => [styles.stat, hovered && { borderColor: colors.primary }]}>
      {body}
    </Pressable>
  );
}

/** Row of stat cards that wraps on small screens. */
export function StatRow({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>{children}</View>;
}

/** Simple panel with a title row. */
export function Panel({ title, action, children, pad = true }: { title?: string; action?: React.ReactNode; children: React.ReactNode; pad?: boolean }) {
  return (
    <Card style={{ padding: 0, overflow: 'hidden' }}>
      {title ? (
        <View style={styles.panelHead}>
          <Text style={styles.panelTitle}>{title}</Text>
          {action}
        </View>
      ) : null}
      <View style={pad ? { padding: 20, gap: 14 } : undefined}>{children}</View>
    </Card>
  );
}

const styles = StyleSheet.create({
  side: { width: 250, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 12, gap: 2, ...shadow.card, ...({ position: 'sticky', top: 88 } as any) },
  sideTitle: { fontSize: 18, fontWeight: '700', color: colors.text, letterSpacing: -0.3 },
  sideSub: { fontSize: 12, color: colors.muted, marginTop: 2 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 11, borderRadius: radius.md },
  itemText: { fontWeight: '600', color: colors.textSoft, fontSize: 14 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 14, paddingVertical: 9, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  pillText: { fontWeight: '600', fontSize: 13, color: colors.textSoft },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  h1: { fontSize: 30, fontFamily: font.display, color: colors.text, letterSpacing: -0.6 },
  sub: { fontSize: 15, color: colors.muted },
  stat: { flexGrow: 1, flexBasis: 200, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 18, paddingVertical: 16, gap: 4 },
  statLabel: { fontSize: 13, color: colors.muted, fontWeight: '500' },
  statValue: { fontSize: 30, fontFamily: font.display, color: colors.text, letterSpacing: -0.5 },
  statHint: { fontSize: 12, color: colors.muted },
  panelHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: colors.border },
  panelTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
});
