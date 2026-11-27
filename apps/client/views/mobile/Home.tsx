import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import type { Booking, EventSummary, Ticket, Venue } from '@eventora/shared';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { dayMonth, formatMoney, isPast } from '../../lib/format';
import { CATEGORIES, categoryLook, colors, font, radius, shadow } from '../../lib/theme';
import { HomeRails } from '../../components/Discover';
import { Avatar, Badge, Button, ErrorState, Skeleton } from '../../components/ui';
import { BrandMark } from '../../components/Brand';
import { Cover } from '../../components/Cover';
import { NextTicketBanner, PendingHoldBanner } from '../../components/HomeBanners';
import { Icon, IconName } from '../../components/Icon';
import { EventRow, SectionHeader } from '../../components/mobile/parts';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export default function MobileHome() {
  const router = useRouter();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const [events, setEvents] = useState<EventSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [pending, setPending] = useState<Booking | null>(null);
  const [nextTicket, setNextTicket] = useState<Ticket | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const [e, v] = await Promise.all([
      api.events().catch((err: Error) => { setError(err.message); return null; }),
      api.venues().catch(() => []),
    ]);
    // Keep whatever is already on screen if a refresh fails.
    if (e) setEvents(e);
    setVenues(v);
    if (user && user.role !== 'ADMIN') {
      const [b, t] = await Promise.all([api.myBookings().catch(() => []), api.myTickets().catch(() => [])]);
      setPending(b.find((x) => x.status === 'PENDING' && new Date(x.expires_at) > new Date()) ?? null);
      setNextTicket(t.find((x) => x.status === 'VALID' && (!x.event_date || !isPast(x.event_date))) ?? null);
    } else { setPending(null); setNextTicket(null); }
  }, [user]);

  useEffect(() => { load(); }, [load]);
  const refresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  const cardW = Math.min(width * 0.78, 340);
  const featured = (events ?? []).slice(0, 5);

  return (
    <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.primary]} />} contentContainerStyle={{ paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
      {/* greeting */}
      <View style={styles.top}>
        <BrandMark size={34} />
        <View style={{ flex: 1 }}>
          <Text style={styles.hello}>{greeting()}</Text>
          <Text style={styles.name} numberOfLines={1}>{user ? user.name.split(' ')[0] : 'Eventora'}</Text>
        </View>
        {user ? (
          <Pressable onPress={() => router.navigate('/account')}><Avatar name={user.name} size={42} /></Pressable>
        ) : (
          <Button title="Sign in" size="sm" onPress={() => router.push('/login')} />
        )}
      </View>

      {/* search */}
      <Pressable onPress={() => router.navigate('/events')} style={styles.search}>
        <Icon name="search" size={19} color={colors.muted} />
        <Text style={styles.searchText}>Search events, venues…</Text>
      </Pressable>

      {/* unpaid order & next ticket */}
      {(pending || nextTicket) && (
        <View style={{ paddingHorizontal: 20, marginTop: 14, gap: 10 }}>
          {pending && <PendingHoldBanner compact booking={pending} onPress={() => router.push(`/checkout/${pending.booking_id}`)} />}
          {nextTicket && <NextTicketBanner compact ticket={nextTicket} onPress={() => router.navigate('/account/tickets')} />}
        </View>
      )}

      {/* categories */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cats}>
        {CATEGORIES.filter((c) => c !== 'Other').map((c) => {
          const look = categoryLook(c);
          return (
            <Pressable key={c} onPress={() => router.navigate({ pathname: '/events', params: { category: c } })} style={styles.cat}>
              <LinearGradient colors={look.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.catCircle}>
                <Icon name={look.icon as IconName} size={24} color="#fff" />
              </LinearGradient>
              <Text style={styles.catLabel}>{c}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* featured carousel */}
      <SectionHeader title="Featured" action="See all" onAction={() => router.navigate('/events')} />
      {error && events == null ? (
        <ErrorState reason={error} onRetry={load} />
      ) : events == null ? (
        <View style={{ paddingHorizontal: 20 }}><Skeleton height={220} style={{ borderRadius: radius.xl }} /></View>
      ) : (
        <FlatList
          horizontal
          data={featured}
          keyExtractor={(e) => String(e.event_id)}
          showsHorizontalScrollIndicator={false}
          snapToInterval={cardW + 14}
          decelerationRate="fast"
          contentContainerStyle={{ paddingHorizontal: 20, gap: 14 }}
          renderItem={({ item }) => {
            const { day, month } = dayMonth(item.event_date);
            return (
              <Pressable onPress={() => router.push(`/events/${item.event_id}`)} style={[styles.feature, { width: cardW }]}>
                <Cover category={item.category} imageUrl={item.image_url} seed={item.event_id} height={230} shade style={{ borderRadius: radius.xl }}>
                  <View style={styles.fDate}><Text style={styles.fDay}>{day}</Text><Text style={styles.fMonth}>{month}</Text></View>
                  <View style={styles.fBottom}>
                    <Badge label={item.category} tone="dark" />
                    <Text style={styles.fTitle} numberOfLines={2}>{item.title}</Text>
                    <View style={styles.fRow}>
                      <Icon name="map-pin" size={13} color="rgba(255,255,255,0.85)" />
                      <Text style={styles.fMeta} numberOfLines={1}>{item.venue.name}</Text>
                      <Text style={styles.fPrice}>{formatMoney(item.min_price)}</Text>
                    </View>
                  </View>
                </Cover>
              </Pressable>
            );
          }}
        />
      )}

      {/* rails: this weekend, next 30 days, under 500 (each hidden when empty) */}
      {error && events == null ? null : events == null ? (
        <View style={{ paddingHorizontal: 16, gap: 12, marginTop: 20 }}><Skeleton height={112} /><Skeleton height={112} /></View>
      ) : (
        <View style={{ paddingLeft: 20, marginTop: 24 }}>
          <HomeRails events={events} columns={1} compact />
          <View style={{ alignItems: 'flex-start', marginTop: 12 }}><Button title="View all events" variant="secondary" size="sm" onPress={() => router.navigate('/events')} /></View>
        </View>
      )}

      {/* venues */}
      {venues.length > 0 && (
        <>
          <SectionHeader title="Venues" action="All venues" onAction={() => router.push('/venues')} />
          <FlatList
            horizontal
            data={venues}
            keyExtractor={(v) => String(v.venue_id)}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}
            renderItem={({ item }) => (
              <Pressable onPress={() => router.push(`/venues/${item.venue_id}`)} style={styles.venue}>
                <Cover category="Other" imageUrl={item.image_url} seed={item.venue_id} height={120} shade style={{ borderRadius: radius.lg }}>
                  <View style={styles.vText}>
                    <Text style={styles.vName} numberOfLines={1}>{item.name}</Text>
                    <Text style={styles.vSub}>{item.upcoming_events ?? 0} events</Text>
                  </View>
                </Cover>
              </Pressable>
            )}
          />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 14, gap: 12 },
  hello: { fontSize: 14, color: colors.muted, fontWeight: '600' },
  name: { fontSize: 28, fontFamily: font.display, color: colors.text, letterSpacing: -0.5 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 20, marginTop: 16, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 18, height: 50, borderWidth: 1, borderColor: colors.border },
  searchText: { color: colors.muted, fontSize: 15 },
  pending: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 20, marginTop: 16, backgroundColor: colors.warningSoft, borderRadius: radius.lg, padding: 12 },
  pendingIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  pendingTitle: { fontWeight: '600', color: colors.warning },
  pendingText: { color: colors.warning, fontSize: 12 },
  cats: { paddingHorizontal: 20, gap: 16, paddingTop: 22 },
  cat: { alignItems: 'center', gap: 8, width: 64 },
  catCircle: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', ...shadow.card },
  catLabel: { fontSize: 12, fontWeight: '700', color: colors.textSoft },
  feature: { ...shadow.card },
  fDate: { position: 'absolute', left: 14, top: 14, backgroundColor: '#fff', borderRadius: 12, paddingVertical: 5, paddingHorizontal: 10, alignItems: 'center' },
  fDay: { fontSize: 18, fontWeight: '700', color: colors.text, lineHeight: 20 },
  fMonth: { fontSize: 10, fontWeight: '700', color: colors.primary, letterSpacing: 0.5 },
  fBottom: { position: 'absolute', left: 16, right: 16, bottom: 14, gap: 6 },
  fTitle: { color: '#fff', fontSize: 22, fontFamily: font.display, lineHeight: 26 },
  fRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  fMeta: { flex: 1, color: 'rgba(255,255,255,0.85)', fontSize: 12 },
  fPrice: { color: '#fff', fontWeight: '600', fontSize: 14 },
  venue: { width: 190, ...shadow.card },
  vText: { position: 'absolute', left: 12, right: 12, bottom: 10 },
  vName: { color: '#fff', fontWeight: '600', fontSize: 15 },
  vSub: { color: 'rgba(255,255,255,0.8)', fontSize: 11 },
});
