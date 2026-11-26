import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { EventSummary, Venue } from '@eventora/shared';
import { eventStart, countdownText } from '../lib/calendar';
import { next30Days, suggest, thisWeekend, under500, type Suggestion } from '../lib/discover';
import { formatMoney, formatTime } from '../lib/format';
import { colors, font, radius, shadow } from '../lib/theme';
import { Cover } from './Cover';
import { DateBlock } from './DateBlock';
import { availability } from './EventCard';
import { Icon } from './Icon';
import { Perforation } from './Perforation';
import { Button } from './ui';

/** Tall poster card for rails: 4:5 image, title in the display face over a shade, big date, price chip. */
export function PosterCard({ event, onPress, width }: { event: EventSummary; onPress: () => void; width?: number }) {
  const avail = availability(event);
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={`${event.title}, ${avail.label}`} style={{ width: width ?? '100%' }}>
      {({ hovered }: any) => (
        <View style={[styles.poster, hovered && { transform: [{ translateY: -3 }] } as any]}>
          <Cover category={event.category} imageUrl={event.image_url} seed={event.event_id} height={width ? width * 1.25 : 300} hovered={hovered} style={{ aspectRatio: width ? undefined : 4 / 5, height: width ? width * 1.25 : undefined } as any}>
            <View style={styles.posterShade} />
            <View style={styles.posterTop}><DateBlock date={event.event_date} size={30} onDark showWeekday={false} /></View>
            <View style={styles.posterBottom}>
              <Text style={styles.posterTitle} numberOfLines={2}>{event.title}</Text>
              <View style={styles.posterRow}>
                <View style={styles.pricePill}><Text style={styles.priceText}>From {formatMoney(event.min_price)}</Text></View>
                <View style={styles.availRow}>
                  <Icon name={avail.soldOut ? 'x-circle' : avail.tone === 'warning' ? 'alert-circle' : 'check-circle'} size={13} color="#fff" />
                  <Text style={styles.availText}>{avail.label}</Text>
                </View>
              </View>
            </View>
          </Cover>
        </View>
      )}
    </Pressable>
  );
}

