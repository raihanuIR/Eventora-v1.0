import React, { useEffect, useMemo, useState } from 'react';
import { ImageBackground, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import type { Booking, EventSummary, Ticket, Venue } from '@eventora/shared';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { dayMonth, formatMoney, isPast } from '../lib/format';
import { CATEGORIES, categoryLook, colors, radius, shadow } from '../lib/theme';
import { useBreakpoint } from '../hooks/useBreakpoint';
import { Container, Grid, Page, Section, SectionTitle } from '../components/Layout';
import { EventCard } from '../components/EventCard';
import { VenueCard } from '../components/VenueCard';
import { Icon, IconName } from '../components/Icon';
import { NextTicketBanner, PendingHoldBanner } from '../components/HomeBanners';
import { Button, Input, Skeleton } from '../components/ui';

const HERO_IMG = 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=1800&q=70&auto=format&fit=crop';

function WebHome() {
  const router = useRouter();
  const { user } = useAuth();
  const { columns, isPhone, isDesktop } = useBreakpoint();
  const [query, setQuery] = useState('');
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

  const featured = events?.[0];
  const trending = useMemo(() => (events ?? []).slice(0, columns), [events, columns]);
  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    (events ?? []).forEach((e) => { m[e.category] = (m[e.category] ?? 0) + 1; });
    return m;
  }, [events]);

  const search = () => router.push({ pathname: '/events', params: query.trim() ? { q: query.trim() } : {} });

  return (
    <Page>
      {/* Hero */}
      <ImageBackground source={{ uri: HERO_IMG }} resizeMode="cover" style={{ backgroundColor: colors.ink }}>
        <LinearGradient colors={['rgba(9,9,11,0.92)', 'rgba(38,14,24,0.84)', 'rgba(76,5,25,0.74)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
          <Container style={{ paddingVertical: isPhone ? 44 : 84 }}>
            <View style={[{ gap: 40 }, isDesktop && { flexDirection: 'row', alignItems: 'center' }]}>
              <View style={{ flex: 1, gap: 18 }}>
                <View style={styles.pill}>
                  <Icon name="zap" size={13} color="#fff" />
                  <Text style={styles.pillText}>Live seat maps · 10-minute holds · QR tickets</Text>
                </View>
                <Text style={[styles.headline, isPhone && { fontSize: 36, lineHeight: 42 }]}>Find your seat at the best live events.</Text>
                <Text style={styles.sub}>Concerts, talks, matches and shows. Pick your exact seat on a live map, and it is yours while you pay.</Text>

                <View style={[styles.search, isPhone && { flexDirection: 'column' }]}>
                  <View style={{ flex: 1 }}>
                    <Input icon="search" placeholder="Search events, venues or keywords" value={query} onChangeText={setQuery} onSubmitEditing={search} returnKeyType="search" />
                  </View>
                  <Button title="Search" size="lg" onPress={search} />
                </View>

                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                  {CATEGORIES.filter((c) => c !== 'Other').slice(0, 5).map((c) => (
                    <Pressable key={c} onPress={() => router.push({ pathname: '/events', params: { category: c } })} style={({ hovered }: any) => [styles.heroChip, hovered && { backgroundColor: 'rgba(255,255,255,0.22)' }]}>
                      <Text style={styles.heroChipText}>{c}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              {isDesktop && featured && (
                <Pressable onPress={() => router.push(`/events/${featured.event_id}`)} style={styles.featureWrap}>
                  {({ hovered }: any) => (
                    <View style={[styles.feature, hovered && { transform: [{ translateY: -4 }] } as any]}>
                      <EventCard event={featured} onPress={() => router.push(`/events/${featured.event_id}`)} />
                    </View>
                  )}
                </Pressable>
              )}
            </View>
          </Container>
        </LinearGradient>
      </ImageBackground>

      {/* Active seat hold & next upcoming ticket */}
      {(pending || nextTicket) && (
        <Container style={{ paddingTop: 20 }}>
          <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap' }}>
            {pending && <PendingHoldBanner booking={pending} onPress={() => router.push(`/checkout/${pending.booking_id}`)} />}
            {nextTicket && <NextTicketBanner ticket={nextTicket} onPress={() => router.push('/account/tickets')} />}
          </View>
        </Container>
      )}

      {/* Trending */}
      <Section>
        <SectionTitle
          title="Happening soon"
          subtitle="Book early. Popular events fill up."
          right={<Button title="View all events" variant="ghost" size="sm" iconRight="arrow-right" onPress={() => router.push('/events')} />}
        />
        {events == null ? (
          <Grid items={Array.from({ length: columns })} columns={columns} render={() => <Skeleton height={340} style={{ borderRadius: radius.lg }} />} />
        ) : (
          <Grid items={trending} columns={columns} render={(e) => <EventCard event={e} onPress={() => router.push(`/events/${e.event_id}`)} />} />
        )}
      </Section>

      {/* Categories */}
      <Section tint>
        <SectionTitle title="Browse by category" subtitle="Whatever you are into, there is a seat for you." />
        <Grid
          items={CATEGORIES.filter((c) => c !== 'Other')}
          columns={isPhone ? 2 : 3}
          gap={14}
          render={(c) => {
            const look = categoryLook(c);
            return (
              <Pressable onPress={() => router.push({ pathname: '/events', params: { category: c } })}>
                {({ hovered }: any) => (
                  <LinearGradient colors={look.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.cat, hovered && { transform: [{ scale: 1.02 }] } as any]}>
                    <View style={styles.catIcon}><Icon name={look.icon as IconName} size={22} color="#fff" /></View>
                    <View>
                      <Text style={styles.catName}>{c}</Text>
                      <Text style={styles.catCount}>{counts[c] ?? 0} {(counts[c] ?? 0) === 1 ? 'event' : 'events'}</Text>
                    </View>
                  </LinearGradient>
                )}
              </Pressable>
            );
          }}
        />
      </Section>

      {/* Why */}
      <Section>
        <SectionTitle title="Why book with Eventora" right={<Button title="How it works" variant="ghost" size="sm" iconRight="arrow-right" onPress={() => router.push('/how-it-works')} />} />
        <Grid
          items={[
            { icon: 'map-pin', title: 'Choose your exact seat', text: 'A live seat map shows what is free right now. No "best available" guessing.' },
            { icon: 'lock', title: 'Held while you pay', text: 'Your seats are locked for 10 minutes the moment you check out, so nobody can take them.' },
            { icon: 'smartphone', title: 'Tickets on your phone', text: 'Get QR tickets instantly. Staff scan them at the door, one entry per code.' },
          ] as { icon: IconName; title: string; text: string }[]}
          columns={isPhone ? 1 : 3}
          render={(f) => (
            <View style={styles.why}>
              <View style={styles.whyIcon}><Icon name={f.icon} size={22} color={colors.primary} /></View>
              <Text style={styles.whyTitle}>{f.title}</Text>
              <Text style={styles.whyText}>{f.text}</Text>
            </View>
          )}
        />
      </Section>

      {/* Venues */}
      {venues.length > 0 && (
        <Section tint>
          <SectionTitle title="Popular venues" subtitle="See what is on at each venue." right={<Button title="All venues" variant="ghost" size="sm" iconRight="arrow-right" onPress={() => router.push('/venues')} />} />
          <Grid items={venues.slice(0, columns)} columns={columns} render={(v) => <VenueCard venue={v} onPress={() => router.push(`/venues/${v.venue_id}`)} />} />
        </Section>
      )}

      {/* Organizer CTA */}
      <Section>
        <LinearGradient colors={['#18181b', '#881337', '#e11d48']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.cta}>
          <View style={{ flex: 1, gap: 8 }}>
            <Text style={[styles.ctaTitle, isPhone && { fontSize: 24 }]}>Hosting an event?</Text>
            <Text style={styles.ctaText}>Create a venue with a custom seat layout, set prices per seat type, and watch sales in real time.</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            <Button title="Create an account" variant="light" size="lg" onPress={() => router.push('/register')} />
            <Button title="Contact us" variant="dark" size="lg" onPress={() => router.push('/contact')} />
          </View>
        </LinearGradient>
      </Section>
    </Page>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 999, paddingVertical: 7, paddingHorizontal: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  pillText: { color: '#fff', fontSize: 12, fontWeight: '700', letterSpacing: 0.2 },
  headline: { color: '#fff', fontSize: 54, lineHeight: 60, fontWeight: '800', letterSpacing: -1.6, maxWidth: 640 },
  sub: { color: 'rgba(255,255,255,0.82)', fontSize: 18, lineHeight: 28, maxWidth: 560 },
  search: { flexDirection: 'row', gap: 10, maxWidth: 600, marginTop: 8 },
  heroChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  heroChipText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  featureWrap: { width: 340 },
  feature: { borderRadius: radius.lg, ...shadow.lift },
  cat: { borderRadius: radius.lg, padding: 18, minHeight: 110, justifyContent: 'space-between', overflow: 'hidden' },
  catIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' },
  catName: { color: '#fff', fontSize: 18, fontWeight: '800' },
  catCount: { color: 'rgba(255,255,255,0.85)', fontSize: 13 },
  why: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 24, gap: 8, borderWidth: 1, borderColor: colors.border, flex: 1, ...shadow.card },
  whyIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  whyTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
  whyText: { fontSize: 15, color: colors.muted, lineHeight: 23 },
  cta: { borderRadius: radius.xl, padding: 36, flexDirection: 'row', alignItems: 'center', gap: 24, flexWrap: 'wrap' },
  ctaTitle: { color: '#fff', fontSize: 32, fontWeight: '800', letterSpacing: -0.8 },
  ctaText: { color: 'rgba(255,255,255,0.9)', fontSize: 16, lineHeight: 24, maxWidth: 520 },
  pendingBanner: { flexDirection: 'row', alignItems: 'center', gap: 14, flexWrap: 'wrap', backgroundColor: colors.warningSoft, borderRadius: radius.lg, padding: 14, borderWidth: 1, borderColor: '#fde68a' },
  pendingIcon: { width: 38, height: 38, borderRadius: 10, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  pendingTitle: { fontSize: 14, fontWeight: '800', color: colors.text },
  pendingText: { fontSize: 12, color: colors.warning, marginTop: 1 },
});

// switcher: each interface (website / mobile app / desktop software) has its own screen
import { getMode } from '../lib/mode';
import MobileHome from '../views/mobile/Home';
import DesktopHome from '../views/desktop/Home';
export default function Home() {
  const mode = getMode();
  return mode === 'mobile' ? <MobileHome /> : mode === 'desktop' ? <DesktopHome /> : <WebHome />;
}
