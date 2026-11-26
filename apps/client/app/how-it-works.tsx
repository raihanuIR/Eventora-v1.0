import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MotiView } from 'moti';
import { useRouter } from 'expo-router';
import { colors, glass, radius, shadow } from '../lib/theme';
import { useBreakpoint } from '../hooks/useBreakpoint';
import { Container, Page, PageHero, Section } from '../components/Layout';
import { Icon, IconName } from '../components/Icon';
import { Button } from '../components/ui';

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'search', title: 'Find an event', text: 'Search by name, venue or keyword, or browse by category. Filter by date and price to narrow it down.' },
  { icon: 'map-pin', title: 'Pick your exact seats', text: 'Open the live seat map and tap the seats you want. Colours show ticket types and prices, and the map updates the instant someone else books.' },
  { icon: 'lock', title: 'We hold them for 10 minutes', text: 'When you continue to checkout, your seats are locked to you. Nobody else can select them while you pay. If time runs out, they are released automatically.' },
  { icon: 'credit-card', title: 'Pay securely', text: 'You pay on our payment partner\'s secure page. Eventora never sees or stores your card details.' },
  { icon: 'smartphone', title: 'Get your QR tickets', text: 'Your tickets appear straight away under Account > My tickets, and we email a confirmation. Each seat gets its own QR code.' },
  { icon: 'check-circle', title: 'Scan and enter', text: 'Show your QR code at the entrance. Staff scan it, and it works once, so duplicates are rejected.' },
];

export default function HowItWorks() {
  const router = useRouter();
  const { isPhone } = useBreakpoint();
  return (
    <Page>
      <PageHero title="How it works" subtitle="From browsing to the front door in six simple steps." crumbs={[{ label: 'Home', to: '/' }, { label: 'How it works' }]} />
      <Section>
        <View style={{ gap: 16, maxWidth: 820, alignSelf: 'center', width: '100%' }}>
          {STEPS.map((s, i) => (
            <MotiView
              key={s.title}
              from={{ opacity: 0, translateY: 10 }}
              animate={{ opacity: 1, translateY: 0 }}
              transition={{ type: 'timing', duration: 400, delay: i * 70 } as any}
              style={[styles.step, isPhone && { flexDirection: 'column', gap: 12 }]}
            >
              <View style={styles.num}>
                <LinearGradient colors={glass.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
                <Text style={styles.numText}>{i + 1}</Text>
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.title}>{s.title}</Text>
                <Text style={styles.text}>{s.text}</Text>
              </View>
              <View style={styles.icon}><Icon name={s.icon} size={24} color={colors.primary} /></View>
            </MotiView>
          ))}
        </View>
      </Section>
      <Section tint>
        <Container max={720} style={{ alignItems: 'center', gap: 14 }}>
          <Text style={styles.ctaTitle}>Ready to find your seat?</Text>
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
            <Button title="Browse events" size="lg" onPress={() => router.push('/events')} />
            <Button title="Read the FAQ" size="lg" variant="ghost" onPress={() => router.push('/faq')} />
          </View>
        </Container>
      </Section>
    </Page>
  );
}

const styles = StyleSheet.create({
  step: { flexDirection: 'row', alignItems: 'center', gap: 20, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 22, borderWidth: 1, borderColor: colors.border, ...shadow.card },
  num: { width: 44, height: 44, borderRadius: 22, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  numText: { color: '#fff', fontWeight: '600', fontSize: 18 },
  title: { fontSize: 18, fontWeight: '700', color: colors.text },
  text: { fontSize: 15, lineHeight: 23, color: colors.muted },
  icon: { width: 52, height: 52, borderRadius: 16, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  ctaTitle: { fontSize: 28, fontWeight: '700', color: colors.text, letterSpacing: -0.6, textAlign: 'center' },
});
