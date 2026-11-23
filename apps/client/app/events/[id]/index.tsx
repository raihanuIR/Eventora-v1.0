import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { EventDetail, EventSummary } from '@eventora/shared';
import { api } from '../../../lib/api';
import { formatDate, formatMoney, formatTime, isPast } from '../../../lib/format';
import { colors, font, radius, shadow, tierColorFor } from '../../../lib/theme';
import { DateBlock } from '../../../components/DateBlock';
import { useBreakpoint } from '../../../hooks/useBreakpoint';
import { Container, Grid, Page, SectionTitle } from '../../../components/Layout';
import { Cover } from '../../../components/Cover';
import { SponsorStrip } from '../../../components/SponsorStrip';
import { WhereCard } from '../../../components/WhereCard';
import { hasPin } from '../../../lib/geo';
import { EventCard, availability } from '../../../components/EventCard';
import { Icon, IconName } from '../../../components/Icon';
import { Badge, Button, Card, EmptyState, Skeleton } from '../../../components/ui';

function WebEventPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { isDesktop, isPhone, columns } = useBreakpoint();
  const [event, setEvent] = useState<EventDetail | null>(null);
  const [more, setMore] = useState<EventSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [shared, setShared] = useState(false);

  const shareEvent = async () => {
    if (typeof window === 'undefined' || !event) return;
    const url = window.location.href;
    if ((navigator as any).share) {
      try { await (navigator as any).share({ title: event.title, url }); return; } catch {}
    }
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(url).catch(() => {});
      setShared(true);
      setTimeout(() => setShared(false), 2000);
    }
  };

  useEffect(() => {
    setEvent(null);
    api.event(Number(id)).then(setEvent).catch((e) => setError(e.message));
    api.events().then((all) => setMore(all.filter((e) => e.event_id !== Number(id)))).catch(() => {});
  }, [id]);

  if (error) {
    return <Page><EmptyState icon="search" title="Event not found" text={error} action={<Button title="Browse events" onPress={() => router.replace('/events')} />} /></Page>;
  }
  if (!event) {
    return <Page><Skeleton height={340} style={{ borderRadius: 0 }} /><Container style={{ paddingTop: 24, gap: 14 }}><Skeleton height={28} width="50%" /><Skeleton height={16} width="30%" /></Container></Page>;
  }

  const avail = availability(event);
  const past = isPast(event.event_date);
  const unavailable = event.status !== 'PUBLISHED' || past || avail.soldOut;
  const reason = event.status === 'CANCELLED' ? 'Event cancelled' : past ? 'Event has ended' : avail.soldOut ? 'Sold out' : null;
  const goSeats = () => router.push(`/events/${event.event_id}/seats`);
  const similar = more.filter((e) => e.category === event.category).concat(more.filter((e) => e.category !== event.category)).slice(0, columns);

  const BookingCard = (
    <Card style={styles.bookCard}>
      <Text style={styles.fromLabel}>Tickets from</Text>
      <Text style={styles.bigPrice}>{formatMoney(event.min_price)}</Text>
      <Badge label={reason ?? avail.label} tone={reason ? 'danger' : avail.tone} />
      <View style={{ height: 6 }} />
      {event.tiers.map((t) => (
        <View key={t.seat_type} style={styles.tierRow}>
          <View style={[styles.tierDot, { backgroundColor: tierColorFor(t.seat_type) }]} />
          <Text style={styles.tierName}>{t.seat_type}</Text>
          <Text style={styles.tierAvail}>{t.available} left</Text>
          <Text style={styles.tierPrice}>{formatMoney(t.min_price)}</Text>
        </View>
      ))}
      <View style={{ height: 6 }} />
      <Button title={reason ?? 'Select seats'} size="lg" disabled={unavailable} onPress={goSeats} iconRight={unavailable ? undefined : 'arrow-right'} />
      <Button title={shared ? 'Link copied!' : 'Share event'} size="sm" variant="ghost" icon={shared ? 'check' : 'share-2'} onPress={shareEvent} />
      {event.status === 'PUBLISHED' && <Button title="Live Q&A and polls" size="sm" variant="ghost" icon="message-circle" onPress={() => router.push(`/events/${event.event_id}/live`)} />}
      <View style={styles.noteRow}><Icon name="lock" size={13} color={colors.muted} /><Text style={styles.note}>Seats are held for 10 minutes while you pay.</Text></View>
    </Card>
  );

  return (
    <Page
      bottomBar={isPhone ? (
        <View style={styles.fixedBar}>
          <View>
            <Text style={styles.fromLabel}>From</Text>
            <Text style={styles.fixedPrice}>{formatMoney(event.min_price)}</Text>
          </View>
          <Button title={reason ?? 'Select seats'} disabled={unavailable} onPress={goSeats} style={{ flex: 1, marginLeft: 16 }} />
        </View>
      ) : undefined}
    >
      {/* Banner */}
      <Cover category={event.category} imageUrl={event.image_url} seed={event.event_id} height={isPhone ? 280 : 440} shade>
        <Container style={styles.bannerInner}>
          <View style={{ gap: 12 }}>
            <Pressable onPress={() => router.push('/events')} style={styles.back}>
              <Icon name="arrow-left" size={15} color="#fff" /><Text style={styles.backText}>All events</Text>
            </Pressable>
          </View>
          <View style={{ gap: 12 }}>
            <Badge label={event.category} tone="dark" />
            <Text style={[styles.title, isPhone && { fontSize: 28, lineHeight: 33 }]}>{event.title}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 20, flexWrap: 'wrap' }}>
              <DateBlock date={event.event_date} size={isPhone ? 36 : 48} onDark />
              <View style={{ gap: 6, paddingBottom: 4 }}>
                <View style={styles.chip}><Icon name="clock" size={14} color="#fff" /><Text style={styles.chipText}>{formatTime(event.start_time)}</Text></View>
                <View style={styles.chip}><Icon name="map-pin" size={14} color="#fff" /><Text style={styles.chipText}>{event.venue.name}, {event.venue.city}</Text></View>
              </View>
            </View>
          </View>
        </Container>
      </Cover>

      <Container style={{ paddingTop: 28, paddingBottom: 12 }}>
        <View style={[{ gap: 24 }, isDesktop && { flexDirection: 'row', alignItems: 'flex-start' }]}>
          <View style={{ flex: 1, gap: 20, minWidth: 0 }}>
            <Card style={{ gap: 10 }}>
              <Text style={styles.h2}>About this event</Text>
              <Text style={styles.body}>{event.description}</Text>
              <Text style={styles.organizer}>Organised by <Text style={{ fontWeight: '700', color: colors.text }}>{event.organizer_name}</Text></Text>
            </Card>

            <Card style={{ gap: 14 }}>
              <Text style={styles.h2}>Ticket types</Text>
              {event.tiers.map((t) => {
                const pct = t.total ? Math.round((t.available / t.total) * 100) : 0;
                return (
                  <View key={t.seat_type} style={{ gap: 7 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <View style={[styles.tierDot, { backgroundColor: tierColorFor(t.seat_type) }]} />
                        <Text style={styles.tierName}>{t.seat_type}</Text>
                      </View>
                      <Text style={styles.tierPrice}>{formatMoney(t.min_price)}</Text>
                    </View>
                    <View style={styles.bar}><View style={[styles.barFill, { width: `${pct}%`, backgroundColor: tierColorFor(t.seat_type) }]} /></View>
                    <Text style={styles.tierAvail}>{t.available} of {t.total} seats available</Text>
                  </View>
                );
              })}
            </Card>

            {(hasPin(event.venue) || event.venue.arrival_notes) ? <WhereCard venue={event.venue} mapHeight={220} /> : null}

            {event.sponsors?.length ? (
              <Card style={{ gap: 14 }}>
                <Text style={styles.h2}>Sponsors</Text>
                <SponsorStrip sponsors={event.sponsors} />
              </Card>
            ) : null}

            <Pressable onPress={() => router.push(`/venues/${event.venue.venue_id}`)}>
              {({ hovered }: any) => (
                <Card style={[{ flexDirection: 'row', alignItems: 'center', gap: 14 }, hovered && { borderColor: colors.primary }]}>
                  <View style={styles.venueIcon}><Icon name="map-pin" size={22} color={colors.primary} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.h2}>{event.venue.name}</Text>
                    <Text style={styles.body}>{event.venue.address}, {event.venue.city} · {event.venue.capacity} seats</Text>
                  </View>
                  <Icon name="chevron-right" size={20} color={colors.muted} />
                </Card>
              )}
            </Pressable>

            <Card style={{ gap: 12 }}>
              <Text style={styles.h2}>Good to know</Text>
              {([
                ['lock', 'Seats are held for 10 minutes once you continue to checkout.'],
                ['smartphone', 'Tickets are QR codes. Show yours on your phone at the entrance.'],
                ['users', 'You can book up to 8 seats per order.'],
              ] as [IconName, string][]).map(([icon, text]) => (
                <View key={text} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                  <Icon name={icon} size={18} color={colors.primary} />
                  <Text style={[styles.body, { flex: 1 }]}>{text}</Text>
                </View>
              ))}
            </Card>
          </View>

          {isDesktop && <View style={{ width: 350 }}><View style={{ ...({ position: 'sticky', top: 88 } as any) }}>{BookingCard}</View></View>}
        </View>
        {!isDesktop && !isPhone && <View style={{ marginTop: 20 }}>{BookingCard}</View>}

        {similar.length > 0 && (
          <View style={{ marginTop: 48 }}>
            <SectionTitle title="You might also like" />
            <Grid items={similar} columns={columns} render={(e) => <EventCard event={e} onPress={() => router.push(`/events/${e.event_id}`)} />} />
          </View>
        )}
      </Container>
    </Page>
  );
}

