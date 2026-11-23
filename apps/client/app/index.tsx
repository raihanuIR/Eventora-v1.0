import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import type { Booking, EventSummary, Ticket, Venue } from '@eventora/shared';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { isPast } from '../lib/format';
import { colors, darkTheme, font, radius } from '../lib/theme';
import { featuredEvent, homeHeadline, liveCategories, upcoming, type Suggestion } from '../lib/discover';
import { useBreakpoint } from '../hooks/useBreakpoint';
import { Container, Grid, Page, Section, SectionTitle } from '../components/Layout';
import { FeaturedTicket, HomeRails, SearchBox } from '../components/Discover';
import { PosterArt } from '../components/PosterArt';
import { VenueCard } from '../components/VenueCard';
import { NextTicketBanner, PendingHoldBanner } from '../components/HomeBanners';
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
  const featured = useMemo(() => featuredEvent(all), [events]); // eslint-disable-line react-hooks/exhaustive-deps
  const headline = useMemo(() => homeHeadline(all), [events]); // eslint-disable-line react-hooks/exhaustive-deps
  const cats = useMemo(() => liveCategories(all), [events]); // eslint-disable-line react-hooks/exhaustive-deps

  const search = (q: string) => router.push({ pathname: '/events', params: q ? { q } : {} });
  const pick = (s: Suggestion) => {
    if (s.kind === 'event') router.push(`/events/${s.id}`);
    else if (s.kind === 'venue') router.push(`/venues/${s.id}`);
    else router.push({ pathname: '/events', params: { category: String(s.id) } });
  };

  return (
    <Page>
      {/* Hero: dark surface, the featured event's artwork faint on the right, a headline that says what is on */}
      <View style={{ backgroundColor: darkTheme.bg }}>
        {featured && isDesktop ? (
          <View style={styles.heroArt} pointerEvents="none">
            <PosterArt category={featured.category} seed={featured.event_id} />
            <LinearGradient colors={[darkTheme.bg, 'rgba(15,13,20,0)']} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 0 }} style={StyleSheet.absoluteFill} />
          </View>
        ) : null}
        <Container style={{ paddingVertical: isPhone ? 40 : 76 }}>
          <View style={[{ gap: 40 }, isDesktop && { flexDirection: 'row', alignItems: 'center' }]}>
            <View style={{ flex: 1, gap: 18, zIndex: 20 }}>
              <Text style={[styles.headline, isPhone && { fontSize: 36, lineHeight: 42 }]}>{events == null ? ' ' : headline}</Text>
              <View style={{ maxWidth: 600 }}>
                <SearchBox events={all} venues={venues} onSubmit={search} onPick={pick} onDark />
              </View>
              <Text style={styles.sub}>Pick your exact seat. We hold it for 10 minutes while you pay.</Text>
              {cats.length > 0 && (
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  {cats.slice(0, 6).map((c) => (
                    <Pressable key={c.category} onPress={() => router.push({ pathname: '/events', params: { category: c.category } })} style={({ hovered }: any) => [styles.heroChip, hovered && { backgroundColor: 'rgba(255,255,255,0.22)' }]}>
                      <Text style={styles.heroChipText}>{c.category} · {c.count}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
            {isDesktop && featured ? <FeaturedTicket event={featured} onPress={() => router.push(`/events/${featured.event_id}`)} /> : null}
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
      <Section>
        {events == null ? (
          <Grid items={Array.from({ length: columns })} columns={columns} render={() => <Skeleton height={340} style={{ borderRadius: radius.lg }} />} />
        ) : (
          <>
            <HomeRails events={all} columns={columns} compact={isPhone} />
            {upcoming(all).length === 0 ? (
              <EmptyState icon="calendar" title="No events yet" text="New events show up here as soon as they are published." />
            ) : null}
            <View style={{ alignItems: 'flex-start', marginTop: 8 }}><Button title="View all events" variant="secondary" size="sm" iconRight="arrow-right" onPress={() => router.push('/events')} /></View>
          </>
        )}
      </Section>

      {/* How booking works: three numbered steps, no icon tiles */}
      <Section tint>
        <SectionTitle title="How booking works" right={<Button title="Read more" variant="quiet" size="sm" iconRight="arrow-right" onPress={() => router.push('/how-it-works')} />} />
        <Grid
          items={[
            { n: '1', title: 'Choose your exact seat', text: 'A live map shows what is free right now.' },
            { n: '2', title: 'We hold it while you pay', text: 'Ten minutes, so nobody can take your seat.' },
            { n: '3', title: 'Walk in with your phone', text: 'Show your QR at the door. One scan per ticket.' },
          ]}
          columns={isPhone ? 1 : 3}
          render={(f) => (
            <View style={styles.step}>
              <Text style={styles.stepNum}>{f.n}</Text>
              <Text style={styles.stepTitle}>{f.title}</Text>
              <Text style={styles.stepText}>{f.text}</Text>
            </View>
          )}
        />
      </Section>

      {/* Venues */}
      {venues.length > 0 && (
        <Section>
          <SectionTitle title="Popular venues" subtitle="See what is on at each venue." right={<Button title="All venues" variant="quiet" size="sm" iconRight="arrow-right" onPress={() => router.push('/venues')} />} />
          <Grid items={venues.slice(0, columns)} columns={columns} render={(v) => <VenueCard venue={v} onPress={() => router.push(`/venues/${v.venue_id}`)} />} />
        </Section>
      )}

      {/* Organizer call to action */}
      <Section>
        <View style={styles.cta}>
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
  heroArt: { position: 'absolute', right: 0, top: 0, bottom: 0, width: '60%', opacity: 0.55 },
  headline: { color: '#fff', fontSize: 56, lineHeight: 62, fontFamily: font.display, letterSpacing: -1.5, maxWidth: 640 },
  sub: { color: 'rgba(255,255,255,0.78)', fontSize: 15 },
  heroChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  heroChipText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  step: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 24, gap: 6, borderWidth: 1, borderColor: colors.border, flex: 1 },
  stepNum: { fontFamily: font.display, fontSize: 44, color: colors.primary, lineHeight: 48 },
  stepTitle: { fontSize: 18, fontWeight: '600', color: colors.text },
  stepText: { fontSize: 15, color: colors.muted, lineHeight: 23 },
  cta: { backgroundColor: colors.ink, borderRadius: radius.xl, padding: 36, flexDirection: 'row', alignItems: 'center', gap: 24, flexWrap: 'wrap' },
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
