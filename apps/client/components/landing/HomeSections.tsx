/** Everything on the website home page below the hero. Events and venues are live data; screenshots are of the real app. */
import React, { useState } from 'react';
import { Image, ImageSourcePropType, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { EventSummary, Venue } from '@eventora/shared';
import { upcoming } from '../../lib/discover';
import { dayMonth, formatDate, formatMoney, formatTime } from '../../lib/format';
import { FAQ, TEAM } from '../../lib/site';
import { colors, font, radius } from '../../lib/theme';
import { useBreakpoint } from '../../hooks/useBreakpoint';
import { Container } from '../Layout';
import { Cover } from '../Cover';
import { Icon, IconName } from '../Icon';
import { Button, EmptyState, ErrorState, Skeleton } from '../ui';

const SHOT = {
  seats: { src: require('../../assets/landing/app-seats.jpg'), ratio: 1160 / 642 },
  ticket: { src: require('../../assets/landing/app-ticket.jpg'), ratio: 858 / 312 },
  organizer: { src: require('../../assets/landing/app-organizer.jpg'), ratio: 884 / 780 },
  phone: { src: require('../../assets/landing/app-phone.jpg'), ratio: 390 / 820 },
};
const PHOTO = {
  stage: require('../../assets/landing/stage-performance.jpg'),
  auditorium: require('../../assets/landing/auditorium.jpg'),
};

// Licence terms of the two photographs require this attribution.
const CREDITS = [
  { label: 'Martín Vasco, CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Mixtion_%E2%80%93_singer_with_juggling_club_and_dancer_on_the_floor.jpg' },
  { label: 'Gronkhammer / TM Photography, CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Corbett_Auditorium_w_Audience_2_(credit_TM_Photography).jpg' },
];

function Photo({ source, style, label }: { source: ImageSourcePropType; style?: any; label: string }) {
  return (
    <View style={[{ overflow: 'hidden', backgroundColor: colors.inkSoft }, style]}>
      <Image source={source} resizeMode="cover" accessibilityLabel={label} style={{ width: '100%', height: '100%' }} />
    </View>
  );
}

function Shot({ shot, label, style }: { shot: { src: ImageSourcePropType; ratio: number }; label: string; style?: any }) {
  return (
    <View style={[styles.shot, { aspectRatio: shot.ratio }, style]}>
      <Image source={shot.src} resizeMode="cover" accessibilityLabel={label} style={{ width: '100%', height: '100%' }} />
    </View>
  );
}

function Heading({ title, text, light, right }: { title: string; text?: string; light?: boolean; right?: React.ReactNode }) {
  const { isPhone } = useBreakpoint();
  return (
    <View style={styles.headingRow}>
      <View style={{ gap: 12, flexShrink: 1 }}>
        <Text accessibilityRole="header" style={[styles.h2, isPhone && styles.h2Phone, light && { color: '#fff' }]}>{title}</Text>
        {text ? <Text style={[styles.lead, light && { color: 'rgba(255,255,255,0.86)' }]}>{text}</Text> : null}
      </View>
      {right}
    </View>
  );
}

/* ---------- On sale ---------- */

function seatsLeft(e: EventSummary) {
  const free = e.available_seats ?? 0;
  return free === 0 ? 'Sold out' : `${free} of ${e.total_seats} seats free`;
}

function LeadEvent({ event, onPress }: { event: EventSummary; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={event.title} style={({ hovered }: any) => [styles.lead1, hovered && styles.lift]}>
      {({ hovered }: any) => (
        <>
          <Cover category={event.category} imageUrl={event.image_url} seed={event.event_id} height={300} hovered={hovered} />
          <View style={styles.lead1Body}>
            <Text style={styles.leadDate}>{formatDate(String(event.event_date))} · {formatTime(event.start_time)}</Text>
            <Text style={styles.leadTitle}>{event.title}</Text>
            <Text style={styles.leadText} numberOfLines={3}>{event.description}</Text>
            <View style={styles.leadFoot}>
              <View>
                <Text style={styles.leadPrice}>{formatMoney(event.min_price)}{event.max_price !== event.min_price ? ` – ${formatMoney(event.max_price)}` : ''}</Text>
                <Text style={styles.meta}>{event.venue.name} · {seatsLeft(event)}</Text>
              </View>
              <View style={styles.pill}><Text style={styles.pillText}>Choose seats</Text><Icon name="arrow-right" size={15} color="#fff" /></View>
            </View>
          </View>
        </>
      )}
    </Pressable>
  );
}

function EventLine({ event, onPress }: { event: EventSummary; onPress: () => void }) {
  const { isPhone } = useBreakpoint();
  const { day, month } = dayMonth(String(event.event_date));
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={event.title} style={({ hovered }: any) => [styles.line, hovered && { backgroundColor: colors.surface }]}>
      <View style={styles.lineDate}>
        <Text style={styles.lineDay}>{day}</Text>
        <Text style={styles.lineMonth}>{month}</Text>
      </View>
      {!isPhone && <Cover category={event.category} imageUrl={event.image_url} seed={event.event_id} height={72} shade={false} style={{ width: 96, borderRadius: radius.sm }} />}
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text style={styles.lineTitle} numberOfLines={2}>{event.title}</Text>
        <Text style={styles.meta} numberOfLines={1}>{event.category} · {formatTime(event.start_time)} · {event.venue.name}</Text>
        <Text style={styles.meta}>{seatsLeft(event)}</Text>
      </View>
      <Text style={styles.linePrice}>{formatMoney(event.min_price)}</Text>
    </Pressable>
  );
}

