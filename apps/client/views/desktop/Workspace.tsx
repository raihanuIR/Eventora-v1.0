import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MAX_SEATS_PER_BOOKING, type EventDetail, type EventSeat, type EventSummary } from '@eventora/shared';
import { api, ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { dayMonth, formatDate, formatMoney, formatTime, isPast } from '../../lib/format';
import { clearSelection, loadSelection, saveSelection } from '../../lib/selection';
import { CATEGORIES, colors, desk, radius, tierColorFor } from '../../lib/theme';
import { useSeats } from '../../hooks/useSeats';
import { SeatMap } from '../../components/SeatMap';
import { Cover } from '../../components/Cover';
import { Icon } from '../../components/Icon';
import { availability } from '../../components/EventCard';
import { Badge, Button, ErrorText, Skeleton } from '../../components/ui';

/** Right pane: one event, its live seat map and the order bar. */
function EventPane({ eventId, onOpenCheckout }: { eventId: number; onOpenCheckout: (bookingId: number) => void }) {
  const router = useRouter();
  const { user } = useAuth();
  const { seats, loading, error: loadError, reload } = useSeats(eventId);
  const [event, setEvent] = useState<EventDetail | null>(null);
  const [selected, setSelected] = useState<Set<number>>(() => new Set(loadSelection(eventId)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { setEvent(null); setSelected(new Set(loadSelection(eventId))); setError(null); api.event(eventId).then(setEvent).catch(() => {}); }, [eventId]);

  // drop seats that someone else took while we were looking
  useEffect(() => {
    if (!seats.length) return;
    setSelected((prev) => {
      const ok = new Set([...prev].filter((id) => seats.find((s) => s.event_seat_id === id)?.status === 'AVAILABLE'));
      if (ok.size !== prev.size) setError('A seat you chose was just taken, so it was removed.');
      return ok.size === prev.size ? prev : ok;
    });
  }, [seats]);

  const chosen = useMemo(() => seats.filter((s) => selected.has(s.event_seat_id)), [seats, selected]);
  const total = chosen.reduce((sum, s) => sum + Number(s.price), 0);

  const toggle = useCallback((seat: EventSeat) => {
    setError(null);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(seat.event_seat_id)) next.delete(seat.event_seat_id);
      else if (next.size >= MAX_SEATS_PER_BOOKING) { setError(`Up to ${MAX_SEATS_PER_BOOKING} seats per order.`); return prev; }
      else next.add(seat.event_seat_id);
      return next;
    });
  }, []);

  const reserve = async () => {
    saveSelection(eventId, [...selected]);
    if (!user) { router.push({ pathname: '/login', params: { next: `/events/${eventId}` } }); return; }
    setBusy(true); setError(null);
    try {
      const b = await api.hold(eventId, [...selected]);
      clearSelection(eventId);
      onOpenCheckout(b.booking_id);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) { setError('Someone just took one of those seats. Pick again.'); setSelected(new Set()); reload(); }
      else if (e instanceof ApiError && e.status === 403) setError('Only customer accounts can book tickets.');
      else setError((e as Error).message);
    } finally { setBusy(false); }
  };

  if (!event) return <View style={{ padding: 24, gap: 12 }}><Skeleton height={28} width="50%" /><Skeleton height={16} width="30%" /><Skeleton height={320} /></View>;

  const avail = availability(event);
  const blocked = event.status !== 'PUBLISHED' || isPast(event.event_date) || avail.soldOut;
  const reason = event.status === 'CANCELLED' ? 'Cancelled' : isPast(event.event_date) ? 'Ended' : avail.soldOut ? 'Sold out' : null;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, gap: 16 }}>
        {/* header */}
        <View style={styles.eHead}>
          <Cover category={event.category} imageUrl={event.image_url} seed={event.event_id} height={84} style={{ width: 120, borderRadius: radius.md }} />
          <View style={{ flex: 1, gap: 5 }}>
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              <Badge label={event.category} tone="primary" />
              <Badge label={reason ?? avail.label} tone={reason ? 'danger' : avail.tone} />
            </View>
            <Text style={styles.eTitle} numberOfLines={1}>{event.title}</Text>
            <View style={styles.eMeta}>
              <Icon name="calendar" size={13} color={colors.muted} /><Text style={styles.metaText}>{formatDate(event.event_date)} · {formatTime(event.start_time)}</Text>
              <Icon name="map-pin" size={13} color={colors.muted} /><Text style={styles.metaText}>{event.venue.name}, {event.venue.city}</Text>
              <Icon name="user" size={13} color={colors.muted} /><Text style={styles.metaText}>{event.organizer_name}</Text>
            </View>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.fromLabel}>From</Text>
            <Text style={styles.price}>{formatMoney(event.min_price)}</Text>
          </View>
        </View>
        <Text style={styles.desc} numberOfLines={2}>{event.description}</Text>

        {/* seat map */}
        <View style={styles.mapBox}>
          <ErrorText>{loadError}</ErrorText>
          {loading && !seats.length ? <Skeleton height={380} /> : <SeatMap seats={seats} selected={selected} onToggle={toggle} height={430} />}
        </View>
      </ScrollView>

      {/* order bar */}
      <View style={styles.order}>
        <View style={{ flex: 1, gap: 6 }}>
          {error ? <ErrorText>{error}</ErrorText> : null}
          {chosen.length === 0 ? (
            <Text style={styles.hint}>{blocked ? (reason ?? 'Not available') : 'Click seats on the map to add them to your order.'}</Text>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {chosen.map((s) => (
                <Pressable key={s.event_seat_id} onPress={() => toggle(s)} style={styles.seatChip}>
                  <View style={[styles.dot, { backgroundColor: tierColorFor(s.seat_type) }]} />
                  <Text style={styles.seatChipText}>{s.section} {s.row_label}{s.seat_number}</Text>
                  <Text style={styles.seatChipPrice}>{formatMoney(s.price)}</Text>
                  <Icon name="x" size={12} color={colors.muted} />
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.fromLabel}>{chosen.length} {chosen.length === 1 ? 'seat' : 'seats'}</Text>
          <Text style={styles.total}>{formatMoney(total)}</Text>
        </View>
        <Button title={user ? 'Reserve seats' : 'Sign in to reserve'} onPress={reserve} loading={busy} disabled={blocked || chosen.length === 0} iconRight="arrow-right" />
      </View>
    </View>
  );
}

type Sort = 'soon' | 'low' | 'high';
const SORTS: { key: Sort; label: string }[] = [
  { key: 'soon', label: 'Soonest' },
  { key: 'low', label: 'Price ↑' },
  { key: 'high', label: 'Price ↓' },
];

/** Desktop events workspace: list on the left, selected event with seat map on the right. */
export default function DesktopWorkspace({ eventId }: { eventId?: number }) {
  const router = useRouter();
  const params = useLocalSearchParams<{ category?: string }>();
  const [events, setEvents] = useState<EventSummary[] | null>(null);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState(params.category ?? 'All');
  const [city, setCity] = useState('All');
  const [sort, setSort] = useState<Sort>('soon');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(eventId ?? null);
  const [error, setError] = useState<string | null>(null);

  const searchRef = React.useRef<any>(null);

  useEffect(() => {
    api.events().then((e) => { setEvents(e); if (selectedId == null && e[0]) setSelectedId(e[0].event_id); }).catch((e) => { setError(e.message); setEvents([]); });
  }, []);
  useEffect(() => { if (eventId != null) setSelectedId(eventId); }, [eventId]);
  useEffect(() => { if (params.category) setCategory(params.category); }, [params.category]);

  const cities = useMemo(() => {
    const set = new Set((events ?? []).map((e) => e.venue.city).filter(Boolean));
    return ['All', ...Array.from(set).sort()];
  }, [events]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = (events ?? []).filter((e) => {
      if (category !== 'All' && e.category !== category) return false;
      if (city !== 'All' && e.venue.city !== city) return false;
      if (onlyAvailable && (availability(e).soldOut || isPast(e.event_date))) return false;
      if (needle && !`${e.title} ${e.venue.name} ${e.venue.city}`.toLowerCase().includes(needle)) return false;
      return true;
    });
    if (sort === 'low') list.sort((a, b) => Number(a.min_price ?? 0) - Number(b.min_price ?? 0));
    else if (sort === 'high') list.sort((a, b) => Number(b.min_price ?? 0) - Number(a.min_price ?? 0));
    else list.sort((a, b) => `${a.event_date} ${a.start_time}`.localeCompare(`${b.event_date} ${b.start_time}`));
    return list;
  }, [events, q, category, city, sort, onlyAvailable]);

  const hasFilters = q.trim() !== '' || category !== 'All' || city !== 'All' || onlyAvailable || sort !== 'soon';
  const clearFilters = () => { setQ(''); setCategory('All'); setCity('All'); setOnlyAvailable(false); setSort('soon'); };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === '/') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && shown.length > 0) {
        e.preventDefault();
        const idx = shown.findIndex((x) => x.event_id === selectedId);
        const next = e.key === 'ArrowDown'
          ? Math.min(shown.length - 1, idx + 1)
          : Math.max(0, (idx === -1 ? 0 : idx - 1));
        setSelectedId(shown[next].event_id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shown, selectedId]);

  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      {/* list pane */}
      <View style={styles.list}>
        <View style={styles.listHead}>
          <Text style={styles.listTitle}>Events</Text>
          <Text style={styles.count}>{events ? shown.length : '…'}</Text>
        </View>
        <View style={styles.searchBox}>
          <Icon name="search" size={14} color={colors.muted} />
          <TextInput ref={searchRef} value={q} onChangeText={setQ} placeholder="Filter events, venues, city (/)" placeholderTextColor="#98a2b3" style={styles.searchInput} />
          {q ? (
            <Pressable onPress={() => setQ('')} hitSlop={6}>
              <Icon name="x" size={14} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
        {/* wraps onto extra lines: a mouse can't swipe a sideways-scrolling row */}
        <View style={styles.cats}>
          {['All', ...CATEGORIES.filter((c) => c !== 'Other')].map((c) => (
            <Pressable key={c} onPress={() => setCategory(c)} style={[styles.cat, category === c && styles.catActive]}>
              <Text style={[styles.catText, category === c && { color: '#fff' }]}>{c}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.filterBar}>
          <View style={styles.sortGroup}>
            {SORTS.map((s) => (
              <Pressable key={s.key} onPress={() => setSort(s.key)} style={[styles.filterPill, sort === s.key && styles.filterPillActive]}>
                <Text style={[styles.filterText, sort === s.key && { color: colors.primary }]}>{s.label}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable onPress={() => setOnlyAvailable((v) => !v)} style={[styles.filterPill, onlyAvailable && styles.filterPillActive]}>
            <Text style={[styles.filterText, onlyAvailable && { color: colors.primary }]}>Available</Text>
          </Pressable>
        </View>
        {cities.length > 2 && (
          <View style={styles.cityRow}>
            {cities.map((c) => (
              <Pressable key={c} onPress={() => setCity(c)} style={[styles.filterPill, city === c && styles.filterPillActive]}>
                <Text style={[styles.filterText, city === c && { color: colors.primary }]}>{c === 'All' ? 'All cities' : c}</Text>
              </Pressable>
            ))}
          </View>
        )}
        <ScrollView style={{ flex: 1 }}>
          {error ? <Text style={{ color: colors.danger, padding: 16 }}>{error}</Text> : null}
          {events == null && <View style={{ padding: 12, gap: 8 }}><Skeleton height={56} /><Skeleton height={56} /><Skeleton height={56} /></View>}
          {shown.map((e) => {
            const active = e.event_id === selectedId;
            const { day, month } = dayMonth(e.event_date);
            const a = availability(e);
            return (
              <Pressable key={e.event_id} onPress={() => setSelectedId(e.event_id)} style={({ hovered }: any) => [styles.row, hovered && { backgroundColor: desk.workspace }, active && styles.rowActive]}>
                <View style={styles.dateBox}><Text style={styles.dateDay}>{day}</Text><Text style={styles.dateMonth}>{month}</Text></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>{e.title}</Text>
                  <Text style={styles.rowMeta} numberOfLines={1}>{formatTime(e.start_time)} · {e.venue.name}</Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 3 }}>
                  <Text style={styles.rowPrice}>{formatMoney(e.min_price)}</Text>
                  <View style={[styles.statusDot, { backgroundColor: a.soldOut ? colors.danger : a.tone === 'warning' ? '#f59e0b' : colors.success }]} />
                </View>
              </Pressable>
            );
          })}
          {events && shown.length === 0 && (
            <View style={{ padding: 24, alignItems: 'center', gap: 10 }}>
              <Text style={styles.empty}>No events match your filters.</Text>
              {hasFilters && <Button title="Clear filters" size="sm" variant="secondary" onPress={clearFilters} />}
            </View>
          )}
        </ScrollView>
      </View>

      {/* detail pane */}
      <View style={{ flex: 1, backgroundColor: desk.workspace, minWidth: 0 }}>
        {selectedId != null
          ? <EventPane key={selectedId} eventId={selectedId} onOpenCheckout={(id) => router.push(`/checkout/${id}`)} />
          : <View style={styles.none}><Icon name="calendar" size={36} color={colors.border} /><Text style={styles.noneText}>Select an event to see its seats</Text></View>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { width: 340, backgroundColor: desk.pane, borderRightWidth: 1, borderRightColor: desk.line },
  listHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8 },
  listTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  count: { fontSize: 12, color: colors.muted, fontWeight: '700', backgroundColor: desk.workspace, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 12, paddingHorizontal: 10, height: 32, borderRadius: radius.sm, backgroundColor: desk.workspace, borderWidth: 1, borderColor: desk.line },
  searchInput: { flex: 1, fontSize: 13, color: colors.text, ...({ outlineStyle: 'none' } as any) },
  cats: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, paddingTop: 10, paddingBottom: 6, gap: 6 },
  cat: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: desk.line },
  catActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  catText: { fontSize: 12, fontWeight: '700', color: colors.textSoft },
  filterBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingBottom: 8, gap: 6 },
  sortGroup: { flexDirection: 'row', gap: 4 },
  cityRow: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, paddingBottom: 8, gap: 4 },
  filterPill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: desk.workspace },
  filterPillActive: { backgroundColor: colors.primarySoft },
  filterText: { fontSize: 11, fontWeight: '700', color: colors.muted },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: 1, borderTopColor: desk.line, borderLeftWidth: 3, borderLeftColor: 'transparent' },
  rowActive: { backgroundColor: colors.primarySoft, borderLeftColor: colors.primary },
  dateBox: { width: 38, alignItems: 'center', backgroundColor: desk.workspace, borderRadius: 8, paddingVertical: 4 },
  dateDay: { fontSize: 15, fontWeight: '700', color: colors.text, lineHeight: 17 },
  dateMonth: { fontSize: 9, fontWeight: '700', color: colors.primary, letterSpacing: 0.5 },
  rowTitle: { fontSize: 13, fontWeight: '700', color: colors.text },
  rowMeta: { fontSize: 11, color: colors.muted, marginTop: 1 },
  rowPrice: { fontSize: 12, fontWeight: '600', color: colors.text },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  empty: { padding: 24, textAlign: 'center', color: colors.muted, fontSize: 13 },
  none: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  noneText: { color: colors.muted },

  eHead: { flexDirection: 'row', gap: 16, alignItems: 'center', backgroundColor: desk.pane, borderWidth: 1, borderColor: desk.line, borderRadius: radius.lg, padding: 12 },
  eTitle: { fontSize: 20, fontWeight: '700', color: colors.text, letterSpacing: -0.4 },
  eMeta: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  metaText: { fontSize: 12, color: colors.muted, marginRight: 8 },
  fromLabel: { fontSize: 11, color: colors.muted, fontWeight: '600' },
  price: { fontSize: 22, fontWeight: '600', color: colors.text },
  desc: { fontSize: 13, color: colors.textSoft, lineHeight: 19 },
  mapBox: { backgroundColor: desk.pane, borderWidth: 1, borderColor: desk.line, borderRadius: radius.lg, padding: 14 },
  order: { flexDirection: 'row', alignItems: 'center', gap: 18, paddingHorizontal: 20, paddingVertical: 12, backgroundColor: desk.pane, borderTopWidth: 1, borderTopColor: desk.line, minHeight: 68 },
  hint: { fontSize: 13, color: colors.muted },
  seatChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8, backgroundColor: desk.workspace, borderWidth: 1, borderColor: desk.line },
  seatChipText: { fontSize: 12, fontWeight: '700', color: colors.text },
  seatChipPrice: { fontSize: 11, color: colors.muted },
  dot: { width: 9, height: 9, borderRadius: 3 },
  total: { fontSize: 22, fontWeight: '700', color: colors.text },
});
