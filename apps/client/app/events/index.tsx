import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { EventSummary } from '@eventora/shared';
import { api } from '../../lib/api';
import { parseDate } from '../../lib/format';
import { dhakaToday, weekendRange } from '../../lib/discover';
import { CATEGORIES, colors, radius, shadow } from '../../lib/theme';
import { useBreakpoint } from '../../hooks/useBreakpoint';
import { Container, Grid, Page, PageHero } from '../../components/Layout';
import { EventCard } from '../../components/EventCard';
import { Icon } from '../../components/Icon';
import { Band, Heading, PHOTO, PhotoCredits, Shot, SHOT } from '../../components/landing/parts';
import { Button, EmptyState, ErrorState, Input, Segmented, Skeleton } from '../../components/ui';

type Sort = 'soon' | 'low' | 'high' | 'avail';
const DATES = [['any', 'Any date'], ['today', 'Today'], ['weekend', 'This weekend'], ['week', 'Next 7 days'], ['month', 'Next 30 days']] as const;
const PRICES = [['any', 'Any price'], ['low', 'Under ৳500'], ['mid', '৳500 – ৳1,500'], ['high', 'Over ৳1,500']] as const;

/** Radio-style filter group. */
function Group<T extends string>({ title, options, value, onChange }: { title: string; options: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.groupTitle}>{title}</Text>
      {options.map(([v, label]) => (
        <Pressable key={v} onPress={() => onChange(v)} style={styles.opt}>
          <View style={[styles.radio, value === v && { borderColor: colors.primary }]}>{value === v && <View style={styles.radioDot} />}</View>
          <Text style={[styles.optText, value === v && { color: colors.text, fontWeight: '700' }]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function WebEvents() {
  const router = useRouter();
  const params = useLocalSearchParams<{ q?: string; category?: string; date?: string; sort?: string }>();
  const { isDesktop, isPhone, columns } = useBreakpoint();
  const web = getMode() === 'website'; // the Windows app shares this screen, with its own compact header
  const [q, setQ] = useState(params.q ?? '');
  const [category, setCategory] = useState<string>(params.category ?? 'All');
  const [city, setCity] = useState<string>('All');
  const [date, setDate] = useState<(typeof DATES)[number][0]>(((DATES.find((d) => d[0] === params.date)?.[0]) ?? 'any') as any);
  const [price, setPrice] = useState<(typeof PRICES)[number][0]>('any');
  const [sort, setSort] = useState<Sort>((['soon', 'low', 'high', 'avail'].includes(params.sort ?? '') ? params.sort : 'soon') as Sort);
  const [hideSoldOut, setHideSoldOut] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [events, setEvents] = useState<EventSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // follow links like /events?category=Concert even when already on this page
  useEffect(() => { if (params.category) setCategory(params.category); if (params.q !== undefined) setQ(params.q ?? ''); }, [params.category, params.q]);

  // keep the choices in the address so a filtered page can be shared
  useEffect(() => {
    router.setParams({ category: category === 'All' ? undefined : category, date: date === 'any' ? undefined : date, sort: sort === 'soon' ? undefined : sort } as any);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, date, sort]);

  const [search, setSearch] = useState(q.trim());
  useEffect(() => { const t = setTimeout(() => setSearch(q.trim()), 300); return () => clearTimeout(t); }, [q]);

  const load = () => {
    setError(null);
    api.events(search, category === 'All' ? null : category).then(setEvents).catch((e) => { setError(e.message); setEvents([]); });
  };
  useEffect(load, [search, category]);

  const cities = useMemo(
    () => [['All', 'All cities'], ...Array.from(new Set((events ?? []).map((e) => e.venue.city).filter(Boolean))).sort().map((c) => [c, c] as const)] as readonly (readonly [string, string])[],
    [events],
  );

  const shown = useMemo(() => {
    const now = new Date(); now.setHours(0, 0, 0, 0);
    const days = (d: string) => Math.round((parseDate(d).getTime() - now.getTime()) / 86400000);
    let list = (events ?? []).filter((e) => {
      if (city !== 'All' && e.venue.city !== city) return false;
      const ymd = String(e.event_date).slice(0, 10);
      if (date === 'today' && ymd !== dhakaToday()) return false;
      if (date === 'weekend') { const [a, b] = weekendRange(); if (ymd < a || ymd > b) return false; }
      if (date === 'week' && days(e.event_date) > 7) return false;
      if (date === 'month' && days(e.event_date) > 30) return false;
      const p = Number(e.min_price ?? 0);
      if (price === 'low' && p >= 500) return false;
      if (price === 'mid' && (p < 500 || p > 1500)) return false;
      if (price === 'high' && p <= 1500) return false;
      if (hideSoldOut && (e.available_seats ?? 0) === 0) return false;
      return true;
    });
    if (sort === 'low') list = [...list].sort((a, b) => Number(a.min_price) - Number(b.min_price));
    if (sort === 'avail') list = [...list].sort((a, b) => (b.available_seats ?? 0) - (a.available_seats ?? 0));
    if (sort === 'high') list = [...list].sort((a, b) => Number(b.min_price) - Number(a.min_price));
    return list;
  }, [events, city, date, price, sort, hideSoldOut]);

  const reset = () => { setQ(''); setCategory('All'); setCity('All'); setDate('any'); setPrice('any'); setHideSoldOut(false); setSort('soon'); router.setParams({ q: undefined, category: undefined } as any); };
  const filtersActive = category !== 'All' || city !== 'All' || date !== 'any' || price !== 'any' || hideSoldOut || !!q;

  const Filters = (
    <View style={styles.filters}>
      <Input icon="search" placeholder="Search events" value={q} onChangeText={setQ} />
      <Group title="Category" options={[['All', 'All categories'], ...CATEGORIES.map((c) => [c, c] as const)] as any} value={category as any} onChange={(v: any) => setCategory(v)} />
      {cities.length > 2 && <Group title="City" options={cities} value={city} onChange={setCity} />}
      <Group title="Date" options={DATES} value={date} onChange={setDate} />
      <Group title="Price" options={PRICES} value={price} onChange={setPrice} />
      <Pressable onPress={() => setHideSoldOut(!hideSoldOut)} style={styles.opt}>
        <View style={[styles.check, hideSoldOut && { backgroundColor: colors.primary, borderColor: colors.primary }]}>{hideSoldOut && <Icon name="check" size={12} color="#fff" />}</View>
        <Text style={styles.optText}>Hide sold-out events</Text>
      </Pressable>
      {filtersActive && <Button title="Clear all filters" variant="ghost" size="sm" onPress={reset} />}
    </View>
  );

  return (
    <Page>
      <PageHero title="Find your next night out" subtitle="Filter by category, date and price, then pick your exact seat." crumbs={[{ label: 'Home', to: '/' }, { label: 'Events' }]} photo={PHOTO.stage} photoLabel="Performers on a lit stage">
        {web && <View style={styles.chips}>
          {['All', ...CATEGORIES.filter((c) => c !== 'Other')].map((c) => (
            <Pressable key={c} onPress={() => setCategory(c)} accessibilityRole="button" accessibilityState={{ selected: category === c }} style={[styles.chip, category === c && styles.chipOn]}>
              <Text style={[styles.chipText, category === c && { color: colors.ink }]}>{c}</Text>
            </Pressable>
          ))}
        </View>}
      </PageHero>
      <Container style={{ paddingTop: 28, paddingBottom: 24 }}>
        <View style={[{ gap: 24 }, isDesktop && { flexDirection: 'row', alignItems: 'flex-start' }]}>
          {isDesktop && <View style={{ width: 270, ...({ position: 'sticky', top: 88 } as any) }}>{Filters}</View>}

          <View style={{ flex: 1, minWidth: 0, gap: 16 }}>
            <View style={styles.toolbar}>
              <Text style={styles.count}>{events == null ? 'Loading…' : `${shown.length} ${shown.length === 1 ? 'event' : 'events'}`}{category !== 'All' ? ` in ${category}` : ''}</Text>
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', maxWidth: '100%' }}>
                {!isDesktop && <Button title={showFilters ? 'Hide filters' : 'Filters'} icon="sliders" size="sm" variant="ghost" onPress={() => setShowFilters(!showFilters)} />}
                <View style={{ flexShrink: 1, minWidth: 0 }}><Segmented<Sort> value={sort} onChange={setSort} options={[{ value: 'soon', label: 'Soonest' }, { value: 'low', label: 'Price: low to high' }, { value: 'high', label: 'Price: high to low' }, { value: 'avail', label: 'Most seats' }]} /></View>
              </View>
            </View>

            {!isDesktop && showFilters && Filters}

            {error && <ErrorState reason={error} onRetry={load} />}
            {!error && events == null && <Grid items={Array.from({ length: 6 })} columns={Math.min(columns, isDesktop ? 2 : columns)} render={() => <Skeleton height={340} style={{ borderRadius: radius.lg }} />} />}
            {!error && events && shown.length === 0 && (
              <EmptyState icon="search" title="No events match" text="Try a different search or remove some filters." action={<Button title="Clear filters" variant="secondary" onPress={reset} />} />
            )}
            {shown.length > 0 && (
              <Grid items={shown} columns={isDesktop ? 2 : isPhone ? 1 : 2} render={(e) => <EventCard event={e} onPress={() => router.push(`/events/${e.event_id}`)} />} />
            )}
          </View>
        </View>
      </Container>
      {web && <Band color={colors.primaryDark}>
        <Heading light title="Your seat stays yours while you pay" text="Continue to checkout and the seats are locked to you for 10 minutes. Unpaid seats are released automatically."
          right={<Button title="How it works" variant="light" iconRight="arrow-right" onPress={() => router.push('/how-it-works')} />} />
        <Shot shot={SHOT.ticket} label="A ticket with its date, seat and QR code" style={{ width: '100%', maxWidth: 860, alignSelf: 'center' }} />
        <PhotoCredits light />
      </Band>}
    </Page>
  );
}

const styles = StyleSheet.create({
  filters: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 18, gap: 20, ...shadow.card },
  groupTitle: { fontSize: 12, fontWeight: '600', color: colors.muted, letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 2 },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 5 },
  optText: { fontSize: 14, color: colors.textSoft, fontWeight: '500' },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  check: { width: 18, height: 18, borderRadius: 5, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  toolbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  count: { fontSize: 15, fontWeight: '700', color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8, maxWidth: 640 },
  chip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  chipOn: { backgroundColor: '#fff', borderColor: '#fff' },
  chipText: { color: '#fff', fontSize: 14, fontWeight: '600' },
});

// switcher: mobile has its own Explore screen; web and desktop share the rich event grid & filter sidebar
import { getMode } from '../../lib/mode';
import MobileExplore from '../../views/mobile/Explore';
export default function EventsRoute() {
  return getMode() === 'mobile' ? <MobileExplore /> : <WebEvents />;
}