function OnSale({ events, error, onRetry }: { events: EventSummary[] | null; error: string | null; onRetry: () => void }) {
  const router = useRouter();
  const { isDesktop } = useBreakpoint();
  const list = upcoming(events ?? []);
  const open = (e: EventSummary) => router.push(`/events/${e.event_id}`);
  return (
    <Band>
      <Heading
        title="On sale now"
        text={events && list.length ? `${list.length} upcoming ${list.length === 1 ? 'event' : 'events'}, with prices and free seats as they stand now.` : undefined}
        right={<Button title="All events" variant="secondary" iconRight="arrow-right" onPress={() => router.push('/events')} />}
      />
      {error ? (
        <ErrorState reason={error} onRetry={onRetry} />
      ) : events == null ? (
        <Skeleton height={380} style={{ borderRadius: radius.xl }} />
      ) : list.length === 0 ? (
        <EmptyState icon="calendar" title="No events yet" text="New events show up here as soon as they are published." />
      ) : (
        <View style={{ flexDirection: isDesktop ? 'row' : 'column', gap: 32, alignItems: 'stretch' }}>
          <View style={isDesktop ? { flex: 1.1 } : undefined}><LeadEvent event={list[0]} onPress={() => open(list[0])} /></View>
          {list.length > 1 ? (
            <View style={[isDesktop && { flex: 1 }, styles.lines]}>
              {list.slice(1, 6).map((e) => <EventLine key={e.event_id} event={e} onPress={() => open(e)} />)}
            </View>
          ) : null}
        </View>
      )}
    </Band>
  );
}

/* ---------- Booking ---------- */

const STEPS = [
  { title: 'Pick the exact seat', text: 'A live map shows every seat, its price and whether it is free, held or taken. Choose up to 8, or let the app pick the best ones together.' },
  { title: 'It is yours for 10 minutes', text: 'Once you continue to checkout the seats are locked for you and everyone else sees them as held. Unpaid seats are released automatically.' },
  { title: 'Show the code at the door', text: 'Every ticket has its own QR code, kept under My tickets. Staff scan it once at the entrance.' },
];

function Booking() {
  const router = useRouter();
  const { isDesktop, isPhone } = useBreakpoint();
  return (
    <Band color={colors.primaryDark}>
      <Heading light title="A seat can't be sold twice" text="The server locks your seats while you pay, and the map updates for everyone watching it."
        right={<Button title="How it works" variant="light" iconRight="arrow-right" onPress={() => router.push('/how-it-works')} />} />
      <View style={{ flexDirection: isDesktop ? 'row' : 'column', gap: 24, alignItems: 'flex-end' }}>
        {!isPhone && <Shot shot={SHOT.seats} label="Eventora seat map showing VIP and regular seats with their prices" style={isDesktop ? { flex: 3.4 } : { width: '100%' }} />}
        {(isDesktop || isPhone) && <Shot shot={SHOT.phone} label="The seat map in the phone layout" style={isDesktop ? { flex: 1 } : { width: '100%', maxWidth: 320, alignSelf: 'center' }} />}
      </View>
      <View style={{ flexDirection: isDesktop ? 'row' : 'column', gap: isDesktop ? 40 : 24, marginTop: 40 }}>
        {STEPS.map((s, i) => (
          <View key={s.title} style={[styles.step, isDesktop && { flex: 1 }]}>
            <Text style={styles.stepNum}>{i + 1}</Text>
            <Text style={styles.stepTitle}>{s.title}</Text>
            <Text style={styles.stepText}>{s.text}</Text>
          </View>
        ))}
      </View>
      <Shot shot={SHOT.ticket} label="A ticket with its date, seat and QR code" style={{ width: '100%', maxWidth: 860, alignSelf: 'center', marginTop: 48 }} />
    </Band>
  );
}

