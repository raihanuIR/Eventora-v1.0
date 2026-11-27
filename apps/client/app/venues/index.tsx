import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { Venue } from '@eventora/shared';
import { api } from '../../lib/api';
import { colors, font, radius } from '../../lib/theme';
import { useBreakpoint } from '../../hooks/useBreakpoint';
import { Page, PageHero } from '../../components/Layout';
import { Cover } from '../../components/Cover';
import { Band, Heading, PHOTO, PhotoCredits, Shot, SHOT } from '../../components/landing/parts';
import { Button, EmptyState, Skeleton } from '../../components/ui';

/** One venue as a wide row: picture, name and address, seat count. Stacks on phones. */
function VenueRow({ venue, onPress }: { venue: Venue; onPress: () => void }) {
  const { isPhone } = useBreakpoint();
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={venue.name} style={({ hovered }: any) => [styles.row, isPhone && { flexDirection: 'column' }, hovered && { transform: [{ translateY: -2 }] }]}>
      {({ hovered }: any) => (
        <>
          <Cover category="Other" imageUrl={venue.image_url} seed={venue.venue_id} height={isPhone ? 200 : 260} hovered={hovered} shade={false} style={{ width: isPhone ? '100%' : '45%' }} />
          <View style={styles.body}>
            <Text style={[styles.name, isPhone && { fontSize: 28, lineHeight: 32 }]}>{venue.name}</Text>
            <Text style={styles.address}>{[venue.address, venue.city].filter(Boolean).join(', ')}</Text>
            {venue.description ? <Text style={styles.text} numberOfLines={3}>{venue.description}</Text> : null}
            <View style={styles.facts}>
              <Text style={styles.seats}>{venue.capacity}<Text style={styles.unit}> seats</Text></Text>
              <Text style={styles.events}>{venue.upcoming_events ?? 0} upcoming {venue.upcoming_events === 1 ? 'event' : 'events'}</Text>
            </View>
          </View>
        </>
      )}
    </Pressable>
  );
}

export default function Venues() {
  const router = useRouter();
  const [venues, setVenues] = useState<Venue[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => { setError(null); api.venues().then(setVenues).catch((e) => { setError(e.message); setVenues([]); }); };
  useEffect(load, []);

  return (
    <Page>
      <PageHero title="Rooms worth filling" subtitle="Every venue has its own seat layout. Browse them and see what is on." crumbs={[{ label: 'Home', to: '/' }, { label: 'Venues' }]} photo={PHOTO.auditorium} photoLabel="An audience seated in a theatre facing a lit stage" />
      <Band>
        {error && <EmptyState icon="wifi-off" title="Can't reach the server" text={error} action={<Button title="Try again" onPress={load} />} />}
        {!error && venues == null && <Skeleton height={260} style={{ borderRadius: radius.xl }} />}
        {venues && venues.length === 0 && !error && <EmptyState icon="map-pin" title="No venues yet" />}
        {venues && venues.length > 0 && (
          <View style={{ gap: 24 }}>{venues.map((v) => <VenueRow key={v.venue_id} venue={v} onPress={() => router.push(`/venues/${v.venue_id}`)} />)}</View>
        )}
      </Band>
      <Band color={colors.ink}>
        <Heading light title="The map matches the room" text="Organizers draw sections, rows and aisles for each venue, and that layout is what you book from."
          right={<Button title="How it works" variant="light" iconRight="arrow-right" onPress={() => router.push('/how-it-works')} />} />
        <Shot shot={SHOT.seats} label="Eventora seat map showing VIP and regular seats with their prices" style={{ width: '100%', maxWidth: 980, alignSelf: 'center' }} />
        <PhotoCredits light />
      </Band>
    </Page>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.xl, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
  body: { flex: 1, padding: 28, gap: 8, justifyContent: 'center' },
  name: { fontFamily: font.display, fontSize: 36, lineHeight: 40, letterSpacing: -0.8, color: colors.text },
  address: { fontSize: 15, color: colors.muted },
  text: { fontSize: 15, lineHeight: 23, color: colors.textSoft, maxWidth: 560 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 24, marginTop: 8 },
  seats: { fontFamily: font.display, fontSize: 40, color: colors.text },
  unit: { fontSize: 15, color: colors.muted },
  events: { fontSize: 15, fontWeight: '700', color: colors.primaryDark },
});
