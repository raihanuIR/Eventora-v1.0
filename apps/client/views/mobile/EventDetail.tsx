import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { EventDetail } from '@eventora/shared';
import { api } from '../../lib/api';
import { formatDate, formatMoney, formatTime, isPast } from '../../lib/format';
import { colors, font, radius, shadow, tierColorFor } from '../../lib/theme';
import { DateBlock } from '../../components/DateBlock';
import { availability } from '../../components/EventCard';
import { Cover } from '../../components/Cover';
import { SponsorStrip } from '../../components/SponsorStrip';
import { WhereCard } from '../../components/WhereCard';
import { hasPin } from '../../lib/geo';
import { Icon, IconName } from '../../components/Icon';
import { AppBar } from '../../components/mobile/AppBar';
import { Badge, Button, EmptyState, Skeleton } from '../../components/ui';

function InfoRow({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  return (
    <View style={styles.info}>
      <View style={styles.infoIcon}><Icon name={icon} size={18} color={colors.primary} /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.infoTitle}>{title}</Text>
        <Text style={styles.infoText}>{text}</Text>
      </View>
    </View>
  );
}

export default function MobileEventDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [event, setEvent] = useState<EventDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { api.event(Number(id)).then(setEvent).catch((e) => setError(e.message)); }, [id]);

  if (error) return <View style={{ flex: 1 }}><AppBar /><EmptyState icon="search" title="Event not found" text={error} action={<Button title="Back to events" onPress={() => router.replace('/events')} />} /></View>;
  if (!event) return <View style={{ flex: 1 }}><AppBar /><View style={{ padding: 20, gap: 12 }}><Skeleton height={220} style={{ borderRadius: radius.xl }} /><Skeleton height={26} width="70%" /><Skeleton height={16} width="40%" /></View></View>;

  const avail = availability(event);
  const past = isPast(event.event_date);
  const blocked = event.status !== 'PUBLISHED' || past || avail.soldOut;
  const reason = event.status === 'CANCELLED' ? 'Cancelled' : past ? 'Event ended' : avail.soldOut ? 'Sold out' : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 110 }}>
        <Cover category={event.category} imageUrl={event.image_url} seed={event.event_id} height={310} shade style={{ marginTop: -insets.top, paddingTop: insets.top }}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/events'))} style={[styles.round, { top: insets.top + 10 }]} hitSlop={8}>
            <Icon name="arrow-left" size={22} color="#fff" />
          </Pressable>
          <Pressable
            onPress={() => Share.share({ title: event.title, message: `${event.title} · ${formatDate(event.event_date)} at ${event.venue.name}` }).catch(() => {})}
            style={[styles.roundRight, { top: insets.top + 10 }]}
            hitSlop={8}
          >
            <Icon name="share-2" size={20} color="#fff" />
          </Pressable>
        </Cover>

        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Badge label={event.category} tone="primary" />
            <Badge label={reason ?? avail.label} tone={reason ? 'danger' : avail.tone} />
          </View>
          <Text style={styles.title}>{event.title}</Text>
          <Text style={styles.by}>by {event.organizer_name}</Text>

          <View style={{ gap: 14, marginTop: 18 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
              <DateBlock date={event.event_date} size={40} />
              <View><Text style={styles.by}>{formatDate(event.event_date)}</Text><Text style={styles.by}>{formatTime(event.start_time)}</Text></View>
            </View>
            <Pressable onPress={() => router.push(`/venues/${event.venue.venue_id}`)}>
              <InfoRow icon="map-pin" title={event.venue.name} text={`${event.venue.address}, ${event.venue.city}`} />
            </Pressable>
          </View>

          <Text style={styles.h}>About</Text>
          <Text style={styles.body}>{event.description}</Text>

          {(hasPin(event.venue) || event.venue.arrival_notes) ? <View style={{ marginTop: 18 }}><WhereCard venue={event.venue} mapHeight={200} /></View> : null}

          {event.sponsors?.length ? (
            <>
              <Text style={styles.h}>Sponsors</Text>
              <SponsorStrip sponsors={event.sponsors} />
            </>
          ) : null}

          {event.status === 'PUBLISHED' && (
            <Button title="Live Q&A and polls" variant="ghost" size="sm" icon="message-circle" onPress={() => router.push(`/events/${event.event_id}/live`)} style={{ marginTop: 16, alignSelf: 'flex-start' }} />
          )}

          <Text style={styles.h}>Tickets</Text>
          <View style={styles.tiers}>
            {event.tiers.map((t, i) => {
              const pct = t.total ? Math.round((t.available / t.total) * 100) : 0;
              return (
                <View key={t.seat_type} style={[styles.tierWrap, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
                  <View style={styles.tier}>
                    <View style={[styles.dot, { backgroundColor: tierColorFor(t.seat_type) }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.tierName}>{t.seat_type}</Text>
                      <Text style={styles.tierSub}>{t.available} of {t.total} left</Text>
                    </View>
                    <Text style={styles.tierPrice}>{formatMoney(t.min_price)}</Text>
                  </View>
                  <View style={styles.bar}>
                    <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: tierColorFor(t.seat_type) }]} />
                  </View>
                </View>
              );
            })}
          </View>

          <View style={styles.note}>
            <Icon name="lock" size={16} color={colors.primary} />
            <Text style={styles.noteText}>Your seats are held for 10 minutes while you pay.</Text>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.cta, { paddingBottom: 14 }]}>
        <View>
          <Text style={styles.ctaFrom}>From</Text>
          <Text style={styles.ctaPrice}>{formatMoney(event.min_price)}</Text>
        </View>
        <Button title={reason ?? 'Select seats'} size="lg" disabled={blocked} onPress={() => router.push(`/events/${event.event_id}/seats`)} style={{ flex: 1, marginLeft: 18 }} iconRight={blocked ? undefined : 'arrow-right'} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  round: { position: 'absolute', left: 16, width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(11,16,32,0.55)', alignItems: 'center', justifyContent: 'center' },
  roundRight: { position: 'absolute', right: 16, width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(11,16,32,0.55)', alignItems: 'center', justifyContent: 'center' },
  sheet: { marginTop: -28, backgroundColor: colors.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10 },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 16 },
  title: { fontSize: 28, fontFamily: font.display, color: colors.text, letterSpacing: -0.6, marginTop: 12, lineHeight: 33 },
  by: { color: colors.muted, marginTop: 4 },
  info: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  infoIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  infoTitle: { fontWeight: '600', color: colors.text, fontSize: 15 },
  infoText: { color: colors.muted, fontSize: 13, marginTop: 1 },
  h: { fontSize: 18, fontWeight: '700', color: colors.text, marginTop: 26, marginBottom: 10 },
  body: { fontSize: 15, lineHeight: 24, color: colors.textSoft },
  tiers: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  tierWrap: { padding: 14, gap: 8 },
  tier: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bar: { height: 5, borderRadius: 5, backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
  barFill: { height: 5, borderRadius: 5 },
  dot: { width: 14, height: 14, borderRadius: 5 },
  tierName: { fontWeight: '600', color: colors.text },
  tierSub: { color: colors.muted, fontSize: 12 },
  tierPrice: { fontWeight: '600', color: colors.text, fontSize: 16 },
  note: { flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: colors.primarySoft, padding: 14, borderRadius: radius.md, marginTop: 18 },
  noteText: { flex: 1, color: colors.primaryDark, fontSize: 13, fontWeight: '600' },
  cta: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, paddingHorizontal: 20, paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.border, ...shadow.lift },
  ctaFrom: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  ctaPrice: { fontSize: 22, fontWeight: '600', color: colors.text },
});