/* ---------- Venues ---------- */

function Venues({ venues }: { venues: Venue[] }) {
  const router = useRouter();
  const { isDesktop } = useBreakpoint();
  if (!venues.length) return null;
  return (
    <Band>
      <Heading title="Where it happens" text="Each venue has its own seat layout, so the map you book from matches the room you walk into." />
      <View style={{ flexDirection: isDesktop ? 'row' : 'column', gap: 32, alignItems: 'stretch' }}>
        <Photo source={PHOTO.auditorium} label="An audience seated in a theatre facing a lit stage" style={[{ borderRadius: radius.xl, minHeight: 300 }, isDesktop ? { flex: 1 } : { height: 260 }]} />
        <View style={[styles.lines, isDesktop && { flex: 1 }]}>
          {venues.slice(0, 5).map((v) => (
            <Pressable key={v.venue_id} onPress={() => router.push(`/venues/${v.venue_id}`)} accessibilityRole="link" style={({ hovered }: any) => [styles.venue, hovered && { backgroundColor: colors.surface }]}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.venueName}>{v.name}</Text>
                <Text style={styles.meta}>{v.address}, {v.city}</Text>
                <Text style={styles.venueEvents}>{v.upcoming_events ?? 0} upcoming {v.upcoming_events === 1 ? 'event' : 'events'}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.venueSeats}>{v.capacity}</Text>
                <Text style={styles.meta}>seats</Text>
              </View>
            </Pressable>
          ))}
          <View style={{ alignItems: 'flex-start', paddingTop: 16 }}><Button title="All venues" variant="secondary" iconRight="arrow-right" onPress={() => router.push('/venues')} /></View>
        </View>
      </View>
    </Band>
  );
}

/* ---------- Organizers ---------- */

const TOOLS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'grid', title: 'Venue builder', text: 'Draw sections, rows and aisles, and place the venue on a map.' },
  { icon: 'tag', title: 'Your prices', text: 'Set a price for each seat type, then publish when ready.' },
  { icon: 'bar-chart-2', title: 'Live sales', text: 'Revenue, tickets sold and seats left, with payouts recorded.' },
  { icon: 'monitor', title: 'Box office', text: 'Sell to walk-up visitors from the same seat map.' },
  { icon: 'check-square', title: 'Gate check-in', text: 'Invite staff to scan tickets; each code works once.' },
  { icon: 'message-circle', title: 'During the event', text: 'Live polls and audience questions, plus sponsor logos on the page.' },
];

function Organizers() {
  const router = useRouter();
  const { isDesktop, isPhone } = useBreakpoint();
  return (
    <Band color={colors.ink}>
      <View style={styles.stageWrap}>
        <Photo source={PHOTO.stage} label="A singer and a dancer performing on a lit stage with a band behind them" style={{ borderRadius: radius.xl, height: isPhone ? 220 : 460 }} />
      </View>
      <Heading light title="Run the whole event from one place" text="Apply as an organizer from your account. Once an admin approves you, these are yours." />
      <View style={{ flexDirection: isDesktop ? 'row' : 'column', gap: 48, alignItems: 'flex-start' }}>
        <View style={[{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 32, columnGap: 28 }, isDesktop ? { flex: 1 } : { width: '100%' }]}>
          {TOOLS.map((t) => (
            <View key={t.title} style={{ width: isPhone ? '100%' : '46%', gap: 8 }}>
              <Icon name={t.icon} size={24} color={colors.gold} />
              <Text style={styles.toolTitle}>{t.title}</Text>
              <Text style={styles.toolText}>{t.text}</Text>
            </View>
          ))}
          <View style={{ width: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 8 }}>
            <Button title="Create an account" variant="light" size="lg" onPress={() => router.push('/register')} />
            <Button title="Contact us" variant="dark" size="lg" onPress={() => router.push('/contact')} />
          </View>
        </View>
        <Shot shot={SHOT.organizer} label="Organizer overview with revenue, ticket sales chart and seats left, shown with demo data" style={isDesktop ? { flex: 1 } : { width: '100%' }} />
      </View>
    </Band>
  );
}

