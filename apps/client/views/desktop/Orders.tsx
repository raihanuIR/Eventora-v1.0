import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { Booking, Ticket } from '@eventora/shared';
import { api } from '../../lib/api';
import { formatDate, formatMoney, formatTime, seatLabel } from '../../lib/format';
import { printReceipt } from '../../lib/print';
import { colors, desk, radius, tierColorFor } from '../../lib/theme';
import { Guard } from '../../components/Guard';
import { Cover } from '../../components/Cover';
import { Icon } from '../../components/Icon';
import { Badge, Button, EmptyState, Skeleton } from '../../components/ui';

const tone = { CONFIRMED: 'success', PENDING: 'warning', EXPIRED: 'neutral', CANCELLED: 'danger' } as const;
const label = { CONFIRMED: 'Confirmed', PENDING: 'Awaiting payment', EXPIRED: 'Expired', CANCELLED: 'Cancelled' } as const;

type Filter = 'ALL' | 'CONFIRMED' | 'PENDING' | 'OTHER';

function OrderDetailPane({ bookingId, onChanged }: { bookingId: number; onChanged: () => void }) {
  const router = useRouter();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [confirmRelease, setConfirmRelease] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setBooking(null);
    setConfirmRelease(false);
    api.booking(bookingId).then(setBooking).catch(() => {});
    api.myTickets().then((all) => setTickets(all.filter((t) => t.booking_id === bookingId))).catch(() => {});
  }, [bookingId]);

  if (!booking) return <View style={{ padding: 24, gap: 12 }}><Skeleton height={100} /><Skeleton height={220} /></View>;

  const live = booking.status === 'PENDING' && new Date(booking.expires_at) > new Date();

  const cancelHold = async () => {
    setBusy(true);
    try {
      await api.cancelBooking(booking.booking_id);
      onChanged();
    } finally { setBusy(false); }
  };

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 24, gap: 18, maxWidth: 860 }}>
      <View style={styles.dHead}>
        <Cover category={booking.category} imageUrl={booking.image_url} height={84} iconSize={26} style={{ width: 110, borderRadius: radius.md }} />
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Badge label={label[booking.status]} tone={tone[booking.status]} />
            <Text style={styles.meta}>Order #{booking.booking_id}</Text>
          </View>
          <Text style={styles.dTitle}>{booking.event_title}</Text>
          {booking.event_date && (
            <View style={styles.line}>
              <Icon name="calendar" size={13} color={colors.muted} />
              <Text style={styles.meta}>{formatDate(booking.event_date)} · {formatTime(booking.start_time)}</Text>
              {booking.venue_name ? <><Icon name="map-pin" size={13} color={colors.muted} /><Text style={styles.meta}>{booking.venue_name}</Text></> : null}
            </View>
          )}
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.meta}>Total</Text>
          <Text style={styles.dTotal}>{formatMoney(booking.total_amount)}</Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.h2}>Seats</Text>
        {(booking.seats ?? []).length === 0 ? (
          <Text style={styles.meta}>Seat details unavailable.</Text>
        ) : (
          (booking.seats ?? []).map((s) => (
            <View key={s.event_seat_id} style={styles.seatRow}>
              <View style={[styles.dot, { backgroundColor: tierColorFor(s.seat_type) }]} />
              <Text style={styles.seatText}>{seatLabel(s)}</Text>
              <Text style={styles.meta}>{s.seat_type}</Text>
              <Text style={styles.seatPrice}>{formatMoney(s.price)}</Text>
            </View>
          ))
        )}
      </View>

      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        {booking.status === 'CONFIRMED' && (
          <>
            <Button title="View tickets" icon="tag" onPress={() => router.push('/account/tickets')} />
            <Button title="Print receipt" icon="printer" variant="secondary" onPress={() => printReceipt(booking, tickets)} />
          </>
        )}
        {live && (
          <>
            <Button title="Complete payment" icon="credit-card" onPress={() => router.push(`/checkout/${booking.booking_id}`)} />
            {confirmRelease ? (
              <>
                <Button title="Confirm release" variant="danger" loading={busy} onPress={cancelHold} />
                <Button title="Keep hold" variant="ghost" onPress={() => setConfirmRelease(false)} />
              </>
            ) : (
              <Button title="Release hold" variant="danger" onPress={() => setConfirmRelease(true)} />
            )}
          </>
        )}
        <Button title="Open event" variant="ghost" icon="external-link" onPress={() => router.push(`/events/${booking.event_id}`)} />
      </View>
    </ScrollView>
  );
}

