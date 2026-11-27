import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { EventDetail, EventSummary } from '@eventora/shared';
import { api } from '../../../lib/api';
import { formatDate, formatMoney, formatTime, isPast } from '../../../lib/format';
import { colors, font, radius, shadow, tierColorFor } from '../../../lib/theme';
import { DateBlock } from '../../../components/DateBlock';
import { useBreakpoint } from '../../../hooks/useBreakpoint';
import { Container, Grid, Page } from '../../../components/Layout';
import { Band, Heading } from '../../../components/landing/parts';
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
      <Cover category={event.category} imageUrl={event.image_url} seed={event.event_id} height={isPhone ? 340 : 520} shade>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(15,13,20,0.35)' }]} />
        <Container style={styles.bannerInner}>
          <Pressable onPress={() => router.push('/events')} style={styles.back}>
            <Icon name="arrow-left" size={15} color="#fff" /><Text style={styles.backText}>All events</Text>
          </Pressable>
          <View style={{ gap: 14 }}>
            <Badge label={event.category} tone="dark" />
            <Text accessibilityRole="header" style={[styles.title, isPhone && styles.titlePhone]}>{event.title}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 20, flexWrap: 'wrap' }}>
              <DateBlock date={event.event_date} size={isPhone ? 36 : 52} onDark />
              <View style={{ gap: 8, paddingBottom: 4 }}>
                <View style={styles.chip}><Icon name="clock" size={14} color="#fff" /><Text style={styles.chipText}>{formatTime(event.start_time)}</Text></View>
                <View style={styles.chip}><Icon name="map-pin" size={14} color="#fff" /><Text style={styles.chipText}>{event.venue.name}, {event.venue.city}</Text></View>
              </View>
            </View>
          </View>
        </Container>
      </Cover>

      <Container style={{ paddingTop: isPhone ? 40 : 72, paddingBottom: isPhone ? 48 : 88 }}>
        <View style={[{ gap: 48 }, isDesktop && { flexDirection: 'row', alignItems: 'flex-start' }]}>
          <View style={[{ gap: 56, minWidth: 0 }, isDesktop && { flex: 1 }]}>
            <View style={{ gap: 16 }}>
              <Text accessibilityRole="header" style={styles.h2}>About this event</Text>
              <Text style={styles.lead}>{event.description}</Text>
              <Text style={styles.organizer}>Organised by <Text style={{ fontWeight: '700', color: colors.text }}>{event.organizer_name}</Text></Text>
            </View>

            <View style={{ gap: 16 }}>
              <Text accessibilityRole="header" style={styles.h2}>Ticket types</Text>
              <View style={styles.lines}>
                {event.tiers.map((t) => (
                  <View key={t.seat_type} style={styles.tierLine}>
                    <View style={[styles.tierDot, { backgroundColor: tierColorFor(t.seat_type) }]} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.tierTitle}>{t.seat_type}</Text>
                      <Text style={styles.tierAvail}>{t.available} of {t.total} seats available</Text>
                    </View>
                    <Text style={styles.tierBig}>{formatMoney(t.min_price)}</Text>
                  </View>
                ))}
              </View>
            </View>

            {(hasPin(event.venue) || event.venue.arrival_notes) ? <WhereCard venue={event.venue} mapHeight={260} /> : null}

            {event.sponsors?.length ? (
              <View style={{ gap: 16 }}>
                <Text accessibilityRole="header" style={styles.h2}>Sponsors</Text>
                <SponsorStrip sponsors={event.sponsors} />
              </View>
            ) : null}

            <Pressable onPress={() => router.push(`/venues/${event.venue.venue_id}`)} accessibilityRole="link" style={({ hovered }: any) => [styles.venueLine, hovered && { backgroundColor: colors.surface }]}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.venueName}>{event.venue.name}</Text>
                <Text style={styles.body}>{event.venue.address}, {event.venue.city} · {event.venue.capacity} seats</Text>
              </View>
              <Icon name="arrow-right" size={22} color={colors.primary} />
            </Pressable>
          </View>

          {isDesktop && <View style={{ width: 360, alignSelf: 'stretch' }}><View style={{ ...({ position: 'sticky', top: 88 } as any) }}>{BookingCard}</View></View>}
          {!isDesktop && !isPhone && BookingCard}
        </View>
      </Container>

      <Band color={colors.primaryDark}>
        <Heading light title="Good to know" />
        <View style={{ flexDirection: isPhone ? 'column' : 'row', gap: isPhone ? 28 : 40 }}>
          {([
            ['lock', 'Held while you pay', 'Seats are held for 10 minutes once you continue to checkout.'],
            ['smartphone', 'Your phone is the ticket', 'Tickets are QR codes. Show yours on your phone at the entrance.'],
            ['users', 'Bring the group', 'You can book up to 8 seats per order.'],
          ] as [IconName, string, string][]).map(([icon, title, text]) => (
            <View key={title} style={[styles.fact, !isPhone && { flex: 1 }]}>
              <Icon name={icon} size={28} color="#fff" />
              <Text style={styles.factTitle}>{title}</Text>
              <Text style={styles.factText}>{text}</Text>
            </View>
          ))}
        </View>
      </Band>

      {similar.length > 0 && (
        <Band>
          <Heading title="You might also like" right={<Button title="All events" variant="secondary" iconRight="arrow-right" onPress={() => router.push('/events')} />} />
          <Grid items={similar} columns={columns} render={(e) => <EventCard event={e} onPress={() => router.push(`/events/${e.event_id}`)} />} />
        </Band>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  bannerInner: { flex: 1, justifyContent: 'space-between', paddingTop: 20, paddingBottom: 36 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: 'rgba(11,16,32,0.55)', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  backText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  title: { color: '#fff', fontSize: 68, lineHeight: 72, fontFamily: font.display, letterSpacing: -2, maxWidth: 900 },
  titlePhone: { fontSize: 32, lineHeight: 36, letterSpacing: -0.8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.16)', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  chipText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  h2: { fontFamily: font.display, fontSize: 34, lineHeight: 38, letterSpacing: -0.8, color: colors.text },
  lead: { fontSize: 19, lineHeight: 31, color: colors.textSoft, maxWidth: 680 },
  body: { fontSize: 15, lineHeight: 24, color: colors.textSoft },
  organizer: { fontSize: 14, color: colors.muted, marginTop: 4 },
  lines: { borderTopWidth: 1, borderTopColor: colors.border },
  tierLine: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 20, borderBottomWidth: 1, borderBottomColor: colors.border },
  tierTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  tierBig: { fontFamily: font.display, fontSize: 32, color: colors.text },
  venueLine: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 24, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border },
  venueName: { fontFamily: font.display, fontSize: 28, color: colors.text },
  fact: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.35)', paddingTop: 22, gap: 10 },
  factTitle: { fontFamily: font.display, fontSize: 24, color: '#fff' },
  factText: { fontSize: 16, lineHeight: 25, color: 'rgba(255,255,255,0.88)' },
  bookCard: { gap: 6, padding: 22, ...shadow.lift },
  fromLabel: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  bigPrice: { fontFamily: font.display, fontSize: 44, color: colors.text, marginBottom: 2, letterSpacing: -0.8 },
  tierRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border },
  tierDot: { width: 12, height: 12, borderRadius: 4 },
  tierName: { fontWeight: '700', color: colors.text, flex: 1 },
  tierAvail: { color: colors.muted, fontSize: 13 },
  tierPrice: { fontWeight: '600', color: colors.text },
  noteRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 4 },
  note: { fontSize: 12, color: colors.muted },
  fixedBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, padding: 14, borderTopWidth: 1, borderTopColor: colors.border, ...shadow.lift },
  fixedPrice: { fontSize: 20, fontWeight: '600', color: colors.text },
});

// switcher: mobile has its own EventDetail screen; web and desktop share the full-bleed event page
import { getMode } from '../../../lib/mode';
import MobileEventDetail from '../../../views/mobile/EventDetail';
export default function EventRoute() {
  return getMode() === 'mobile' ? <MobileEventDetail /> : <WebEventPage />;
}
