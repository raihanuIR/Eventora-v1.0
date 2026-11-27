import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import type { Booking, EventSummary, Ticket, Venue } from '@eventora/shared';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { dayMonth, formatDate, formatMoney, formatTime, isPast, seatLabel } from '../../lib/format';
import { CATEGORIES, categoryLook, colors, desk, glass, glassRadius, radius } from '../../lib/theme';
import { FeaturedTicket, HomeRails } from '../../components/Discover';
import { featuredEvent, homeHeadline, upcoming } from '../../lib/discover';
import { Cover } from '../../components/Cover';
import { BrandLogo } from '../../components/Brand';
import { DEMO_PREVIEW_SECTIONS, Venue3DPreview } from '../../components/Venue3DPreview';
import { NextTicketBanner, PendingHoldBanner } from '../../components/HomeBanners';
import { Icon, IconName } from '../../components/Icon';
import { Badge, Button, ErrorState, Skeleton } from '../../components/ui';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

/** Desktop Start Hub: context for new users, next-event / pending-hold resume, quick actions, and featured events. */
export default function DesktopHome() {
  const router = useRouter();
  const { user } = useAuth();
  const [events, setEvents] = useState<EventSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [pending, setPending] = useState<Booking | null>(null);
  const [nextTicket, setNextTicket] = useState<Ticket | null>(null);

  const load = () => {
    setError(null);
    setEvents(null);
    api.events().then(setEvents).catch((e) => setError(e.message));
    api.venues().then(setVenues).catch(() => {});
  };
  useEffect(load, []);

  useEffect(() => {
    if (!user || user.role === 'ADMIN') { setPending(null); setNextTicket(null); return; }
    api.myBookings()
      .then((list) => setPending(list.find((b) => b.status === 'PENDING' && new Date(b.expires_at) > new Date()) ?? null))
      .catch(() => {});
    api.myTickets()
      .then((list) => {
        const upcoming = list.filter((t) => t.status === 'VALID' && (!t.event_date || !isPast(t.event_date)));
        setNextTicket(upcoming[0] ?? null);
      })
      .catch(() => {});
  }, [user]);

  const featured = useMemo(() => (events ?? []).slice(0, 6), [events]);

  const quickActions: { icon: IconName; title: string; sub: string; to: string }[] = useMemo(() => {
    const base: { icon: IconName; title: string; sub: string; to: string }[] = [
      { icon: 'calendar', title: 'Browse events', sub: 'Live seat maps & instant holds', to: '/events' },
      { icon: 'map-pin', title: 'Explore venues', sub: 'Layouts & upcoming schedules', to: '/venues' },
    ];
    if (user?.role === 'STAFF') {
      base.unshift({ icon: 'monitor', title: 'Box office', sub: 'Walk-up quotes & gate check-in', to: '/staff/box-office' });
    } else if (user?.role === 'ORGANIZER') {
      base.unshift({ icon: 'briefcase', title: 'Organizer hub', sub: 'Sales, events & venues', to: '/organizer' });
    } else if (user?.role === 'ADMIN') {
      base.unshift({ icon: 'bar-chart-2', title: 'Admin overview', sub: 'Revenue, users & requests', to: '/admin' });
    } else if (user) {
      base.push({ icon: 'tag', title: 'My tickets', sub: 'View & print QR codes (Ctrl+P)', to: '/account/tickets' });
      base.push({ icon: 'shopping-bag', title: 'Orders', sub: 'Receipts & active holds', to: '/account/orders' });
    }
    return base;
  }, [user]);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: desk.workspace }} contentContainerStyle={styles.page}>
      {/* Hero / Welcome Banner — Glass Signal, restrained for a workspace: precision over spectacle */}
      <LinearGradient colors={['#0A0B10', '#17142a', '#0f1a24']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View pointerEvents="none" style={styles.heroGlowA} />
        <View pointerEvents="none" style={styles.heroGlowB} />
        <View style={{ flex: 1, gap: 10, minWidth: 280, zIndex: 1 }}>
          <View style={styles.heroBrandRow}>
            <BrandLogo size="md" light />
            <View style={styles.pill}>
              <Icon name="zap" size={12} color={glass.cyan} />
              <Text style={styles.pillText}>
                {user ? `Signed in as ${user.role.charAt(0) + user.role.slice(1).toLowerCase()}` : 'Live seat maps · 10-min holds · Printable QR tickets'}
              </Text>
            </View>
          </View>
          <Text style={styles.heroTitle}>
            {user ? (
              <>{greeting()}, <Text style={styles.heroTitleGradient}>{user.name.split(' ')[0]}</Text>.</>
            ) : (
              <>Welcome to <Text style={styles.heroTitleGradient}>Eventora</Text>.</>
            )}
          </Text>
          <Text style={styles.heroSub}>
            {user?.role === 'ADMIN'
              ? 'Monitor platform revenue, review organizer requests, manage users and venues, or jump anywhere with Ctrl+K.'
              : user
                ? 'Pick exact seats on live maps, manage your tickets and receipts, or jump anywhere with Ctrl+K.'
                : 'Discover concerts, talks, matches, and shows. Choose your exact seat on an interactive map and lock it while you pay.'}
          </Text>
          <View style={styles.heroActions}>
            <Pressable onPress={() => router.navigate('/events')} style={({ hovered }: any) => [styles.heroPrimaryBtn, hovered && { opacity: 0.92 }]}>
              <LinearGradient colors={glass.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
              <Icon name="calendar" size={15} color="#fff" />
              <Text style={styles.heroPrimaryText}>Browse events</Text>
            </Pressable>
            {user ? (
              user.role === 'ADMIN' ? (
                <Button title="Admin overview" icon="bar-chart-2" variant="dark" onPress={() => router.navigate('/admin')} />
              ) : (
                <Button title="My tickets" icon="tag" variant="dark" onPress={() => router.navigate('/account/tickets')} />
              )
            ) : (
              <>
                <Button title="Sign in" variant="dark" onPress={() => router.navigate('/login')} />
                <Pressable
                  onPress={() => router.navigate('/register')}
                  style={({ hovered }: any) => [styles.heroGhostBtn, hovered && { backgroundColor: 'rgba(255,255,255,0.22)' }]}
                >
                  <Text style={styles.heroGhostText}>Create account</Text>
                </Pressable>
              </>
            )}
          </View>
        </View>
        <View style={styles.heroModel}>
          <Venue3DPreview sections={DEMO_PREVIEW_SECTIONS} variant="hero" height={190} />
        </View>
      </LinearGradient>

      {/* Active pending hold or next upcoming ticket */}
      {(pending || nextTicket) && (
        <View style={styles.alertsRow}>
          {pending && <PendingHoldBanner booking={pending} onPress={() => router.push(`/checkout/${pending.booking_id}`)} />}
          {nextTicket && <NextTicketBanner ticket={nextTicket} onPress={() => router.navigate('/account/tickets')} />}
        </View>
      )}

      {/* Quick Launch */}
      <View style={styles.section}>
        <Text style={styles.secTitle}>Quick start</Text>
        <View style={styles.quickGrid}>
          {quickActions.map((a) => (
            <Pressable key={a.to} onPress={() => router.navigate(a.to as any)} style={({ hovered }: any) => [styles.quickCard, hovered && { borderColor: colors.primary, backgroundColor: colors.surface }]}>
              <View style={styles.quickIcon}><Icon name={a.icon} size={18} color={colors.primary} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.quickTitle}>{a.title}</Text>
                <Text style={styles.quickSub}>{a.sub}</Text>
              </View>
              <Icon name="chevron-right" size={16} color={colors.muted} />
            </Pressable>
          ))}
        </View>
      </View>

      {/* Categories */}
      <View style={styles.section}>
        <Text style={styles.secTitle}>Browse by category</Text>
        <View style={styles.catRow}>
          {CATEGORIES.filter((c) => c !== 'Other').map((c) => {
            const look = categoryLook(c);
            return (
              <Pressable key={c} onPress={() => router.navigate({ pathname: '/events', params: { category: c } })} style={({ hovered }: any) => [styles.catChip, hovered && { borderColor: colors.primary }]}>
                <LinearGradient colors={look.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.catDot}>
                  <Icon name={look.icon as IconName} size={13} color="#fff" />
                </LinearGradient>
                <Text style={styles.catText}>{c}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Featured ticket and rails: this weekend, next 30 days, under 500 */}
      <View style={styles.section}>
        <View style={styles.secHead}>
          <Text style={styles.secTitle}>{events == null ? 'Coming up' : homeHeadline(events)}</Text>
          <Button title="Open Events Workspace" size="sm" variant="secondary" iconRight="arrow-right" onPress={() => router.navigate('/events')} />
        </View>
        {error ? (
          <ErrorState reason={error} onRetry={load} />
        ) : events == null ? (
          <View style={styles.eventGrid}>
            <Skeleton height={210} style={{ flex: 1, minWidth: 260, borderRadius: radius.lg }} />
            <Skeleton height={210} style={{ flex: 1, minWidth: 260, borderRadius: radius.lg }} />
            <Skeleton height={210} style={{ flex: 1, minWidth: 260, borderRadius: radius.lg }} />
          </View>
        ) : upcoming(events).length === 0 ? (
          <Text style={styles.muted}>No upcoming events available right now.</Text>
        ) : (
          <View style={{ gap: 24 }}>
            {featuredEvent(events) ? (
              <View style={{ flexDirection: 'row', gap: 24, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                <FeaturedTicket event={featuredEvent(events)!} onPress={() => router.push(`/events/${featuredEvent(events)!.event_id}`)} />
                <View style={{ flex: 1, minWidth: 360 }}><HomeRails events={events} columns={3} /></View>
              </View>
            ) : <HomeRails events={events} columns={3} />}
          </View>
        )}
      </View>

      {/* Popular Venues */}
      {venues.length > 0 && (
        <View style={styles.section}>
          <View style={styles.secHead}>
            <Text style={styles.secTitle}>Venues</Text>
            <Button title="All venues" size="sm" variant="ghost" iconRight="arrow-right" onPress={() => router.navigate('/venues')} />
          </View>
          <View style={styles.venueGrid}>
            {venues.slice(0, 4).map((v) => (
              <Pressable key={v.venue_id} onPress={() => router.push(`/venues/${v.venue_id}`)} style={({ hovered }: any) => [styles.venueCard, hovered && { borderColor: colors.primary }]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.cardTitle} numberOfLines={1}>{v.name}</Text>
                  <Text style={styles.cardMeta} numberOfLines={1}>{v.city} · {v.capacity} seats</Text>
                </View>
                <Badge label={`${v.upcoming_events ?? 0} events`} tone="neutral" />
              </Pressable>
            ))}
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 24, gap: 22, paddingBottom: 40, maxWidth: 1240, width: '100%', alignSelf: 'center' },
  hero: { position: 'relative', overflow: 'hidden', borderRadius: radius.xl, padding: 26, flexDirection: 'row', alignItems: 'center', gap: 24 },
  heroGlowA: { position: 'absolute', top: -100, right: -80, width: 260, height: 260, borderRadius: 999, backgroundColor: glass.magenta, opacity: 0.3, ...(Platform.OS === 'web' ? ({ filter: 'blur(80px)' } as any) : null) },
  heroGlowB: { position: 'absolute', bottom: -120, left: -60, width: 240, height: 240, borderRadius: 999, backgroundColor: glass.cyan, opacity: 0.2, ...(Platform.OS === 'web' ? ({ filter: 'blur(90px)' } as any) : null) },
  heroTitleGradient: Platform.select({
    web: { backgroundImage: `linear-gradient(90deg, ${glass.magenta}, ${glass.cyan})`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' } as any,
    default: { color: glass.cyan },
  }),
  heroBrandRow: { flexDirection: 'row', alignItems: 'center', gap: 14, flexWrap: 'wrap', marginBottom: 4 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 999, paddingVertical: 5, paddingHorizontal: 11, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  pillText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  heroTitle: { color: '#fff', fontSize: 30, fontWeight: '700', letterSpacing: -0.8 },
  heroSub: { color: 'rgba(255,255,255,0.82)', fontSize: 14, lineHeight: 21, maxWidth: 640 },
  heroActions: { flexDirection: 'row', gap: 10, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' },
  heroGhostBtn: { paddingHorizontal: 18, height: 42, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  heroGhostText: { color: '#ffffff', fontSize: 14, fontWeight: '700' },
  heroPrimaryBtn: { position: 'relative', overflow: 'hidden', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, height: 42, borderRadius: radius.md },
  heroPrimaryText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  heroModel: { width: 320, borderRadius: glassRadius.lg, overflow: 'hidden', borderWidth: 1, borderColor: glass.panelBorder, flexShrink: 0 },

  alertsRow: { flexDirection: 'row', gap: 14, flexWrap: 'wrap' },
  alertCard: { flex: 1, minWidth: 320, flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: desk.pane, borderRadius: radius.lg, borderWidth: 1, borderColor: desk.line, padding: 14 },
  pendingCard: { borderColor: colors.warning },
  alertIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  alertKicker: { fontSize: 10, fontWeight: '600', letterSpacing: 0.8, color: colors.muted },
  alertTitle: { fontSize: 15, fontWeight: '700', color: colors.text, marginTop: 1 },
  alertMeta: { fontSize: 12, color: colors.muted, marginTop: 1 },

  section: { gap: 12 },
  secHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  secTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  muted: { color: colors.muted, fontSize: 13 },

  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  quickCard: { flex: 1, minWidth: 220, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: desk.pane, borderRadius: radius.lg, borderWidth: 1, borderColor: desk.line, padding: 14 },
  quickIcon: { width: 38, height: 38, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  quickTitle: { fontSize: 14, fontWeight: '600', color: colors.text },
  quickSub: { fontSize: 12, color: colors.muted, marginTop: 1 },

  catRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catChip: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: desk.pane, borderWidth: 1, borderColor: desk.line, borderRadius: 999, paddingVertical: 6, paddingLeft: 7, paddingRight: 14 },
  catDot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  catText: { fontSize: 13, fontWeight: '700', color: colors.text },

  eventGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  eventCard: { width: '31.8%' as any, minWidth: 260, flexGrow: 1, backgroundColor: desk.pane, borderRadius: radius.lg, borderWidth: 1, borderColor: desk.line, overflow: 'hidden' },
  cardTop: { flex: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', padding: 10 },
  datePill: { backgroundColor: 'rgba(11,16,32,0.72)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  datePillText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  cardBody: { padding: 14, gap: 4 },
  cardTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  cardMeta: { fontSize: 12, color: colors.muted },
  cardFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  cardPrice: { fontSize: 14, fontWeight: '600', color: colors.text },

  venueGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  venueCard: { flex: 1, minWidth: 220, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: desk.pane, borderRadius: radius.lg, borderWidth: 1, borderColor: desk.line, padding: 14 },
});