/* ---------- Apps, FAQ, team ---------- */

const APPS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'globe', title: 'Website', text: 'Browse, book and keep your tickets in any browser. Nothing to install.' },
  { icon: 'smartphone', title: 'Android app', text: 'Your ticket wallet on your phone, with updates that arrive inside the app.' },
  { icon: 'monitor', title: 'Windows app', text: 'A workspace for organizers, staff and admins, with keyboard shortcuts.' },
];

function Apps() {
  const router = useRouter();
  const { isPhone } = useBreakpoint();
  return (
    <Band color={colors.gold}>
      <Heading title="On the web, your phone and your desk" text="One account, the same events and seats everywhere."
        right={<Button title="Download the apps" icon="download" variant="dark" onPress={() => router.push('/download')} />} />
      <View style={{ flexDirection: isPhone ? 'column' : 'row', gap: 16 }}>
        {APPS.map((a) => (
          <View key={a.title} style={[styles.app, !isPhone && { flex: 1 }]}>
            <Icon name={a.icon} size={30} color={colors.primaryDark} />
            <Text style={styles.appTitle}>{a.title}</Text>
            <Text style={styles.appText}>{a.text}</Text>
          </View>
        ))}
      </View>
    </Band>
  );
}

// Questions a first-time visitor has before booking, in the wording used on the FAQ page.
const HOME_FAQ = FAQ.slice(0, 6);

function Questions() {
  const router = useRouter();
  const { isDesktop } = useBreakpoint();
  const [open, setOpen] = useState(0);
  return (
    <Band>
      <View style={{ flexDirection: isDesktop ? 'row' : 'column', gap: isDesktop ? 64 : 0 }}>
        <View style={isDesktop ? { width: 340 } : undefined}>
          <Heading title="Before you book" />
          <View style={{ alignItems: 'flex-start', marginBottom: 24 }}><Button title="All questions" variant="secondary" iconRight="arrow-right" onPress={() => router.push('/faq')} /></View>
        </View>
        <View style={[styles.lines, isDesktop && { flex: 1 }]}>
          {HOME_FAQ.map((f, i) => (
            <View key={f.q} style={styles.faq}>
              <Pressable onPress={() => setOpen(open === i ? -1 : i)} accessibilityRole="button" accessibilityState={{ expanded: open === i }} aria-expanded={open === i} style={styles.faqQ}>
                <Text style={styles.faqQText}>{f.q}</Text>
                <Icon name={open === i ? 'minus' : 'plus'} size={20} color={colors.primary} />
              </Pressable>
              {open === i ? <Text style={styles.faqA}>{f.a}</Text> : null}
            </View>
          ))}
        </View>
      </View>
    </Band>
  );
}

function Team() {
  const router = useRouter();
  return (
    <Band color={colors.surfaceAlt}>
      <Heading title="Built in Mirpur, Dhaka" text="Eventora is made by a five-person team at Bangladesh University of Business and Technology, Rupnagar Campus."
        right={<Button title="About us" variant="secondary" iconRight="arrow-right" onPress={() => router.push('/about')} />} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 40, rowGap: 12 }}>
        {TEAM.map((m) => <Text key={m.name} style={styles.teamName}>{m.name}</Text>)}
      </View>
      <View style={styles.credits}>
        <Text style={styles.creditText}>Photographs via Wikimedia Commons, resized:</Text>
        {CREDITS.map((c) => (
          <Pressable key={c.url} accessibilityRole="link" onPress={() => Linking.openURL(c.url)}><Text style={[styles.creditText, { textDecorationLine: 'underline' }]}>{c.label}</Text></Pressable>
        ))}
      </View>
    </Band>
  );
}

/* ---------- page ---------- */

function Band({ children, color }: { children: React.ReactNode; color?: string }) {
  const { isPhone } = useBreakpoint();
  return (
    <View style={[{ paddingVertical: isPhone ? 56 : 96 }, color ? { backgroundColor: color } : null]}>
      <Container>{children}</Container>
    </View>
  );
}

