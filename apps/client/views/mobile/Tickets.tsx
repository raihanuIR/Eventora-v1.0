import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import QRCode from 'react-native-qrcode-svg';
import type { Ticket } from '@eventora/shared';
import { api } from '../../lib/api';
import { formatDate, formatTime, isPast, seatLabel } from '../../lib/format';
import { categoryLook, colors, radius, shadow } from '../../lib/theme';
import { Guard } from '../../components/Guard';
import { Icon } from '../../components/Icon';
import { LargeTitle } from '../../components/mobile/AppBar';
import { Badge, Button, EmptyState, Segmented, Skeleton } from '../../components/ui';
import { TicketNameEditor } from '../../components/TicketNameEditor';
import { QrModal } from '../../components/QrModal';
import { FeedbackBox } from '../../components/FeedbackBox';
import { openDirections } from '../../components/WhereCard';
import { directionsUrl } from '../../lib/geo';
import { printBadges, printTicket } from '../../lib/print';

/** Ticket wallet: swipe left/right through your QR tickets. */
function Wallet() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [index, setIndex] = useState(0);
  const [bigQr, setBigQr] = useState<Ticket | null>(null);
  const [names, setNames] = useState<Record<number, string | null>>({});
  const listRef = useRef<FlatList>(null);

  const load = useCallback(() => {
    api.myTickets().then(setTickets).catch(() => setTickets([]));
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { setIndex(0); listRef.current?.scrollToOffset({ offset: 0, animated: false }); }, [tab]);

  const list = useMemo(() => (tickets ?? []).filter((t) => {
    const past = (t.event_date ? isPast(t.event_date) : false) || t.status !== 'VALID';
    return tab === 'past' ? past : !past;
  }), [tickets, tab]);

  const cardW = width - 56;

  return (
    <View style={{ flex: 1 }}>
      <LargeTitle
        title="Tickets"
        subtitle="Swipe to see all your tickets"
        right={<Pressable onPress={load} hitSlop={10}><Icon name="refresh-cw" size={20} color={colors.textSoft} /></Pressable>}
      />
      <View style={{ paddingHorizontal: 20, paddingVertical: 10 }}>
        <Segmented value={tab} onChange={setTab} options={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'past', label: 'Past & used' }]} />
      </View>

      {tickets == null ? (
        <View style={{ padding: 20 }}><Skeleton height={420} style={{ borderRadius: radius.xl }} /></View>
      ) : list.length === 0 ? (
        <EmptyState icon="tag" title={tab === 'upcoming' ? 'No upcoming tickets' : 'Nothing here yet'} text={tab === 'upcoming' ? 'Book an event and your QR tickets will appear here.' : 'Used and past tickets show up here.'} action={tab === 'upcoming' ? <Button title="Explore events" onPress={() => router.navigate('/events')} /> : undefined} />
      ) : (
        <>
          <FlatList
            ref={listRef}
            horizontal
            data={list}
            keyExtractor={(t) => String(t.ticket_id)}
            extraData={names}
            showsHorizontalScrollIndicator={false}
            snapToInterval={cardW + 14}
            decelerationRate="fast"
            contentContainerStyle={{ paddingHorizontal: 28, gap: 14, paddingVertical: 8 }}
            onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / (cardW + 14)))}
            renderItem={({ item }) => {
              const look = categoryLook(item.category);
              const used = item.status !== 'VALID';
              return (
                <View style={[styles.card, { width: cardW }, used && { opacity: 0.6 }]}>
                  <LinearGradient colors={look.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.head}>
                    <Badge label={item.status === 'VALID' ? 'Valid' : item.status === 'USED' ? 'Used' : 'Cancelled'} tone="dark" />
                    <Text style={styles.title} numberOfLines={2}>{item.event_title}</Text>
                    <View style={styles.row}><Icon name="calendar" size={13} color="#fff" /><Text style={styles.headText}>{item.event_date ? `${formatDate(item.event_date)} · ${formatTime(item.start_time)}` : ''}</Text></View>
                    <View style={styles.row}><Icon name="map-pin" size={13} color="#fff" /><Text style={styles.headText}>{item.venue_name}</Text></View>
                  </LinearGradient>
                  <View style={styles.tear}>
                    <View style={[styles.notch, { left: -12 }]} />
                    <View style={styles.dash} />
                    <View style={[styles.notch, { right: -12 }]} />
                  </View>
                  <View style={styles.body}>
                    <Pressable onPress={() => setBigQr(item)} accessibilityRole="button" accessibilityLabel="Show QR code full screen"><View style={styles.qr}><QRCode value={item.qr_code} size={Math.min(190, cardW - 90)} backgroundColor="#fff" /></View></Pressable>
                    <Text style={styles.seat}>{seatLabel({ section: item.section ?? '', row_label: item.row_label ?? '', seat_number: item.seat_number ?? 0 })}</Text>
                    <Text style={styles.hint}>{item.seat_type} · Ticket #{item.ticket_id}</Text>
                    <TicketNameEditor ticket={item} name={item.ticket_id in names ? names[item.ticket_id] : item.attendee_name} onSaved={(n) => setNames((p) => ({ ...p, [item.ticket_id]: n }))} />
                    <FeedbackBox ticket={item} name={item.ticket_id in names ? names[item.ticket_id] : item.attendee_name} />
                    <View style={styles.codeBox}>
                      <Text selectable style={styles.codeText}>{item.qr_code}</Text>
                    </View>
                    <Text style={styles.hint}>Show this code at the entrance</Text>
                    {directionsUrl({ name: item.venue_name, address: item.venue_address, city: item.venue_city, latitude: item.venue_lat, longitude: item.venue_lng }) ? (
                      <Button title="Open in Maps" icon="map-pin" size="sm" variant="quiet" onPress={() => openDirections({ name: item.venue_name, address: item.venue_address, city: item.venue_city, latitude: item.venue_lat, longitude: item.venue_lng })} />
                    ) : null}
                    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                      <Button title="Ticket PDF" icon="file-text" size="sm" variant="ghost" onPress={() => printTicket(item, 'a4')} />
                      {item.status === 'VALID' && <Button title="Badge PDF" icon="award" size="sm" variant="ghost" onPress={() => printBadges([{ ...item, attendee_name: item.ticket_id in names ? names[item.ticket_id] : item.attendee_name }])} />}
                    </View>
                  </View>
                </View>
              );
            }}
          />
          <View style={styles.dots}>
            {list.map((t, i) => <View key={t.ticket_id} style={[styles.pageDot, i === index && styles.pageDotActive]} />)}
          </View>
        </>
      )}
      <QrModal ticket={bigQr} siblings={bigQr ? (tickets ?? []).filter((t) => t.booking_id === bigQr.booking_id && t.status === 'VALID') : undefined} onClose={() => setBigQr(null)} />
    </View>
  );
}

