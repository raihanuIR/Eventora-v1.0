import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { VenueDetail } from '@eventora/shared';
import { api } from '../../lib/api';
import { colors, font, radius, tierColorFor } from '../../lib/theme';
import { useBreakpoint } from '../../hooks/useBreakpoint';
import { Container, Grid, Page } from '../../components/Layout';
import { Cover } from '../../components/Cover';
import { EventCard } from '../../components/EventCard';
import { Icon } from '../../components/Icon';
import { Venue3DPreview } from '../../components/Venue3DPreview';
import { WhereCard } from '../../components/WhereCard';
import { Band, Heading } from '../../components/landing/parts';
import { Button, EmptyState, Skeleton } from '../../components/ui';

export default function VenuePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { isPhone, isDesktop, columns } = useBreakpoint();
  const [venue, setVenue] = useState<VenueDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { api.venue(Number(id)).then(setVenue).catch((e) => setError(e.message)); }, [id]);

  if (error) return <Page><EmptyState icon="map-pin" title="Venue not found" text={error} action={<Button title="All venues" onPress={() => router.replace('/venues')} />} /></Page>;
  if (!venue) return <Page><Skeleton height={320} style={{ borderRadius: 0 }} /></Page>;

  return (
    <Page>
      <Cover category="Other" imageUrl={venue.image_url} seed={venue.venue_id} height={isPhone ? 300 : 460} shade>
        <Container style={styles.banner}>
          <Pressable onPress={() => router.push('/venues')} style={styles.back}><Icon name="arrow-left" size={15} color="#fff" /><Text style={styles.backText}>All venues</Text></Pressable>
          <View style={{ gap: 10 }}>
            <Text accessibilityRole="header" style={[styles.title, isPhone && styles.titlePhone]}>{venue.name}</Text>
            <View style={styles.row}><Icon name="map-pin" size={16} color="#fff" /><Text style={styles.sub}>{venue.address}, {venue.city}</Text></View>
          </View>
        </Container>
      </Cover>

      <Band>
        <View style={{ flexDirection: isDesktop ? 'row' : 'column', gap: isDesktop ? 64 : 40, alignItems: 'flex-start' }}>
          <View style={[{ gap: 16 }, isDesktop ? { flex: 1 } : { width: '100%' }]}>
            <Text accessibilityRole="header" style={styles.h2}>About this venue</Text>
            <Text style={styles.body}>{venue.description ?? 'A venue on Eventora.'}</Text>
          </View>
          <View style={isDesktop ? { width: 440 } : { width: '100%' }}>
            <Text style={styles.capacity}>{venue.capacity}<Text style={styles.capacityUnit}> seats</Text></Text>
            <View style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
              {venue.sections.map((s) => (
                <View key={s.section} style={styles.secRow}>
                  <View style={[styles.dot, { backgroundColor: tierColorFor(s.seat_type) }]} />
                  <Text style={styles.secName}>{s.section}</Text>
                  <Text style={styles.secType}>{s.seat_type}</Text>
                  <Text style={styles.secSeats}>{s.seats} seats</Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      </Band>

      <Band color={colors.ink}>
        <Heading light title="Look around the room" text="The sections as they are laid out for booking." />
        <Venue3DPreview sections={venue.sections} venueName={venue.name} />
      </Band>

      <Band>
        <Heading title={`Upcoming at ${venue.name}`} right={<Button title="All events" variant="secondary" iconRight="arrow-right" onPress={() => router.push('/events')} />} />
        {venue.events.length === 0
          ? <EmptyState icon="calendar" title="Nothing scheduled" text="No upcoming events at this venue right now." />
          : <Grid items={venue.events} columns={columns} render={(e) => <EventCard event={e} onPress={() => router.push(`/events/${e.event_id}`)} />} />}
        <View style={{ marginTop: 48 }}>
          <WhereCard venue={venue} mapHeight={300} />
        </View>
      </Band>
    </Page>
  );
}

const styles = StyleSheet.create({
  banner: { flex: 1, justifyContent: 'space-between', paddingTop: 20, paddingBottom: 36 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: 'rgba(11,16,32,0.55)', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  backText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  title: { color: '#fff', fontFamily: font.display, fontSize: 68, lineHeight: 72, letterSpacing: -2 },
  titlePhone: { fontSize: 36, lineHeight: 40, letterSpacing: -1 },
  sub: { color: 'rgba(255,255,255,0.9)', fontSize: 17 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  h2: { fontFamily: font.display, fontSize: 36, lineHeight: 40, letterSpacing: -0.8, color: colors.text },
  body: { fontSize: 18, lineHeight: 30, color: colors.textSoft, maxWidth: 620 },
  capacity: { fontFamily: font.display, fontSize: 72, lineHeight: 78, color: colors.text, marginBottom: 12 },
  capacityUnit: { fontSize: 18, color: colors.muted },
  secRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.border },
  dot: { width: 14, height: 14, borderRadius: radius.sm / 2 },
  secName: { fontWeight: '700', fontSize: 16, color: colors.text, flex: 1 },
  secType: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  secSeats: { color: colors.textSoft, fontSize: 14, minWidth: 72, textAlign: 'right' },
});
