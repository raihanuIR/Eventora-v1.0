import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MotiView } from 'moti';
import { useRouter } from 'expo-router';
import { SITE, TEAM } from '../lib/site';
import { colors, glass, glassRadius, radius, shadow } from '../lib/theme';
import { useBreakpoint } from '../hooks/useBreakpoint';
import { Container, Grid, Page, Section, SectionTitle } from '../components/Layout';
import { Icon, IconName } from '../components/Icon';
import { Avatar } from '../components/ui';

export default function About() {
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
              <Text style={[styles.crumb, { color: '#fff' }]}>About</Text>
            </View>
            <Text style={[styles.heroTitle, isPhone && { fontSize: 32 }]}>About <Text style={styles.heroTitleGradient}>Eventora</Text></Text>
            <Text style={styles.heroSub}>Ticketing where the seat you pick is the seat you get.</Text>
          </MotiView>
        </Container>
      </View>

      <Section>
        <View style={{ maxWidth: 760, gap: 14 }}>
          <Text style={styles.h2}>Why we built it</Text>
          <Text style={styles.p}>
            Popular events sell out in minutes, and thousands of people try to buy the same seats at the same time. Many ticketing systems let two people believe they have booked the same seat, and someone ends up disappointed at the door.
          </Text>
          <Text style={styles.p}>
            Eventora is built around one rule: a seat can never be sold twice. When you choose seats, they are locked to you for ten minutes while you pay. Everyone else sees them as taken, live. If you do not finish, they are released automatically.
          </Text>
        </View>
      </Section>

      <Section tint>
        <SectionTitle title="What we care about" />
        <Grid
          items={[
            { icon: 'shield', title: 'No double-booking', text: 'Seat locking and database constraints work together so a seat is only ever sold once, even under heavy load.' },
            { icon: 'zap', title: 'Fast and live', text: 'The seat map updates in real time, and pages respond in under two seconds.' },
            { icon: 'lock', title: 'Safe payments', text: 'Card details are handled by our payment partner. We never store them.' },
          ] as { icon: IconName; title: string; text: string }[]}
          columns={isPhone ? 1 : 3}
          render={(v) => (
            <View style={styles.card}>
              {v.icon === 'zap' ? (
                <View style={[styles.cardIcon, { backgroundColor: undefined, overflow: 'hidden' }]}>
                  <LinearGradient colors={glass.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
                  <Icon name={v.icon} size={22} color="#fff" />
                </View>
              ) : (
                <View style={styles.cardIcon}><Icon name={v.icon} size={22} color={colors.primary} /></View>
              )}
              <Text style={styles.cardTitle}>{v.title}</Text>
              <Text style={styles.cardText}>{v.text}</Text>
            </View>
          )}
        />
      </Section>

      <Section>
        <SectionTitle title="The team" subtitle={`Built at ${SITE.location}.`} />
        <Grid items={TEAM} columns={isPhone ? 2 : 5} gap={14} render={(m) => (
          <View style={styles.member}>
            <Avatar name={m.name} size={56} />
            <Text style={styles.memberName}>{m.name}</Text>
            <Text style={styles.memberRole}>{m.role}</Text>
          </View>
        )} />
      </Section>

      <Section tint>
        <View style={{ alignItems: 'center', gap: 12 }}>
          <Text style={[styles.h2, { textAlign: 'center' }]}>Come and see it in action</Text>
          <Pressable onPress={() => router.push('/events')} style={({ hovered }: any) => [styles.ctaPrimary, hovered && { opacity: 0.92 }]}>
            <LinearGradient colors={glass.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
            <Text style={styles.ctaPrimaryText}>Browse events</Text>
          </Pressable>
        </View>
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
  h2: { fontSize: 28, fontWeight: '700', color: colors.text, letterSpacing: -0.6 },
  p: { fontSize: 17, lineHeight: 28, color: colors.textSoft },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 24, gap: 8, borderWidth: 1, borderColor: colors.border, flex: 1, ...shadow.card },
  cardIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  cardTitle: { fontSize: 18, fontWeight: '600', color: colors.text },
  cardText: { fontSize: 15, color: colors.muted, lineHeight: 23 },
  member: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 18, alignItems: 'center', gap: 6, borderWidth: 1, borderColor: colors.border },
  memberName: { fontWeight: '600', color: colors.text, textAlign: 'center' },
  memberRole: { fontSize: 12, color: colors.muted },
  ctaPrimary: { position: 'relative', overflow: 'hidden', paddingHorizontal: 26, paddingVertical: 16, borderRadius: glassRadius.md },
  ctaPrimaryText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
