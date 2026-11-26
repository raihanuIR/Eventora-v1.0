import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MotiView } from 'moti';
import { useRouter } from 'expo-router';
import type { Booking, EventSummary, Ticket, Venue } from '@eventora/shared';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { isPast } from '../lib/format';
import { colors, font, glass, glassRadius, radius } from '../lib/theme';
import { homeHeadline, liveCategories, upcoming, type Suggestion } from '../lib/discover';
import { useBreakpoint } from '../hooks/useBreakpoint';
import { Container, Grid, Page, Section, SectionTitle } from '../components/Layout';
import { HomeRails, SearchBox } from '../components/Discover';
import { DEMO_PREVIEW_SECTIONS, Venue3DPreview } from '../components/Venue3DPreview';
import { VenueCard } from '../components/VenueCard';
import { NextTicketBanner, PendingHoldBanner } from '../components/HomeBanners';
import { Icon } from '../components/Icon';
import { Button, EmptyState, Skeleton } from '../components/ui';

function WebHome() {
  const router = useRouter();
  const { user } = useAuth();
  const { columns, isPhone, isDesktop } = useBreakpoint();
  const [events, setEvents] = useState<EventSummary[] | null>(null);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [pending, setPending] = useState<Booking | null>(null);
  const [nextTicket, setNextTicket] = useState<Ticket | null>(null);

  useEffect(() => {
    api.events().then(setEvents).catch(() => setEvents([]));
    api.venues().then(setVenues).catch(() => {});
  }, []);

  useEffect(() => {
    if (!user || user.role === 'ADMIN') { setPending(null); setNextTicket(null); return; }
    api.myBookings()
      .then((list) => setPending(list.find((b) => b.status === 'PENDING' && new Date(b.expires_at) > new Date()) ?? null))
      .catch(() => {});
    api.myTickets()
      .then((list) => setNextTicket(list.find((t) => t.status === 'VALID' && (!t.event_date || !isPast(t.event_date))) ?? null))
      .catch(() => {});
  }, [user]);

  const all = events ?? [];
  const headline = useMemo(() => homeHeadline(all), [events]); // eslint-disable-line react-hooks/exhaustive-deps
  const cats = useMemo(() => liveCategories(all), [events]); // eslint-disable-line react-hooks/exhaustive-deps
  const liveCount = useMemo(() => upcoming(all).length, [events]); // eslint-disable-line react-hooks/exhaustive-deps

  const search = (q: string) => router.push({ pathname: '/events', params: q ? { q } : {} });
  const pick = (s: Suggestion) => {
    if (s.kind === 'event') router.push(`/events/${s.id}`);
    else if (s.kind === 'venue') router.push(`/venues/${s.id}`);
    else router.push({ pathname: '/events', params: { category: String(s.id) } });
  };

  return (
    <Page bg={glass.bg}>
      {/* Hero: Glass Signal — near-black ground, violet→cyan gradient, a real live 3D seat model as the proof, not an illustration. */}
      <View style={{ backgroundColor: glass.bg }}>
        <Container style={{ paddingVertical: isPhone ? 48 : 88 }}>
          <View style={[{ gap: 44 }, isDesktop && { flexDirection: 'row', alignItems: 'center' }]}>
            <MotiView
              from={{ opacity: 0, translateY: 14 }}
              animate={{ opacity: 1, translateY: 0 }}
              transition={{ type: 'timing', duration: 500 } as any}
              style={{ flex: 1, gap: 18, zIndex: 20 }}
            >
              <Text style={styles.heroEyebrow}>LIVE SEAT LOCKING</Text>
              <Text style={[styles.headline, isPhone && { fontSize: 34, lineHeight: 40 }]}>{events == null ? ' ' : headline}</Text>
              <Text style={styles.sub}>Claim your exact seat while it is held just for you — or run the room yourself with the same live seat map, built for organizers.</Text>
              <View style={{ maxWidth: 600 }}>
                <SearchBox events={all} venues={venues} onSubmit={search} onPick={pick} onDark />
              </View>
              {cats.length > 0 && (
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  {cats.slice(0, 6).map((c) => (
                    <Pressable key={c.category} onPress={() => router.push({ pathname: '/events', params: { category: c.category } })} style={({ hovered }: any) => [styles.heroChip, hovered && { backgroundColor: 'rgba(255,255,255,0.14)' }]}>
                      <Text style={styles.heroChipText}>{c.category} · {c.count}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
              <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap', marginTop: 6 }}>
                <Pressable onPress={() => router.push('/events')} style={({ hovered }: any) => [styles.ctaPrimary, hovered && { opacity: 0.92 }]}>
                  <LinearGradient colors={glass.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
                  <Text style={styles.ctaPrimaryText}>Browse live events</Text>
                  <Icon name="arrow-right" size={16} color="#fff" />
                </Pressable>
                <Pressable onPress={() => router.push('/register')} style={({ hovered }: any) => [styles.ctaGhost, hovered && { borderColor: glass.violet }]}>
                  <Text style={styles.ctaGhostText}>For organizers</Text>
                </Pressable>
              </View>
            </MotiView>

            {isDesktop && (
              <MotiView
                from={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: 'timing', duration: 650, delay: 120 } as any}
                style={{ flex: 1, minWidth: 0 }}
              >
                <View style={styles.heroModelCard}>
                  <Venue3DPreview sections={DEMO_PREVIEW_SECTIONS} variant="hero" height={440} />
                  {liveCount > 0 && (
                    <MotiView
                      from={{ opacity: 0.55 }}
                      animate={{ opacity: 1 }}
                      transition={{ type: 'timing', duration: 1400, loop: true, repeatReverse: true } as any}
                      style={styles.liveBadge}
                    >
                      <View style={styles.liveDot} />
                      <Text style={styles.liveBadgeText}>{liveCount} event{liveCount === 1 ? '' : 's'} live right now</Text>
                    </MotiView>
                  )}
                </View>
              </MotiView>
            )}
          </View>
        </Container>
      </View>

      {/* Active seat hold and next upcoming ticket */}
      {(pending || nextTicket) && (
        <Container style={{ paddingTop: 20 }}>
          <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap' }}>
            {pending && <PendingHoldBanner booking={pending} onPress={() => router.push(`/checkout/${pending.booking_id}`)} />}
            {nextTicket && <NextTicketBanner ticket={nextTicket} onPress={() => router.push('/account/tickets')} />}
          </View>
        </Container>
      )}

      {/* Rails: only the ones that have events */}
      <Section style={{ backgroundColor: glass.bg }}>
        {events == null ? (
          <Grid items={Array.from({ length: columns })} columns={columns} render={() => <Skeleton height={340} dark style={{ borderRadius: radius.lg }} />} />
        ) : (
          <MotiView from={{ opacity: 0, translateY: 12 }} animate={{ opacity: 1, translateY: 0 }} transition={{ type: 'timing', duration: 450 } as any}>
            <HomeRails events={all} columns={columns} compact={isPhone} dark />
            {upcoming(all).length === 0 ? (
              <EmptyState dark icon="calendar" title="No events yet" text="New events show up here as soon as they are published." />
            ) : null}
            <Pressable onPress={() => router.push('/events')} style={({ hovered }: any) => [styles.darkLink, hovered && { opacity: 0.75 }, { marginTop: 8 }]}>
              <Text style={styles.darkLinkText}>View all events</Text>
              <Icon name="arrow-right" size={14} color={glass.cyan} />
            </Pressable>
          </MotiView>
        )}
      </Section>

      {/* How booking works: three numbered steps, no icon tiles */}
      <Section style={{ backgroundColor: glass.bgRaised }}>
        <SectionTitle
          dark
          title="How booking works"
          right={(
            <Pressable onPress={() => router.push('/how-it-works')} style={({ hovered }: any) => [styles.darkLink, hovered && { opacity: 0.75 }]}>
              <Text style={styles.darkLinkText}>Read more</Text>
              <Icon name="arrow-right" size={14} color={glass.cyan} />
            </Pressable>
          )}
        />
        <Grid
          items={[
            { n: '1', title: 'Choose your exact seat', text: 'A live map shows what is free right now.' },
            { n: '2', title: 'We hold it while you pay', text: 'Ten minutes, so nobody can take your seat.' },
            { n: '3', title: 'Walk in with your phone', text: 'Show your QR at the door. One scan per ticket.' },
          ]}
          columns={isPhone ? 1 : 3}
          render={(f, i) => (
            <MotiView
              from={{ opacity: 0, translateY: 10 }}
              animate={{ opacity: 1, translateY: 0 }}
              transition={{ type: 'timing', duration: 400, delay: i * 80 } as any}
              style={styles.step}
            >
              <Text style={styles.stepNum}>{f.n}</Text>
              <Text style={styles.stepTitle}>{f.title}</Text>
              <Text style={styles.stepText}>{f.text}</Text>
            </MotiView>
          )}
        />
      </Section>

      {/* Venues */}
      {venues.length > 0 && (
        <Section style={{ backgroundColor: glass.bg }}>
          <SectionTitle
            dark
            title="Popular venues"
            subtitle="See what is on at each venue."
            right={(
              <Pressable onPress={() => router.push('/venues')} style={({ hovered }: any) => [styles.darkLink, hovered && { opacity: 0.75 }]}>
                <Text style={styles.darkLinkText}>All venues</Text>
                <Icon name="arrow-right" size={14} color={glass.cyan} />
              </Pressable>
            )}
          />
          <Grid items={venues.slice(0, columns)} columns={columns} render={(v) => <VenueCard venue={v} onPress={() => router.push(`/venues/${v.venue_id}`)} />} />
        </Section>
      )}

      {/* Organizer call to action */}
      <Section>
        <View style={styles.cta}>
          <LinearGradient colors={['#15131f', glass.violet, glass.cyan]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} locations={[0, 0.55, 1]} style={[StyleSheet.absoluteFill, { opacity: 0.9 }]} />
          <View style={{ flex: 1, gap: 8 }}>
            <Text style={[styles.ctaTitle, isPhone && { fontSize: 26 }]}>Hosting an event?</Text>
            <Text style={styles.ctaText}>Draw your venue, set a price for each seat type and watch sales as they happen.</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            <Button title="Create an account" variant="light" size="lg" onPress={() => router.push('/register')} />
            <Button title="Contact us" variant="secondary" size="lg" onPress={() => router.push('/contact')} />
          </View>
        </View>
      </Section>
    </Page>
  );
}

const styles = StyleSheet.create({
  heroEyebrow: { color: glass.cyan, fontWeight: '700', fontSize: 12, letterSpacing: 2.5 },
  headline: { color: '#fff', fontSize: 56, lineHeight: 62, fontFamily: font.display, letterSpacing: -1.5, maxWidth: 640 },
  sub: { color: 'rgba(255,255,255,0.78)', fontSize: 15, maxWidth: 560, lineHeight: 22 },
  heroChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: glass.panelBorder },
  heroChipText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  ctaPrimary: { position: 'relative', overflow: 'hidden', paddingHorizontal: 22, paddingVertical: 14, borderRadius: glassRadius.md, flexDirection: 'row', alignItems: 'center', gap: 8 },
  ctaPrimaryText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  ctaGhost: { paddingHorizontal: 22, paddingVertical: 14, borderRadius: glassRadius.md, borderWidth: 1, borderColor: glass.panelBorder, backgroundColor: 'rgba(255,255,255,0.04)' },
  ctaGhostText: { color: glass.text, fontWeight: '700', fontSize: 15 },
  heroModelCard: { position: 'relative', borderRadius: glassRadius.xl, borderWidth: 1, borderColor: glass.panelBorder, overflow: 'hidden' },
  liveBadge: { position: 'absolute', right: 16, top: 16, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(10,11,16,0.72)', borderWidth: 1, borderColor: glass.panelBorder, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: glass.cyan },
  liveBadgeText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  step: { backgroundColor: glass.panel, borderRadius: glassRadius.lg, padding: 24, gap: 6, borderWidth: 1, borderColor: glass.panelBorder, flex: 1 },
  stepNum: { fontFamily: font.display, fontSize: 44, color: glass.violet, lineHeight: 48 },
  stepTitle: { fontSize: 18, fontWeight: '600', color: '#fff' },
  stepText: { fontSize: 15, color: glass.muted, lineHeight: 23 },
  darkLink: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  darkLinkText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  cta: { position: 'relative', overflow: 'hidden', backgroundColor: colors.ink, borderRadius: radius.xl, padding: 36, flexDirection: 'row', alignItems: 'center', gap: 24, flexWrap: 'wrap' },
  ctaTitle: { color: '#fff', fontSize: 32, fontFamily: font.display, letterSpacing: -0.6 },
  ctaText: { color: 'rgba(255,255,255,0.85)', fontSize: 16, lineHeight: 24, maxWidth: 520 },
});

// switcher: each interface (website / mobile app / desktop software) has its own screen
import { getMode } from '../lib/mode';
import MobileHome from '../views/mobile/Home';
import DesktopHome from '../views/desktop/Home';
export default function Home() {
  const mode = getMode();
  return mode === 'mobile' ? <MobileHome /> : mode === 'desktop' ? <DesktopHome /> : <WebHome />;
}