function Chip({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.chip}>
      <Icon name={icon} size={14} color="#fff" />
      <Text style={styles.chipText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bannerInner: { flex: 1, justifyContent: 'space-between', paddingTop: 20, paddingBottom: 28 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: 'rgba(11,16,32,0.55)', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  backText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  title: { color: '#fff', fontSize: 48, lineHeight: 54, fontFamily: font.display, letterSpacing: -1, maxWidth: 800 },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: 'rgba(255,255,255,0.16)', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  chipText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  h2: { fontSize: 18, fontWeight: '700', color: colors.text, letterSpacing: -0.2 },
  body: { fontSize: 15, lineHeight: 24, color: colors.textSoft },
  organizer: { fontSize: 14, color: colors.muted, marginTop: 4 },
  venueIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  bookCard: { gap: 6, padding: 22, ...shadow.lift },
  fromLabel: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  bigPrice: { fontSize: 34, fontWeight: '600', color: colors.text, marginBottom: 2, letterSpacing: -0.8 },
  tierRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border },
  tierDot: { width: 12, height: 12, borderRadius: 4 },
  tierName: { fontWeight: '700', color: colors.text, flex: 1 },
  tierAvail: { color: colors.muted, fontSize: 12 },
  tierPrice: { fontWeight: '600', color: colors.text },
  noteRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 4 },
  note: { fontSize: 12, color: colors.muted },
  bar: { height: 6, borderRadius: 6, backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 6 },
  fixedBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, padding: 14, borderTopWidth: 1, borderTopColor: colors.border, ...shadow.lift },
  fixedPrice: { fontSize: 20, fontWeight: '600', color: colors.text },
});

// switcher: mobile has its own EventDetail screen; web and desktop share the full-bleed event page
import { getMode } from '../../../lib/mode';
import MobileEventDetail from '../../../views/mobile/EventDetail';
export default function EventRoute() {
  return getMode() === 'mobile' ? <MobileEventDetail /> : <WebEventPage />;
}
