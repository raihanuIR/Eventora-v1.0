import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MotiView } from 'moti';
import { useRouter } from 'expo-router';
import { colors, glass, radius, shadow } from '../lib/theme';
import { useBreakpoint } from '../hooks/useBreakpoint';
import { Container, Page, Section } from '../components/Layout';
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
      <View style={styles.hero}>
        <View pointerEvents="none" style={styles.heroGlowA} />
        <View pointerEvents="none" style={styles.heroGlowB} />
        <Container style={{ paddingTop: isPhone ? 36 : 56, paddingBottom: isPhone ? 36 : 56 }}>
          <MotiView from={{ opacity: 0, translateY: 14 }} animate={{ opacity: 1, translateY: 0 }} transition={{ type: 'timing', duration: 450 } as any} style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Pressable onPress={() => router.push('/')}><Text style={styles.crumb}>Home</Text></Pressable>
              <Icon name="chevron-right" size={13} color="rgba(255,255,255,0.4)" />
              <Text style={[styles.crumb, { color: '#fff' }]}>How it works</Text>
            </View>
            <Text style={[styles.heroTitle, isPhone && { fontSize: 32 }]}>How it <Text style={styles.heroTitleGradient}>works</Text></Text>
            <Text style={styles.heroSub}>From browsing to the front door in six simple steps.</Text>
          </MotiView>
        </Container>
      </View>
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
  hero: { position: 'relative', overflow: 'hidden', backgroundColor: glass.bg },
  heroGlowA: { position: 'absolute', top: -140, right: -120, width: 380, height: 380, borderRadius: 999, backgroundColor: glass.magenta, opacity: 0.3, ...(Platform.OS === 'web' ? ({ filter: 'blur(100px)' } as any) : null) },
  heroGlowB: { position: 'absolute', bottom: -160, left: -100, width: 340, height: 340, borderRadius: 999, backgroundColor: glass.cyan, opacity: 0.22, ...(Platform.OS === 'web' ? ({ filter: 'blur(110px)' } as any) : null) },
  crumb: { color: 'rgba(255,255,255,0.65)', fontSize: 13, fontWeight: '600' },
  heroTitle: { color: '#fff', fontSize: 42, fontWeight: '700', letterSpacing: -1, marginTop: 6 },
  heroTitleGradient: Platform.select({
    web: { backgroundImage: `linear-gradient(90deg, ${glass.magenta}, ${glass.cyan})`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' } as any,
    default: { color: glass.cyan },
  }),
  heroSub: { color: 'rgba(255,255,255,0.78)', fontSize: 16, marginTop: 4 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 20, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 22, borderWidth: 1, borderColor: colors.border, ...shadow.card },
  num: { width: 44, height: 44, borderRadius: 22, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  numText: { color: '#fff', fontWeight: '600', fontSize: 18 },
  title: { fontSize: 18, fontWeight: '700', color: colors.text },
  text: { fontSize: 15, lineHeight: 23, color: colors.muted },
  icon: { width: 52, height: 52, borderRadius: 16, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  ctaTitle: { fontSize: 28, fontWeight: '700', color: colors.text, letterSpacing: -0.6, textAlign: 'center' },
});