export function HomeSections({ events, venues, error, onRetry }: { events: EventSummary[] | null; venues: Venue[]; error: string | null; onRetry: () => void }) {
  return (
    <View style={{ marginBottom: -24 }}>
      <OnSale events={events} error={error} onRetry={onRetry} />
      <Booking />
      <Venues venues={venues} />
      <Organizers />
      <Apps />
      <Questions />
      <Team />
    </View>
  );
}

const styles = StyleSheet.create({
  headingRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 20, marginBottom: 40 },
  h2: { fontFamily: font.display, fontSize: 52, lineHeight: 56, letterSpacing: -1.5, color: colors.text },
  h2Phone: { fontSize: 34, lineHeight: 38, letterSpacing: -0.8 },
  lead: { fontSize: 18, lineHeight: 28, color: colors.textSoft, maxWidth: 560 },
  meta: { fontSize: 14, lineHeight: 20, color: colors.muted },
  lift: { transform: [{ translateY: -2 }] },

  shot: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 32, shadowOffset: { width: 0, height: 18 }, elevation: 8 },

  lead1: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.xl, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
  lead1Body: { padding: 28, gap: 10, flex: 1 },
  leadDate: { fontSize: 15, fontWeight: '600', color: colors.primaryDark },
  leadTitle: { fontFamily: font.display, fontSize: 30, lineHeight: 35, letterSpacing: -0.6, color: colors.text },
  leadText: { fontSize: 15, lineHeight: 23, color: colors.textSoft },
  leadFoot: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, marginTop: 'auto', paddingTop: 12 },
  leadPrice: { fontFamily: font.display, fontSize: 24, color: colors.text },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.primary, borderRadius: radius.pill, paddingHorizontal: 18, height: 44 },
  pillText: { color: '#fff', fontWeight: '700', fontSize: 14 },

  lines: { borderTopWidth: 1, borderTopColor: colors.border },
  line: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 18, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  lineDate: { width: 48, alignItems: 'center' },
  lineDay: { fontFamily: font.display, fontSize: 30, lineHeight: 32, color: colors.text },
  lineMonth: { fontSize: 12, fontWeight: '700', color: colors.primaryDark },
  lineTitle: { fontSize: 17, lineHeight: 22, fontWeight: '700', color: colors.text },
  linePrice: { fontFamily: font.display, fontSize: 20, color: colors.text },

  step: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.35)', paddingTop: 20, gap: 10 },
  stepNum: { fontFamily: font.display, fontSize: 40, lineHeight: 44, color: '#fff' },
  stepTitle: { fontSize: 20, fontWeight: '700', color: '#fff' },
  stepText: { fontSize: 15, lineHeight: 24, color: 'rgba(255,255,255,0.88)' },

  venue: { flexDirection: 'row', alignItems: 'center', gap: 20, paddingVertical: 22, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  venueName: { fontFamily: font.display, fontSize: 24, color: colors.text, letterSpacing: -0.4 },
  venueEvents: { fontSize: 14, fontWeight: '600', color: colors.primaryDark },
  venueSeats: { fontFamily: font.display, fontSize: 40, lineHeight: 44, color: colors.text },

  stageWrap: { marginBottom: 56 },
  toolTitle: { fontSize: 18, fontWeight: '700', color: '#fff' },
  toolText: { fontSize: 15, lineHeight: 23, color: 'rgba(255,255,255,0.72)' },

  app: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: 28, gap: 10 },
  appTitle: { fontFamily: font.display, fontSize: 24, color: colors.text, marginTop: 8 },
  appText: { fontSize: 15, lineHeight: 23, color: colors.textSoft },

  faq: { borderBottomWidth: 1, borderBottomColor: colors.border },
  faqQ: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, minHeight: 68, paddingVertical: 16 },
  faqQText: { flex: 1, fontSize: 18, fontWeight: '600', color: colors.text },
  faqA: { fontSize: 16, lineHeight: 26, color: colors.textSoft, paddingBottom: 22, maxWidth: 640 },

  teamName: { fontFamily: font.display, fontSize: 24, color: colors.text },
  credits: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 4, marginTop: 48 },
  creditText: { fontSize: 12, color: colors.muted },
});