export default function MobileTickets() {
  return <Guard><Wallet /></Guard>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, ...shadow.lift },
  head: { padding: 20, gap: 6 },
  title: { color: '#fff', fontSize: 22, fontWeight: '700', letterSpacing: -0.5, lineHeight: 27, marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  headText: { color: 'rgba(255,255,255,0.92)', fontSize: 13, fontWeight: '600' },
  tear: { height: 24, justifyContent: 'center', backgroundColor: colors.surface },
  notch: { position: 'absolute', width: 24, height: 24, borderRadius: 12, backgroundColor: colors.bg, top: 0 },
  dash: { marginHorizontal: 20, borderTopWidth: 2, borderStyle: 'dashed', borderColor: colors.border },
  body: { alignItems: 'center', paddingHorizontal: 20, paddingBottom: 24, gap: 6 },
  qr: { padding: 12, backgroundColor: '#fff', borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, marginBottom: 6 },
  seat: { fontSize: 17, fontWeight: '600', color: colors.text },
  hint: { fontSize: 12, color: colors.muted },
  codeBox: { marginTop: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.sm, backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border },
  codeText: { fontSize: 11, color: colors.textSoft, fontWeight: '600', letterSpacing: 0.4 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingVertical: 14 },
  pageDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.border },
  pageDotActive: { width: 20, backgroundColor: colors.primary },
});
