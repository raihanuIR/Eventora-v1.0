import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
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
      {/* Hero: the 3D auditorium IS the ground, full-bleed, text floating directly over it. No card, no box. */}
      <View style={styles.heroFull}>
        {isDesktop && (
          <View style={StyleSheet.absoluteFill}>
            <Venue3DPreview sections={DEMO_PREVIEW_SECTIONS} variant="hero" height={720} />
          </View>
        )}
        <LinearGradient
          colors={['rgba(6,5,9,0.97)', 'rgba(6,5,9,0.72)', 'rgba(6,5,9,0.15)', 'rgba(6,5,9,0.85)']}
          locations={[0, 0.38, 0.6, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        <View pointerEvents="none" style={styles.heroGlowA} />
        <View pointerEvents="none" style={styles.heroGlowB} />

        <Container style={{ paddingVertical: isPhone ? 56 : 120 }}>
          <MotiView
            from={{ opacity: 0, translateY: 18 }}
            animate={{ opacity: 1, translateY: 0 }}
            transition={{ type: 'timing', duration: 550 } as any}
            style={{ gap: 20, maxWidth: 720, zIndex: 20 }}
          >
            <View style={styles.liveStrip}>
              <MotiView
                from={{ opacity: 0.4, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1.1 }}
                transition={{ type: 'timing', duration: 900, loop: true, repeatReverse: true } as any}
                style={styles.liveDotBig}
              />
              <Text style={styles.heroEyebrow}>LIVE SEAT LOCKING{liveCount > 0 ? ` · ${liveCount} EVENT${liveCount === 1 ? '' : 'S'} RIGHT NOW` : ''}</Text>
            </View>
            <Text style={[styles.headline, isPhone && { fontSize: 42, lineHeight: 46 }]}>
              {events == null ? ' ' : (() => {
                const words = headline.split(' ');
                const last = words.pop();
                return <>{words.length ? `${words.join(' ')} ` : ''}<Text style={styles.headlineGradient}>{last}</Text></>;
              })()}
            </Text>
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
            <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap', marginTop: 8 }}>
              <Pressable onPress={() => router.push('/events')} style={({ hovered, pressed }: any) => [styles.ctaGlowWrap, hovered && { transform: [{ scale: 1.03 }] }, pressed && { transform: [{ scale: 0.97 }] }]}>
                <View style={styles.ctaGlow} />
                <View style={styles.ctaPrimary}>
                  <LinearGradient colors={glass.gradientBold} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
                  <Text style={styles.ctaPrimaryText}>Browse live events</Text>
                  <Icon name="arrow-right" size={16} color="#fff" />
                </View>
              </Pressable>
              <Pressable onPress={() => router.push('/register')} style={({ hovered, pressed }: any) => [styles.ctaGhost, hovered && { borderColor: glass.cyan }, pressed && { transform: [{ scale: 0.97 }] }]}>
                <Text style={styles.ctaGhostText}>For organizers</Text>
              </Pressable>
            </View>
          </MotiView>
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
        <View style={{ position: 'relative' }}>
          {!isPhone && <View pointerEvents="none" style={styles.stepConnector} />}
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
        </View>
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
          <LinearGradient colors={['#0d0712', glass.magenta, glass.cyan]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} locations={[0, 0.55, 1]} style={[StyleSheet.absoluteFill, { opacity: 0.9 }]} />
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
  heroFull: { position: 'relative', overflow: 'hidden', backgroundColor: glass.bg, minHeight: 720 },
  heroGlowA: { position: 'absolute', top: -180, right: -160, width: 520, height: 520, borderRadius: 999, backgroundColor: glass.violet, opacity: 0.35, ...(Platform.OS === 'web' ? ({ filter: 'blur(120px)' } as any) : null) },
  heroGlowB: { position: 'absolute', bottom: -220, left: -140, width: 480, height: 480, borderRadius: 999, backgroundColor: glass.cyan, opacity: 0.22, ...(Platform.OS === 'web' ? ({ filter: 'blur(140px)' } as any) : null) },
  liveStrip: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  liveDotBig: { width: 10, height: 10, borderRadius: 5, backgroundColor: glass.magenta },
  heroEyebrow: { color: glass.cyan, fontWeight: '700', fontSize: 12, letterSpacing: 2.5 },
  headline: { color: '#fff', fontSize: 68, lineHeight: 72, fontFamily: font.display, letterSpacing: -2, maxWidth: 720 },
  headlineGradient: Platform.select({
    web: { backgroundImage: `linear-gradient(90deg, ${glass.magenta}, ${glass.cyan})`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' } as any,
    default: { color: glass.violet },
  }),
  sub: { color: 'rgba(255,255,255,0.78)', fontSize: 16, maxWidth: 560, lineHeight: 23 },
  heroChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: glass.panelBorder },
  heroChipText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  ctaGlowWrap: { position: 'relative' },
  ctaGlow: { position: 'absolute', top: -8, left: -8, right: -8, bottom: -8, borderRadius: glassRadius.md + 8, backgroundColor: glass.violet, opacity: 0.55, ...(Platform.OS === 'web' ? ({ filter: 'blur(22px)' } as any) : null) },
  ctaPrimary: { position: 'relative', overflow: 'hidden', paddingHorizontal: 24, paddingVertical: 16, borderRadius: glassRadius.md, flexDirection: 'row', alignItems: 'center', gap: 8 },
  ctaPrimaryText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  ctaGhost: { paddingHorizontal: 24, paddingVertical: 16, borderRadius: glassRadius.md, borderWidth: 1, borderColor: glass.panelBorder, backgroundColor: 'rgba(255,255,255,0.04)' },
  ctaGhostText: { color: glass.text, fontWeight: '700', fontSize: 16 },
  step: { backgroundColor: glass.panel, borderRadius: glassRadius.lg, padding: 24, gap: 6, borderWidth: 1, borderColor: glass.panelBorder, flex: 1 },
  stepNum: { fontFamily: font.display, fontSize: 44, color: glass.violet, lineHeight: 48 },
  stepTitle: { fontSize: 18, fontWeight: '600', color: '#fff' },
  stepText: { fontSize: 15, color: glass.muted, lineHeight: 23 },
  stepConnector: { position: 'absolute', top: 30, left: '16.5%', right: '16.5%', height: 2, backgroundColor: glass.violet, opacity: 0.35 },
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
