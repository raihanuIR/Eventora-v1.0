import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SITE, TEAM } from '../lib/site';
import { colors, font } from '../lib/theme';
import { useBreakpoint } from '../hooks/useBreakpoint';
import { Page, PageHero } from '../components/Layout';
import { Band, Heading, Photo, PHOTO, PhotoCredits } from '../components/landing/parts';
import { Icon, IconName } from '../components/Icon';
import { Avatar, Button } from '../components/ui';

const VALUES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'shield', title: 'No double-booking', text: 'Seat locking and database constraints work together so a seat is only ever sold once, even under heavy load.' },
  { icon: 'zap', title: 'Live', text: 'The seat map updates in real time for everyone looking at it.' },
  { icon: 'lock', title: 'Safe payments', text: 'Card details are handled by our payment partner. We never store them.' },
];

export default function About() {
  const router = useRouter();
  const { isPhone, isDesktop } = useBreakpoint();
  return (
    <Page>
      <PageHero title="The seat you pick is the seat you get" subtitle="That is the idea behind Eventora." crumbs={[{ label: 'Home', to: '/' }, { label: 'About' }]} photo={PHOTO.auditorium} photoLabel="An audience seated in a theatre facing a lit stage" />
      <Band>
        <View style={{ flexDirection: isDesktop ? 'row' : 'column', gap: isDesktop ? 64 : 32, alignItems: 'flex-start' }}>
          <View style={[{ gap: 18 }, isDesktop && { flex: 1 }]}>
            <Heading title="Why we built it" />
            <Text style={styles.p}>
              Popular events sell out in minutes, and thousands of people try to buy the same seats at the same time. Many ticketing systems let two people believe they have booked the same seat, and someone ends up disappointed at the door.
            </Text>
            <Text style={styles.p}>
              Eventora is built around one rule: a seat can never be sold twice. When you choose seats, they are locked to you for ten minutes while you pay. Everyone else sees them as taken, live. If you do not finish, they are released automatically.
            </Text>
          </View>
          <Photo source={PHOTO.stage} label="Performers on a lit stage" style={[{ borderRadius: 20 }, isDesktop ? { flex: 1, height: 420 } : { width: '100%', height: 240 }]} />
        </View>
      </Band>
      <Band color={colors.primaryDark}>
        <Heading light title="What we care about" />
        <View style={{ flexDirection: isPhone ? 'column' : 'row', gap: isPhone ? 28 : 40 }}>
          {VALUES.map((v) => (
            <View key={v.title} style={[styles.value, !isPhone && { flex: 1 }]}>
              <Icon name={v.icon} size={30} color="#fff" />
              <Text style={styles.valueTitle}>{v.title}</Text>
              <Text style={styles.valueText}>{v.text}</Text>
            </View>
          ))}
        </View>
      </Band>
      <Band>
        <Heading title="The team" text={`Built at ${SITE.location}.`} />
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
          {TEAM.map((m) => (
            <View key={m.name} style={styles.member}>
              <Avatar name={m.name} size={52} />
              <Text style={[styles.memberName, isPhone && { fontSize: 22 }]}>{m.name}</Text>
            </View>
          ))}
        </View>
      </Band>
      <Band color={colors.gold}>
        <Heading title="Come and see it in action" right={
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            <Button title="Browse events" size="lg" variant="dark" onPress={() => router.push('/events')} />
            <Button title="Contact us" size="lg" variant="light" onPress={() => router.push('/contact')} />
          </View>
        } />
        <PhotoCredits />
      </Band>
    </Page>
  );
}

const styles = StyleSheet.create({
  p: { fontSize: 17, lineHeight: 28, color: colors.textSoft, maxWidth: 560 },
  value: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.35)', paddingTop: 22, gap: 10 },
  valueTitle: { fontFamily: font.display, fontSize: 26, color: '#fff' },
  valueText: { fontSize: 16, lineHeight: 25, color: 'rgba(255,255,255,0.88)' },
  member: { flexDirection: 'row', alignItems: 'center', gap: 20, paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: colors.border },
  memberName: { fontFamily: font.display, fontSize: 30, color: colors.text, flexShrink: 1 },
});
