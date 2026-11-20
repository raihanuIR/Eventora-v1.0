import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '../../../lib/api';
import { colors, radius } from '../../../lib/theme';
import { Cover } from '../../../components/Cover';
import { DashHeader } from '../../../components/Dashboard';
import { Icon } from '../../../components/Icon';
import { Button, EmptyState, ErrorText, Skeleton } from '../../../components/ui';

export default function OrganizerVenues() {
  const router = useRouter();
  const [venues, setVenues] = useState<any[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { api.organizerVenues().then(setVenues).catch((e) => { setError(e.message); setVenues([]); }); }, []);

  return (
    <>
      <DashHeader title="Venues" subtitle="Venues and their seat layouts." action={<Button title="New venue" icon="plus" onPress={() => router.push('/organizer/venues/new')} />} />
      <ErrorText>{error}</ErrorText>
      {venues == null && <Skeleton height={96} />}
      {venues?.length === 0 && !error && <EmptyState icon="map-pin" title="No venues yet" text="Create a venue and define its seating sections." action={<Button title="Create venue" onPress={() => router.push('/organizer/venues/new')} />} />}
      <View style={{ gap: 12 }}>
        {venues?.map((v) => (
          <View key={v.venue_id} style={styles.row}>
            <Cover category="Other" imageUrl={v.image_url} height={84} iconSize={26} style={{ width: 84, borderRadius: radius.md }} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.name}>{v.name}</Text>
              <View style={styles.line}><Icon name="map-pin" size={13} color={colors.muted} /><Text style={styles.muted}>{[v.address, v.city].filter(Boolean).join(', ')}</Text></View>
              <View style={styles.line}><Icon name="users" size={13} color={colors.muted} /><Text style={styles.muted}>{v.capacity} seats</Text></View>
            </View>
            <Button title="View" size="sm" variant="ghost" onPress={() => router.push(`/venues/${v.venue_id}`)} />
          </View>
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 14, alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.lg, padding: 12, borderWidth: 1, borderColor: colors.border },
  name: { fontSize: 16, fontWeight: '800', color: colors.text },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  muted: { fontSize: 13, color: colors.muted },
});
