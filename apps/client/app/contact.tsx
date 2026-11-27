import React from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SITE } from '../lib/site';
import { colors, font } from '../lib/theme';
import { useBreakpoint } from '../hooks/useBreakpoint';
import { Page, PageHero } from '../components/Layout';
import { Band, Heading, PHOTO, PhotoCredits } from '../components/landing/parts';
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
      <PageHero title="Talk to us" subtitle="Questions about a booking or hosting an event? We would love to help." crumbs={[{ label: 'Home', to: '/' }, { label: 'Contact' }]} photo={PHOTO.stage} photoLabel="Performers on a lit stage" />
      <Band>
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
          {items.map((c) => (
            <View key={c.title} style={[styles.row, isPhone && { flexDirection: 'column', alignItems: 'flex-start' }]}>
              <Icon name={c.icon} size={28} color={colors.primary} />
              <Text style={[styles.title, !isPhone && { width: 240 }]}>{c.title}</Text>
              <Text style={[styles.text, !isPhone && { flex: 1 }]}>{c.text}</Text>
              {c.action ? <Button title={c.action.label} variant="secondary" onPress={c.action.onPress} /> : null}
            </View>
          ))}
        </View>
      </Band>
      <Band color={colors.primaryDark}>
        <Heading light title="Looking for a quick answer?" text="Most questions about seats, payments and tickets are covered in our FAQ."
          right={<Button title="Read the FAQ" size="lg" variant="light" onPress={() => router.push('/faq')} />} />
        <PhotoCredits light />
      </Band>
    </Page>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 20, paddingVertical: 28, borderBottomWidth: 1, borderBottomColor: colors.border },
  title: { fontFamily: font.display, fontSize: 28, color: colors.text },
  text: { fontSize: 18, lineHeight: 28, color: colors.textSoft },
});
