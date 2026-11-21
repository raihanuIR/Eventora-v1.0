import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { EventSummary } from '@eventora/shared';
import { api } from '../../lib/api';
import { CATEGORIES, colors, radius } from '../../lib/theme';
import { Button, Chip, EmptyState, Skeleton } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { LargeTitle } from '../../components/mobile/AppBar';
import { EventRow } from '../../components/mobile/parts';

type Sort = 'soon' | 'low' | 'high';
const SORTS: { key: Sort; label: string }[] = [{ key: 'soon', label: 'Soonest' }, { key: 'low', label: 'Price: low' }, { key: 'high', label: 'Price: high' }];

export default function MobileExplore() {
  const router = useRouter();
  const params = useLocalSearchParams<{ category?: string; q?: string }>();
  const [q, setQ] = useState(params.q ?? '');
  const [search, setSearch] = useState(q);
  const [category, setCategory] = useState<string>(params.category ?? 'All');
  const [city, setCity] = useState<string>('All');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [sort, setSort] = useState<Sort>('soon');
  const [events, setEvents] = useState<EventSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => { if (params.category) setCategory(params.category); }, [params.category]);
  useEffect(() => { const t = setTimeout(() => setSearch(q.trim()), 300); return () => clearTimeout(t); }, [q]);

  const load = useCallback(async () => {
    setError(null);
    try { setEvents(await api.events(search, category === 'All' ? null : category)); }
    catch (e) { setError((e as Error).message); setEvents([]); }
  }, [search, category]);
  useEffect(() => { load(); }, [load]);

  const cities = useMemo(() => ['All', ...Array.from(new Set((events ?? []).map((e) => e.venue.city).filter(Boolean))).sort()], [events]);

  const shown = useMemo(() => {
    const list = (events ?? []).filter((e) => {
      if (city !== 'All' && e.venue.city !== city) return false;
      if (onlyAvailable && (e.available_seats ?? 0) === 0) return false;
      return true;
    });
    if (sort === 'low') list.sort((a, b) => Number(a.min_price) - Number(b.min_price));
    if (sort === 'high') list.sort((a, b) => Number(b.min_price) - Number(a.min_price));
    return list;
  }, [events, city, onlyAvailable, sort]);

  return (
    <View style={{ flex: 1 }}>
      <LargeTitle title="Explore" subtitle={events ? `${shown.length} ${shown.length === 1 ? 'event' : 'events'}` : undefined} />
      <View style={styles.search}>
        <Icon name="search" size={19} color={colors.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder="Search events or venues" placeholderTextColor="#98a2b3" style={styles.input} returnKeyType="search" />
        {q ? <Pressable onPress={() => setQ('')} hitSlop={10}><Icon name="x-circle" size={18} color={colors.muted} /></Pressable> : null}
      </View>

      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Chip label="All" active={category === 'All'} onPress={() => setCategory('All')} />
          {CATEGORIES.filter((c) => c !== 'Other').map((c) => <Chip key={c} label={c} active={category === c} onPress={() => setCategory(c)} />)}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.chips, { paddingTop: 0 }]}>
          {SORTS.map((s) => (
            <Pressable key={s.key} onPress={() => setSort(s.key)} style={[styles.sort, sort === s.key && styles.sortActive]}>
              <Text style={[styles.sortText, sort === s.key && { color: colors.primary }]}>{s.label}</Text>
            </Pressable>
          ))}
          <Pressable onPress={() => setOnlyAvailable((v) => !v)} style={[styles.sort, onlyAvailable && styles.sortActive]}>
            <Text style={[styles.sortText, onlyAvailable && { color: colors.primary }]}>Available only</Text>
          </Pressable>
          {cities.length > 2 && cities.map((c) => (
            <Pressable key={c} onPress={() => setCity(c)} style={[styles.sort, city === c && styles.sortActive]}>
              <Text style={[styles.sortText, city === c && { color: colors.primary }]}>{c === 'All' ? 'All cities' : c}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {error ? (
        <EmptyState icon="wifi-off" title="Can't reach the server" text={error} action={<Button title="Try again" onPress={load} />} />
      ) : events == null ? (
        <View style={{ padding: 16, gap: 12 }}><Skeleton height={112} /><Skeleton height={112} /><Skeleton height={112} /></View>
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(e) => String(e.event_id)}
          renderItem={({ item }) => <EventRow event={item} onPress={() => router.push(`/events/${item.event_id}`)} />}
          contentContainerStyle={{ paddingTop: 12, paddingBottom: 120 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} colors={[colors.primary]} />}
          ListEmptyComponent={<EmptyState icon="search" title="No events found" text="Try another search or category." action={<Button title="Clear filters" variant="secondary" onPress={() => { setQ(''); setCategory('All'); setCity('All'); setOnlyAvailable(false); }} />} />}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 20, marginTop: 6, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 18, height: 48, borderWidth: 1, borderColor: colors.border },
  input: { flex: 1, color: colors.text, fontSize: 15, paddingVertical: 0 },
  chips: { paddingHorizontal: 20, gap: 8, paddingTop: 14, paddingBottom: 4 },
  sort: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill },
  sortActive: { backgroundColor: colors.primarySoft },
  sortText: { fontSize: 13, fontWeight: '700', color: colors.muted },
});
