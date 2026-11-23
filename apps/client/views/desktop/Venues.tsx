import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { Venue, VenueDetail } from '@eventora/shared';
import { api } from '../../lib/api';
import { dayMonth, formatMoney, formatTime } from '../../lib/format';
import { colors, desk, radius, tierColorFor } from '../../lib/theme';
import { Cover } from '../../components/Cover';
import { Icon } from '../../components/Icon';
import { Badge, Button, EmptyState, Skeleton } from '../../components/ui';

function VenuePane({ venueId }: { venueId: number }) {
  const router = useRouter();
  const [venue, setVenue] = useState<VenueDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setVenue(null);
    setError(null);
    api.venue(venueId).then(setVenue).catch((e) => setError(e.message));
  }, [venueId]);

  if (error) return <EmptyState icon="map-pin" title="Could not load venue" text={error} />;
  if (!venue) return <View style={{ padding: 24, gap: 12 }}><Skeleton height={110} /><Skeleton height={180} /></View>;

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 24, gap: 18 }}>
      <View style={styles.vHead}>
        <Cover category="Other" imageUrl={venue.image_url} seed={venue.venue_id} height={96} style={{ width: 140, borderRadius: radius.md }} />
        <View style={{ flex: 1, gap: 5 }}>
          <Text style={styles.vTitle}>{venue.name}</Text>
          <View style={styles.row}><Icon name="map-pin" size={13} color={colors.muted} /><Text style={styles.meta}>{venue.address}, {venue.city}</Text></View>
          <View style={styles.row}><Icon name="users" size={13} color={colors.primary} /><Text style={styles.cap}>{venue.capacity} total seats</Text></View>
        </View>
      </View>

      <View style={styles.grid}>
        <View style={styles.card}>
          <Text style={styles.h2}>About this venue</Text>
          <Text style={styles.body}>{venue.description ?? 'A venue on Eventora.'}</Text>
        </View>

        <View style={[styles.card, { width: 320 }]}>
          <Text style={styles.h2}>Seating sections</Text>
          {venue.sections.length === 0 ? (
            <Text style={styles.meta}>No sections configured.</Text>
          ) : (
            venue.sections.map((s) => (
              <View key={s.section} style={styles.secRow}>
                <View style={[styles.dot, { backgroundColor: tierColorFor(s.seat_type) }]} />
                <Text style={styles.secName}>{s.section}</Text>
                <Text style={styles.secType}>{s.seat_type}</Text>
                <Text style={styles.secSeats}>{s.seats}</Text>
              </View>
            ))
          )}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.h2}>Upcoming at {venue.name}</Text>
        {venue.events.length === 0 ? (
          <Text style={styles.meta}>No upcoming events scheduled at this venue right now.</Text>
        ) : (
          venue.events.map((e) => {
            const { day, month } = dayMonth(e.event_date);
            return (
              <Pressable key={e.event_id} onPress={() => router.push(`/events/${e.event_id}`)} style={({ hovered }: any) => [styles.evRow, hovered && { backgroundColor: desk.workspace }]}>
                <View style={styles.dateBox}><Text style={styles.dateDay}>{day}</Text><Text style={styles.dateMonth}>{month}</Text></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>{e.title}</Text>
                  <Text style={styles.rowMeta}>{formatTime(e.start_time)} · {e.category}</Text>
                </View>
                <Badge label={`From ${formatMoney(e.min_price)}`} tone="primary" />
                <Icon name="chevron-right" size={16} color={colors.muted} />
              </Pressable>
            );
          })
        )}
      </View>
    </ScrollView>
  );
}

