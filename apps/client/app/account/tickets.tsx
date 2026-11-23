import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { Ticket } from '@eventora/shared';
import { api } from '../../lib/api';
import { isPast, seatLabel } from '../../lib/format';
import { colors, radius } from '../../lib/theme';
import { DashHeader } from '../../components/Dashboard';
import { TicketCard } from '../../components/TicketCard';
import { openDirections } from '../../components/WhereCard';
import { directionsUrl } from '../../lib/geo';
import { printCounterTickets } from '../../lib/print';
import { shareTickets } from '../../lib/share';
import { Button, EmptyState, ErrorText, Segmented, Skeleton } from '../../components/ui';

// FR12: my tickets, grouped by order, split into upcoming and past.
function WebTickets() {
  const router = useRouter();
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [open, setOpen] = useState<Set<number>>(new Set());
  const toggleOpen = (id: number) => setOpen((p) => new Set(p).add(id));

  const load = useCallback(() => {
    setError(null);
    api.myTickets().then(setTickets).catch((e) => setError(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  const groups = useMemo(() => {
    const list = (tickets ?? []).filter((t) => {
      const past = (t.event_date ? isPast(t.event_date) : false) || t.status !== 'VALID';
      return tab === 'past' ? past : !past;
    });
    const m = new Map<number, Ticket[]>();
    list.forEach((t) => m.set(t.booking_id ?? 0, [...(m.get(t.booking_id ?? 0) ?? []), t]));
    return [...m.values()];
  }, [tickets, tab]);

  return (
    <>
      <DashHeader title="My tickets" subtitle="Show the QR code at the entrance. Each code works once." action={<Button title="Refresh" size="sm" variant="ghost" icon="refresh-cw" onPress={load} />} />
      <Segmented value={tab} onChange={setTab} options={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'past', label: 'Past & used' }]} />
      <ErrorText>{error}</ErrorText>
      {tickets == null && !error && <View style={{ gap: 12 }}><Skeleton height={150} /><Skeleton height={150} /></View>}
      {tickets && groups.length === 0 && (
        <EmptyState
          icon={tab === 'upcoming' ? 'tag' : 'archive'}
          title={tab === 'upcoming' ? 'No upcoming tickets' : 'Nothing here yet'}
          text={tab === 'upcoming' ? 'When you book an event, your QR tickets will appear here.' : 'Used and past tickets will show up here.'}
          action={tab === 'upcoming' ? <Button title="Browse events" onPress={() => router.push('/events')} /> : undefined}
        />
      )}
      <View style={{ gap: 28 }}>
        {groups.map((g) => (
          <View key={g[0].booking_id} style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <Text style={styles.groupTitle}>{g[0].event_title} <Text style={styles.count}>· {g.length} {g.length === 1 ? 'ticket' : 'tickets'}</Text></Text>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                {Platform.OS === 'web' ? <Button title="Print all" icon="printer" size="sm" variant="secondary" onPress={() => printCounterTickets(g)} /> : null}
                <Button title="Share" icon="share-2" size="sm" variant="secondary" onPress={() => void shareTickets(g)} />
                {ticketVenue(g[0]) ? <Button title="Open in Maps" size="sm" variant="quiet" icon="map-pin" onPress={() => openDirections(ticketVenue(g[0])!)} /> : null}
              </View>
            </View>
            {g.length > 3 && !open.has(g[0].booking_id ?? 0) ? (
              <Pressable onPress={() => toggleOpen(g[0].booking_id ?? 0)} style={styles.compact} accessibilityRole="button">
                <Text style={styles.compactText}>{g.length} tickets: {g.slice(0, 3).map((t) => (t.section ? seatLabel({ section: t.section, row_label: t.row_label ?? '', seat_number: t.seat_number ?? 0 }) : `#${t.ticket_id}`)).join(', ')} and more</Text>
                <Text style={styles.compactLink}>Show all</Text>
              </Pressable>
            ) : g.map((t) => <TicketCard key={t.ticket_id} ticket={t} siblings={g} />)}
          </View>
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  groupTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
  compact: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  compactText: { flex: 1, color: colors.textSoft, fontSize: 13 },
  compactLink: { color: colors.primary, fontWeight: '600', fontSize: 13 },
  count: { color: colors.muted, fontWeight: '600' },
});

// switcher: each interface (website / mobile app / desktop software) has its own screen
import { getMode } from '../../lib/mode';
import MobileTickets from '../../views/mobile/Tickets';
import DesktopTickets from '../../views/desktop/Tickets';
const ticketVenue = (t: Ticket) => {
  const v = { name: t.venue_name, address: t.venue_address, city: t.venue_city, latitude: t.venue_lat, longitude: t.venue_lng };
  return directionsUrl(v) ? v : null;
};

export default function TicketsRoute() {
  const mode = getMode();
  return mode === 'mobile' ? <MobileTickets /> : mode === 'desktop' ? <DesktopTickets /> : <WebTickets />;
}