function Workspace() {
  const router = useRouter();
  const [orders, setOrders] = useState<Booking[] | null>(null);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    api.myBookings()
      .then((list) => { setOrders(list); setSelectedId((prev) => prev ?? list[0]?.booking_id ?? null); })
      .catch((e) => { setError(e.message); setOrders([]); });
  }, []);

  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => (orders ?? []).filter((o) => {
    if (filter === 'CONFIRMED') return o.status === 'CONFIRMED';
    if (filter === 'PENDING') return o.status === 'PENDING';
    if (filter === 'OTHER') return o.status === 'EXPIRED' || o.status === 'CANCELLED';
    return true;
  }), [orders, filter]);

  useEffect(() => {
    setSelectedId((prev) => (prev != null && shown.some((o) => o.booking_id === prev) ? prev : shown[0]?.booking_id ?? null));
  }, [shown]);

  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      <View style={styles.list}>
        <View style={styles.listHead}>
          <Text style={styles.listTitle}>Orders</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={styles.count}>{orders ? shown.length : '…'}</Text>
            <Pressable onPress={load} hitSlop={8}><Icon name="refresh-cw" size={14} color={colors.muted} /></Pressable>
          </View>
        </View>
        <View style={styles.filters}>
          {(['ALL', 'CONFIRMED', 'PENDING', 'OTHER'] as Filter[]).map((f) => (
            <Pressable key={f} onPress={() => setFilter(f)} style={[styles.pill, filter === f && styles.pillActive]}>
              <Text style={[styles.pillText, filter === f && { color: colors.primary }]}>
                {f === 'ALL' ? 'All' : f === 'CONFIRMED' ? 'Confirmed' : f === 'PENDING' ? 'Pending' : 'Past'}
              </Text>
            </Pressable>
          ))}
        </View>
        <ScrollView style={{ flex: 1 }}>
          {error ? <Text style={{ color: colors.danger, padding: 16, fontSize: 12 }}>{error}</Text> : null}
          {orders == null && <View style={{ padding: 12, gap: 8 }}><Skeleton height={62} /><Skeleton height={62} /></View>}
          {shown.map((o) => {
            const active = o.booking_id === selectedId;
            return (
              <Pressable key={o.booking_id} onPress={() => setSelectedId(o.booking_id)} style={({ hovered }: any) => [styles.row, hovered && { backgroundColor: desk.workspace }, active && styles.rowActive]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>{o.event_title}</Text>
                  <Text style={styles.rowMeta} numberOfLines={1}>#{o.booking_id} · {o.seat_count ?? 0} seats · {formatMoney(o.total_amount)}</Text>
                </View>
                <Badge label={label[o.status]} tone={tone[o.status]} />
              </Pressable>
            );
          })}
          {orders && shown.length === 0 && <Text style={styles.empty}>No orders in this filter.</Text>}
        </ScrollView>
      </View>

      <View style={{ flex: 1, backgroundColor: desk.workspace, minWidth: 0 }}>
        {selectedId != null
          ? <OrderDetailPane key={selectedId} bookingId={selectedId} onChanged={load} />
          : <EmptyState icon="shopping-bag" title="No order selected" text="Your bookings will appear here." action={<Button title="Browse events" onPress={() => router.navigate('/events')} />} />}
      </View>
    </View>
  );
}

export default function DesktopOrders() {
  return <Guard><Workspace /></Guard>;
}

const styles = StyleSheet.create({
  list: { width: 340, backgroundColor: desk.pane, borderRightWidth: 1, borderRightColor: desk.line },
  listHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8 },
  listTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  count: { fontSize: 12, color: colors.muted, fontWeight: '700', backgroundColor: desk.workspace, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  filters: { flexDirection: 'row', paddingHorizontal: 12, paddingBottom: 10, gap: 6 },
  pill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 6, backgroundColor: desk.workspace },
  pillActive: { backgroundColor: colors.primarySoft },
  pillText: { fontSize: 11, fontWeight: '700', color: colors.muted },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: 1, borderTopColor: desk.line, borderLeftWidth: 3, borderLeftColor: 'transparent' },
  rowActive: { backgroundColor: colors.primarySoft, borderLeftColor: colors.primary },
  rowTitle: { fontSize: 13, fontWeight: '700', color: colors.text },
  rowMeta: { fontSize: 11, color: colors.muted, marginTop: 2 },
  empty: { padding: 24, textAlign: 'center', color: colors.muted, fontSize: 13 },

  dHead: { flexDirection: 'row', gap: 16, alignItems: 'center', backgroundColor: desk.pane, borderWidth: 1, borderColor: desk.line, borderRadius: radius.lg, padding: 14 },
  dTitle: { fontSize: 20, fontWeight: '800', color: colors.text },
  dTotal: { fontSize: 22, fontWeight: '800', color: colors.text },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  meta: { fontSize: 12, color: colors.muted },
  card: { backgroundColor: desk.pane, borderWidth: 1, borderColor: desk.line, borderRadius: radius.lg, padding: 18, gap: 10 },
  h2: { fontSize: 15, fontWeight: '800', color: colors.text },
  seatRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: desk.line },
  dot: { width: 10, height: 10, borderRadius: 3 },
  seatText: { flex: 1, fontSize: 13, fontWeight: '700', color: colors.text },
  seatPrice: { fontSize: 13, fontWeight: '800', color: colors.text },
});