/** A named row of events. Hidden when empty. Phones scroll sideways with snapping; wide screens show a grid. */
export function Rail({ title, subtitle, events, columns, compact, onOpen, dark }: { title: string; subtitle?: string; events: EventSummary[]; columns: number; compact?: boolean; onOpen: (e: EventSummary) => void; dark?: boolean }) {
  if (!events.length) return null;
  const phone = columns <= 1 || compact;
  return (
    <View style={{ gap: 12 }}>
      <View>
        <Text style={[styles.railTitle, dark && { color: '#fff' }]}>{title}</Text>
        {subtitle ? <Text style={[styles.railSub, dark && { color: 'rgba(255,255,255,0.6)' }]}>{subtitle}</Text> : null}
      </View>
      {phone ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={252} decelerationRate="fast" contentContainerStyle={{ gap: 12, paddingRight: 16 }}>
          {events.slice(0, 10).map((e) => <PosterCard key={e.event_id} event={e} width={240} onPress={() => onOpen(e)} />)}
        </ScrollView>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
          {events.slice(0, columns * 2).map((e) => (
            <View key={e.event_id} style={{ flexBasis: `${Math.floor(100 / columns) - 3}%`, flexGrow: 1, minWidth: 200, maxWidth: columns > 2 ? undefined : 360 }}>
              <PosterCard event={e} onPress={() => onOpen(e)} />
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

/** The home rails: this weekend, the next 30 days, under 500. Each one only shows when it has events. */
export function HomeRails({ events, columns, compact, dark }: { events: EventSummary[]; columns: number; compact?: boolean; dark?: boolean }) {
  const router = useRouter();
  const open = (e: EventSummary) => router.push(`/events/${e.event_id}`);
  const weekend = useMemo(() => thisWeekend(events), [events]);
  const month = useMemo(() => next30Days(events), [events]);
  const cheap = useMemo(() => under500(events), [events]);
  const monthOnly = month.filter((e) => !weekend.some((w) => w.event_id === e.event_id));
  return (
    <View style={{ gap: 28 }}>
      <Rail title="This weekend" subtitle="Friday to Sunday" events={weekend} columns={columns} compact={compact} onOpen={open} dark={dark} />
      <Rail title="Next 30 days" subtitle={`${month.length} ${month.length === 1 ? 'event' : 'events'} coming up`} events={monthOnly.length ? monthOnly : month} columns={columns} compact={compact} onOpen={open} dark={dark} />
      <Rail title="Under 500" subtitle="Tickets from 500 or less" events={cheap} columns={columns} compact={compact} onOpen={open} dark={dark} />
    </View>
  );
}

/** The featured event as a ticket: poster, date block, live countdown, price, one button. */
export function FeaturedTicket({ event, onPress }: { event: EventSummary; onPress: () => void }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const c = countdownText(eventStart(String(event.event_date).slice(0, 10), event.start_time).getTime() - now);
  return (
    <View style={styles.feature}>
      <View style={styles.featureTop}>
        <Cover category={event.category} imageUrl={event.image_url} seed={event.event_id} height={150} style={{ borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg }}>
          <View style={styles.goldChip}><Icon name="star" size={12} color={colors.ink} /><Text style={styles.goldText}>Featured</Text></View>
        </Cover>
      </View>
      <View style={styles.featureBody}>
        <Text style={styles.featureTitle} numberOfLines={2}>{event.title}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <DateBlock date={event.event_date} size={34} onDark />
          <View style={{ gap: 4, flex: 1 }}>
            <Text style={styles.featureMeta}>{formatTime(event.start_time)} · {event.venue.name}</Text>
            <Text style={[styles.countdown, c.urgent && { color: colors.gold }]}>{c.text}</Text>
          </View>
        </View>
      </View>
      <View style={{ backgroundColor: colors.inkSoft }}><Perforation notchColor="#0f0d14" lineColor="#3d3946" /></View>
      <View style={styles.featureFoot}>
        <View>
          <Text style={styles.fromLabel}>From</Text>
          <Text style={styles.fromPrice}>{formatMoney(event.min_price)}</Text>
        </View>
        <Button title="Get seats" onPress={onPress} />
      </View>
    </View>
  );
}

/** Search box with suggestions while typing: events, venues, categories. Up/Down/Enter/Escape on a keyboard. */
export function SearchBox({ events, venues, onSubmit, onPick, onDark, placeholder = 'Search events, venues or categories' }: {
  events: EventSummary[]; venues: Venue[]; onSubmit: (q: string) => void; onPick: (s: Suggestion) => void; onDark?: boolean; placeholder?: string;
}) {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);
  useEffect(() => { const t = setTimeout(() => setDebounced(q), 150); return () => clearTimeout(t); }, [q]);
  const list = useMemo(() => suggest(debounced, events, venues), [debounced, events, venues]);
  useEffect(() => setActive(-1), [list]);

  const key = (e: any) => {
    const k = e.nativeEvent?.key ?? e.key;
    if (k === 'ArrowDown') { setActive((a) => Math.min(list.length - 1, a + 1)); e.preventDefault?.(); }
    else if (k === 'ArrowUp') { setActive((a) => Math.max(-1, a - 1)); e.preventDefault?.(); }
    else if (k === 'Escape') setOpen(false);
  };
  const submit = () => {
    if (active >= 0 && list[active]) { setOpen(false); onPick(list[active]); } else onSubmit(q.trim());
  };
  const highlight = (text: string) => {
    const i = text.toLowerCase().indexOf(q.trim().toLowerCase());
    if (i < 0 || !q.trim()) return <Text>{text}</Text>;
    return <Text>{text.slice(0, i)}<Text style={{ fontWeight: '700', color: colors.primary }}>{text.slice(i, i + q.trim().length)}</Text>{text.slice(i + q.trim().length)}</Text>;
  };
  const group = (kind: Suggestion['kind']) => (kind === 'event' ? 'Events' : kind === 'venue' ? 'Venues' : 'Categories');

  return (
    <View style={{ zIndex: 30 }}>
      <View style={[styles.searchRow, onDark && { backgroundColor: '#fff' }]}>
        <Icon name="search" size={18} color={colors.muted} />
        <TextInput
          value={q}
          onChangeText={(v) => { setQ(v); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyPress={key}
          onSubmitEditing={submit}
          placeholder={placeholder}
          placeholderTextColor="#98a2b3"
          returnKeyType="search"
          accessibilityLabel="Search"
          style={[styles.searchInput, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]}
        />
      </View>
      {open && list.length > 0 ? (
        <View style={styles.menu} accessibilityRole="menu">
          {list.map((s, i) => {
            const header = i === 0 || list[i - 1].kind !== s.kind;
            return (
              <View key={`${s.kind}-${s.id}`}>
                {header ? <Text style={styles.menuGroup}>{group(s.kind)}</Text> : null}
                <Pressable onPress={() => { setOpen(false); onPick(s); }} style={[styles.menuItem, i === active && { backgroundColor: colors.surfaceAlt }]} accessibilityRole="menuitem">
                  <Text style={styles.menuLabel} numberOfLines={1}>{highlight(s.label)}</Text>
                  {s.sub ? <Text style={styles.menuSub} numberOfLines={1}>{s.sub}</Text> : null}
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  poster: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
  posterShade: { ...(StyleSheet.absoluteFill as object), backgroundColor: 'rgba(15,13,20,0.35)' },
  posterTop: { position: 'absolute', left: 14, top: 12 },
  posterBottom: { position: 'absolute', left: 14, right: 14, bottom: 14, gap: 8 },
  posterTitle: { fontFamily: font.display, fontSize: 20, color: '#fff', lineHeight: 24 },
  posterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  pricePill: { backgroundColor: '#fff', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  priceText: { fontSize: 12, fontWeight: '600', color: colors.text },
  availRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  availText: { color: '#fff', fontSize: 12, fontWeight: '500' },
  railTitle: { fontFamily: font.display, fontSize: 24, color: colors.text, letterSpacing: -0.3 },
  railSub: { fontSize: 13, color: colors.muted, marginTop: 2 },
  feature: { width: 340, backgroundColor: colors.inkSoft, borderRadius: radius.lg, ...shadow.lift },
  featureTop: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, overflow: 'hidden' },
  goldChip: { position: 'absolute', left: 12, top: 12, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.gold, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  goldText: { fontSize: 12, fontWeight: '600', color: colors.ink },
  featureBody: { padding: 18, gap: 12 },
  featureTitle: { fontFamily: font.display, fontSize: 22, color: '#fff', lineHeight: 26 },
  featureMeta: { fontSize: 13, color: 'rgba(255,255,255,0.78)' },
  countdown: { fontSize: 13, fontWeight: '600', color: '#fff' },
  featureFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 18, paddingTop: 10, borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
  fromLabel: { fontSize: 11, color: 'rgba(255,255,255,0.6)' },
  fromPrice: { fontFamily: font.display, fontSize: 22, color: '#fff' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.border },
  searchInput: { flex: 1, paddingVertical: 14, fontSize: 15, color: colors.text },
  menu: { position: 'absolute', top: 54, left: 0, right: 0, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingVertical: 6, ...shadow.lift, zIndex: 40 },
  menuGroup: { fontSize: 11, fontWeight: '600', letterSpacing: 0.8, color: colors.muted, textTransform: 'uppercase', paddingHorizontal: 14, paddingTop: 8, paddingBottom: 2 },
  menuItem: { paddingHorizontal: 14, paddingVertical: 9, gap: 1 },
  menuLabel: { fontSize: 14, color: colors.text },
  menuSub: { fontSize: 12, color: colors.muted },
});
