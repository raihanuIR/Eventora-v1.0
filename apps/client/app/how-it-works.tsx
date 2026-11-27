import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { colors, font } from '../lib/theme';
import { useBreakpoint } from '../hooks/useBreakpoint';
import { Page, PageHero } from '../components/Layout';
import { Band, Heading, Photo, PHOTO, PhotoCredits, Shot, SHOT } from '../components/landing/parts';
import { Button } from '../components/ui';

type Step = { title: string; text: string };

const CHOOSE: Step[] = [
  { title: 'Find an event', text: 'Search by name, venue or keyword, or browse by category. Filter by date and price to narrow it down.' },
  { title: 'Pick your exact seats', text: 'Open the live seat map and tap the seats you want. Colours show ticket types and prices, and the map updates the instant someone else books.' },
];
const PAY: Step[] = [
  { title: 'We hold them for 10 minutes', text: 'When you continue to checkout, your seats are locked to you. Nobody else can select them while you pay. If time runs out, they are released automatically.' },
  { title: 'Pay securely', text: "You pay on our payment partner's secure page. Eventora never sees or stores your card details." },
];
const ENTER: Step[] = [
  { title: 'Get your QR tickets', text: 'Your tickets appear straight away under Account > My tickets, and we email a confirmation. Each seat gets its own QR code.' },
  { title: 'Scan and enter', text: 'Show your QR code at the entrance. Staff scan it, and it works once, so duplicates are rejected.' },
];

/** Two numbered steps side by side; the numbers run 1 to 6 down the page. */
function Steps({ items, from, light }: { items: Step[]; from: number; light?: boolean }) {
  const { isPhone } = useBreakpoint();
  return (
    <View style={{ flexDirection: isPhone ? 'column' : 'row', gap: isPhone ? 24 : 48, marginBottom: 48 }}>
      {items.map((s, i) => (
        <View key={s.title} style={[styles.step, light && { borderTopColor: 'rgba(255,255,255,0.35)' }, !isPhone && { flex: 1 }]}>
          <Text style={[styles.num, light && { color: '#fff' }]}>{from + i}</Text>
          <Text style={[styles.title, light && { color: '#fff' }]}>{s.title}</Text>
          <Text style={[styles.text, light && { color: 'rgba(255,255,255,0.86)' }]}>{s.text}</Text>
        </View>
      ))}
    </View>
  );
}

export default function HowItWorks() {
  const router = useRouter();
  const { isPhone } = useBreakpoint();
  return (
    <Page>
      <PageHero title="From sofa to front row" subtitle="Browsing to the front door in six steps." crumbs={[{ label: 'Home', to: '/' }, { label: 'How it works' }]} photo={PHOTO.stage} photoLabel="Performers on a lit stage" />
      <Band>
        <Heading title="Choose" />
        <Steps items={CHOOSE} from={1} />
        {isPhone
          ? <Shot shot={SHOT.phone} label="The seat map in the phone layout" style={{ width: '100%', maxWidth: 320, alignSelf: 'center' }} />
          : <Shot shot={SHOT.seats} label="Eventora seat map showing VIP and regular seats with their prices" style={{ width: '100%' }} />}
      </Band>
      <Band color={colors.primaryDark}>
        <Heading light title="Hold and pay" text="A seat can't be sold twice: the server locks it while you pay." />
        <Steps items={PAY} from={3} light />
      </Band>
      <Band color={colors.ink}>
        <Heading light title="Walk in" />
        <Steps items={ENTER} from={5} light />
        <Shot shot={SHOT.ticket} label="A ticket with its date, seat and QR code" style={{ width: '100%', maxWidth: 860, alignSelf: 'center' }} />
      </Band>
      <Band color={colors.gold}>
        <Heading title="Ready to find your seat?" right={
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            <Button title="Browse events" size="lg" variant="dark" onPress={() => router.push('/events')} />
            <Button title="Read the FAQ" size="lg" variant="light" onPress={() => router.push('/faq')} />
          </View>
        } />
        <Photo source={PHOTO.auditorium} label="An audience seated in a theatre facing a lit stage" style={{ height: isPhone ? 220 : 420, borderRadius: 20 }} />
        <PhotoCredits />
      </Band>
    </Page>
  );
}

const styles = StyleSheet.create({
  step: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 20, gap: 10 },
  num: { fontFamily: font.display, fontSize: 48, lineHeight: 52, color: colors.primary },
  title: { fontSize: 22, fontWeight: '700', color: colors.text },
  text: { fontSize: 16, lineHeight: 26, color: colors.textSoft, maxWidth: 480 },
});
