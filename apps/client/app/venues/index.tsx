import React, { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import type { Venue } from '@eventora/shared';
import { api } from '../../lib/api';
import { radius } from '../../lib/theme';
import { useBreakpoint } from '../../hooks/useBreakpoint';
import { Container, Grid, Page, PageHero } from '../../components/Layout';
import { VenueCard } from '../../components/VenueCard';
import { Button, EmptyState, Skeleton } from '../../components/ui';

export default function Venues() {
  const router = useRouter();
  const { columns } = useBreakpoint();
  const [venues, setVenues] = useState<Venue[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => { setError(null); api.venues().then(setVenues).catch((e) => { setError(e.message); setVenues([]); }); };
  useEffect(load, []);

  return (
    <Page>
      <PageHero title="Venues" subtitle="Every venue has its own seat layout. Browse them and see what is on." crumbs={[{ label: 'Home', to: '/' }, { label: 'Venues' }]} />
      <Container style={{ paddingTop: 32, paddingBottom: 24 }}>
        {error && <EmptyState icon="wifi-off" title="Can't reach the server" text={error} action={<Button title="Try again" onPress={load} />} />}
        {!error && venues == null && <Grid items={Array.from({ length: columns })} columns={columns} render={() => <Skeleton height={250} style={{ borderRadius: radius.lg }} />} />}
        {venues && venues.length === 0 && !error && <EmptyState icon="map-pin" title="No venues yet" />}
        {venues && venues.length > 0 && <Grid items={venues} columns={columns} render={(v) => <VenueCard venue={v} onPress={() => router.push(`/venues/${v.venue_id}`)} />} />}
      </Container>
    </Page>
  );
}
