import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { Booking } from '@eventora/shared';
import { api } from '../../lib/api';
import { formatDate, formatMoney, formatTime } from '../../lib/format';
import { colors, radius } from '../../lib/theme';
import { Cover } from '../../components/Cover';
import { DashHeader } from '../../components/Dashboard';
import { Badge, Button, EmptyState, ErrorText, Segmented, Skeleton } from '../../components/ui';

const tone = { CONFIRMED: 'success', PENDING: 'warning', EXPIRED: 'neutral', CANCELLED: 'danger' } as const;
const label = { CONFIRMED: 'Confirmed', PENDING: 'Awaiting payment', EXPIRED: 'Expired', CANCELLED: 'Cancelled' } as const;
type Filter = 'ALL' | 'CONFIRMED' | 'PENDING' | 'OTHER';

function WebOrders() {
  const router = useRouter();
  const [orders, setOrders] = useState<Booking[] | null>(null);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    api.myBookings().then(setOrders).catch((e) => setError(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => (orders ?? []).filter((o) => {
    if (filter === 'CONFIRMED') return o.status === 'CONFIRMED';
    if (filter === 'PENDING') return o.status === 'PENDING';
    if (filter === 'OTHER') return o.status === 'EXPIRED' || o.status === 'CANCELLED';
    return true;
  }), [orders, filter]);

  const open = (o: Booking) => {
    const live = o.status === 'PENDING' && new Date(o.expires_at) > new Date();
    if (o.status === 'CONFIRMED') router.push(`/confirmation/${o.booking_id}`);
    else if (live) router.push(`/checkout/${o.booking_id}`);
    else router.push(`/events/${o.event_id}`);
  };

  return (
    <>
      <DashHeader title="Orders" subtitle="Everything you have booked." action={<Button title="Refresh" size="sm" variant="ghost" icon="refresh-cw" onPress={load} />} />
      <Segmented<Filter>
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'ALL', label: 'All' },
          { value: 'CONFIRMED', label: 'Confirmed' },
          { value: 'PENDING', label: 'Pending' },
          { value: 'OTHER', label: 'Past' },
        ]}
      />
      <ErrorText>{error}</ErrorText>
      {orders == null && !error && <View style={{ gap: 12 }}><Skeleton height={96} /><Skeleton height={96} /></View>}
      {orders && shown.length === 0 && (
        <EmptyState
          icon="shopping-bag"
          title={filter === 'ALL' ? 'No orders yet' : 'No matching orders'}
          text={filter === 'ALL' ? 'Your bookings will be listed here.' : 'Try another status filter.'}
          action={filter === 'ALL' ? <Button title="Find an event" onPress={() => router.push('/events')} /> : <Button title="Show all" variant="secondary" onPress={() => setFilter('ALL')} />}
        />
      )}
      <View style={{ gap: 12 }}>
        {shown.map((o) => (
          <Pressable key={o.booking_id} onPress={() => open(o)} style={({ hovered }: any) => [styles.row, hovered && { borderColor: colors.primary }]}>
            <Cover category={o.category} imageUrl={o.image_url} height={84} iconSize={26} style={{ width: 84, borderRadius: radius.md }} />
            <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
              <Text style={styles.name} numberOfLines={1}>{o.event_title}</Text>
              <Text style={styles.muted}>{o.event_date ? `${formatDate(o.event_date)} · ${formatTime(o.start_time)}` : ''}</Text>
              <Text style={styles.muted}>Order #{o.booking_id} · {o.seat_count} {o.seat_count === 1 ? 'seat' : 'seats'}</Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 6 }}>
              <Text style={styles.total}>{formatMoney(o.total_amount)}</Text>
              <Badge label={label[o.status]} tone={tone[o.status]} />
            </View>
          </Pressable>
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 14, alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.lg, padding: 12, borderWidth: 1, borderColor: colors.border },
  name: { fontSize: 16, fontWeight: '800', color: colors.text },
  muted: { fontSize: 13, color: colors.muted },
  total: { fontSize: 16, fontWeight: '800', color: colors.text },
});

// switcher: each interface (website / mobile app / desktop software) has its own screen
import { getMode } from '../../lib/mode';
import { MobileScreen } from '../../components/mobile/MobileScreen';
import DesktopOrders from '../../views/desktop/Orders';
export default function OrdersRoute() {
  const mode = getMode();
  return mode === 'mobile' ? <MobileScreen title="Orders"><WebOrders /></MobileScreen> : mode === 'desktop' ? <DesktopOrders /> : <WebOrders />;
}