/** Desktop venues workspace: searchable venue list on the left, venue & schedule details on the right. */
export default function DesktopVenues({ venueId }: { venueId?: number }) {
  const [venues, setVenues] = useState<Venue[] | null>(null);
  const [q, setQ] = useState('');
  const [city, setCity] = useState('All');
  const [selectedId, setSelectedId] = useState<number | null>(venueId ?? null);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setError(null);
    api.venues()
      .then((v) => { setVenues(v); if (selectedId == null && v[0]) setSelectedId(v[0].venue_id); })
      .catch((e) => { setError(e.message); setVenues([]); });
  };
  useEffect(load, []);
  useEffect(() => { if (venueId != null) setSelectedId(venueId); }, [venueId]);

  const cities = useMemo(() => ['All', ...Array.from(new Set((venues ?? []).map((v) => v.city).filter(Boolean))).sort()], [venues]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (venues ?? []).filter((v) => {
      if (city !== 'All' && v.city !== city) return false;
      if (needle && !`${v.name} ${v.city} ${v.address}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [venues, q, city]);

  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      <View style={styles.list}>
        <View style={styles.listHead}>
          <Text style={styles.listTitle}>Venues</Text>
          <Text style={styles.count}>{venues ? shown.length : '…'}</Text>
        </View>
        <View style={styles.searchBox}>
          <Icon name="search" size={14} color={colors.muted} />
          <TextInput value={q} onChangeText={setQ} placeholder="Filter venues or city" placeholderTextColor="#98a2b3" style={styles.searchInput} />
          {q ? <Pressable onPress={() => setQ('')} hitSlop={6}><Icon name="x" size={14} color={colors.muted} /></Pressable> : null}
        </View>
        {cities.length > 2 && (
          <View style={styles.cityRow}>
            {cities.map((c) => (
              <Pressable key={c} onPress={() => setCity(c)} style={[styles.pill, city === c && styles.pillActive]}>
                <Text style={[styles.pillText, city === c && { color: colors.primary }]}>{c === 'All' ? 'All cities' : c}</Text>
              </Pressable>
            ))}
          </View>
        )}
        <ScrollView style={{ flex: 1 }}>
          {error ? <View style={{ padding: 16, gap: 8 }}><Text style={{ color: colors.danger, fontSize: 12 }}>{error}</Text><Button title="Retry" size="sm" onPress={load} /></View> : null}
          {venues == null && <View style={{ padding: 12, gap: 8 }}><Skeleton height={54} /><Skeleton height={54} /></View>}
          {shown.map((v) => {
            const active = v.venue_id === selectedId;
            return (
              <Pressable key={v.venue_id} onPress={() => setSelectedId(v.venue_id)} style={({ hovered }: any) => [styles.listRow, hovered && { backgroundColor: desk.workspace }, active && styles.listRowActive]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>{v.name}</Text>
                  <Text style={styles.rowMeta} numberOfLines={1}>{v.city} · {v.capacity} seats</Text>
                </View>
                <Badge label={`${v.upcoming_events ?? 0}`} tone="neutral" />
              </Pressable>
            );
          })}
          {venues && shown.length === 0 && <Text style={styles.empty}>No venues match.</Text>}
        </ScrollView>
      </View>

      <View style={{ flex: 1, backgroundColor: desk.workspace, minWidth: 0 }}>
        {selectedId != null
          ? <VenuePane key={selectedId} venueId={selectedId} />
          : <EmptyState icon="map-pin" title="No venue selected" text="Choose a venue on the left to view its layout and upcoming events." />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { width: 320, backgroundColor: desk.pane, borderRightWidth: 1, borderRightColor: desk.line },
  listHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8 },
  listTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  count: { fontSize: 12, color: colors.muted, fontWeight: '700', backgroundColor: desk.workspace, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 12, marginBottom: 10, paddingHorizontal: 10, height: 32, borderRadius: radius.sm, backgroundColor: desk.workspace, borderWidth: 1, borderColor: desk.line },
  searchInput: { flex: 1, fontSize: 13, color: colors.text, ...({ outlineStyle: 'none' } as any) },
  cityRow: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, paddingBottom: 8, gap: 4 },
  pill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: desk.workspace },
  pillActive: { backgroundColor: colors.primarySoft },
  pillText: { fontSize: 11, fontWeight: '700', color: colors.muted },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 11, borderTopWidth: 1, borderTopColor: desk.line, borderLeftWidth: 3, borderLeftColor: 'transparent' },
  listRowActive: { backgroundColor: colors.primarySoft, borderLeftColor: colors.primary },
  rowTitle: { fontSize: 13, fontWeight: '700', color: colors.text },
  rowMeta: { fontSize: 11, color: colors.muted, marginTop: 2 },
  empty: { padding: 24, textAlign: 'center', color: colors.muted, fontSize: 13 },

  vHead: { flexDirection: 'row', gap: 16, alignItems: 'center', backgroundColor: desk.pane, borderWidth: 1, borderColor: desk.line, borderRadius: radius.lg, padding: 14 },
  vTitle: { fontSize: 22, fontWeight: '600', color: colors.text, letterSpacing: -0.4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  meta: { fontSize: 13, color: colors.muted },
  cap: { fontSize: 13, fontWeight: '700', color: colors.primary },
  grid: { flexDirection: 'row', gap: 16, flexWrap: 'wrap', alignItems: 'flex-start' },
  card: { flex: 1, minWidth: 280, backgroundColor: desk.pane, borderWidth: 1, borderColor: desk.line, borderRadius: radius.lg, padding: 18, gap: 10 },
  h2: { fontSize: 15, fontWeight: '700', color: colors.text },
  body: { fontSize: 14, lineHeight: 22, color: colors.textSoft },
  secRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7, borderTopWidth: 1, borderTopColor: desk.line },
  dot: { width: 10, height: 10, borderRadius: 3 },
  secName: { flex: 1, fontSize: 13, fontWeight: '700', color: colors.text },
  secType: { fontSize: 11, fontWeight: '700', color: colors.muted },
  secSeats: { fontSize: 12, fontWeight: '700', color: colors.textSoft, minWidth: 36, textAlign: 'right' },
  evRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 10, borderRadius: radius.sm, borderTopWidth: 1, borderTopColor: desk.line },
  dateBox: { width: 38, alignItems: 'center', backgroundColor: desk.workspace, borderRadius: 8, paddingVertical: 4 },
  dateDay: { fontSize: 15, fontWeight: '700', color: colors.text, lineHeight: 17 },
  dateMonth: { fontSize: 9, fontWeight: '700', color: colors.primary, letterSpacing: 0.5 },
});
