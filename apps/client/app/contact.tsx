import React from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SITE } from '../lib/site';
import { colors, radius, shadow } from '../lib/theme';
import { useBreakpoint } from '../hooks/useBreakpoint';
import { Container, Grid, Page, PageHero } from '../components/Layout';
import { Icon, IconName } from '../components/Icon';
import { Button } from '../components/ui';

export default function Contact() {
  const router = useRouter();
  const { isPhone } = useBreakpoint();
  const items: { icon: IconName; title: string; text: string; action?: { label: string; onPress: () => void } }[] = [
    { icon: 'mail', title: 'Email', text: SITE.supportEmail, action: { label: 'Send an email', onPress: () => Linking.openURL(`mailto:${SITE.supportEmail}`) } },
    { icon: 'map-pin', title: 'Visit us', text: SITE.location },
    { icon: 'clock', title: 'Support hours', text: SITE.supportHours },
  ];
  return (
    <Page>
      <PageHero title="Contact us" subtitle="Questions about a booking or hosting an event? We would love to help." crumbs={[{ label: 'Home', to: '/' }, { label: 'Contact' }]} />
      <Container style={{ paddingTop: 32, paddingBottom: 24, gap: 24 }}>
        <Grid items={items} columns={isPhone ? 1 : 3} render={(c) => (
          <View style={styles.card}>
            <View style={styles.icon}><Icon name={c.icon} size={22} color={colors.primary} /></View>
            <Text style={styles.title}>{c.title}</Text>
            <Text style={styles.text}>{c.text}</Text>
            {c.action && <Button title={c.action.label} variant="secondary" size="sm" onPress={c.action.onPress} />}
          </View>
        )} />
        <View style={styles.help}>
          <Text style={styles.helpTitle}>Looking for a quick answer?</Text>
          <Text style={styles.helpText}>Most questions about seats, payments and tickets are covered in our FAQ.</Text>
          <Button title="Read the FAQ" variant="dark" onPress={() => router.push('/faq')} />
        </View>
      </Container>
    </Page>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 24, gap: 8, borderWidth: 1, borderColor: colors.border, alignItems: 'flex-start', ...shadow.card },
  icon: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  title: { fontSize: 18, fontWeight: '800', color: colors.text },
  text: { fontSize: 15, color: colors.textSoft, lineHeight: 22, marginBottom: 6 },
  help: { backgroundColor: colors.primarySoft, borderRadius: radius.lg, padding: 28, gap: 8, alignItems: 'flex-start' },
  helpTitle: { fontSize: 20, fontWeight: '800', color: colors.text },
  helpText: { color: colors.textSoft, marginBottom: 6 },
});
