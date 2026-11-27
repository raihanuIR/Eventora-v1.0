/** Shared building blocks of the public website pages: full-width bands, big headings, photos and app screenshots. */
import React, { useState } from 'react';
import { Image, ImageSourcePropType, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, font, radius } from '../../lib/theme';
import { useBreakpoint } from '../../hooks/useBreakpoint';
import { Container } from '../Layout';
import { Icon } from '../Icon';

export const SHOT = {
  seats: { src: require('../../assets/landing/app-seats.jpg'), ratio: 1160 / 642 },
  ticket: { src: require('../../assets/landing/app-ticket.jpg'), ratio: 858 / 312 },
  organizer: { src: require('../../assets/landing/app-organizer.jpg'), ratio: 884 / 780 },
  phone: { src: require('../../assets/landing/app-phone.jpg'), ratio: 390 / 820 },
};
export const PHOTO = {
  stage: require('../../assets/landing/stage-performance.jpg'),
  auditorium: require('../../assets/landing/auditorium.jpg'),
};

// Licence terms of the two photographs require this attribution.
const CREDITS = [
  { label: 'Martín Vasco, CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Mixtion_%E2%80%93_singer_with_juggling_club_and_dancer_on_the_floor.jpg' },
  { label: 'Gronkhammer / TM Photography, CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Corbett_Auditorium_w_Audience_2_(credit_TM_Photography).jpg' },
];

export function PhotoCredits({ light }: { light?: boolean }) {
  const text = [styles.creditText, light && { color: 'rgba(255,255,255,0.6)' }];
  return (
    <View style={styles.credits}>
      <Text style={text}>Photographs via Wikimedia Commons, resized:</Text>
      {CREDITS.map((c) => (
        <Pressable key={c.url} accessibilityRole="link" onPress={() => Linking.openURL(c.url)}><Text style={[text, { textDecorationLine: 'underline' }]}>{c.label}</Text></Pressable>
      ))}
    </View>
  );
}

export function Band({ children, color }: { children: React.ReactNode; color?: string }) {
  const { isPhone } = useBreakpoint();
  return (
    <View style={[{ paddingVertical: isPhone ? 56 : 96 }, color ? { backgroundColor: color } : null]}>
      <Container>{children}</Container>
    </View>
  );
}

export function Heading({ title, text, light, right }: { title: string; text?: string; light?: boolean; right?: React.ReactNode }) {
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

export function Photo({ source, style, label }: { source: ImageSourcePropType; style?: any; label: string }) {
  return (
    <View style={[{ overflow: 'hidden', backgroundColor: colors.inkSoft }, style]}>
      <Image source={source} resizeMode="cover" accessibilityLabel={label} style={{ width: '100%', height: '100%' }} />
    </View>
  );
}

export function Shot({ shot, label, style }: { shot: { src: ImageSourcePropType; ratio: number }; label: string; style?: any }) {
  return (
    <View style={[styles.shot, { aspectRatio: shot.ratio }, style]}>
      <Image source={shot.src} resizeMode="cover" accessibilityLabel={label} style={{ width: '100%', height: '100%' }} />
    </View>
  );
}

/** Question list that opens one answer at a time. */
export function Accordion({ items }: { items: { q: string; a: string }[] }) {
  const [open, setOpen] = useState(0);
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
      {items.map((f, i) => (
        <View key={f.q} style={styles.faq}>
          <Pressable onPress={() => setOpen(open === i ? -1 : i)} accessibilityRole="button" accessibilityState={{ expanded: open === i }} aria-expanded={open === i} style={styles.faqQ}>
            <Text style={styles.faqQText}>{f.q}</Text>
            <Icon name={open === i ? 'minus' : 'plus'} size={20} color={colors.primary} />
          </Pressable>
          {open === i ? <Text style={styles.faqA}>{f.a}</Text> : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  headingRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 20, marginBottom: 40 },
  h2: { fontFamily: font.display, fontSize: 52, lineHeight: 56, letterSpacing: -1.5, color: colors.text },
  h2Phone: { fontSize: 34, lineHeight: 38, letterSpacing: -0.8 },
  lead: { fontSize: 18, lineHeight: 28, color: colors.textSoft, maxWidth: 560 },
  shot: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 32, shadowOffset: { width: 0, height: 18 }, elevation: 8 },
  faq: { borderBottomWidth: 1, borderBottomColor: colors.border },
  faqQ: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, minHeight: 68, paddingVertical: 16 },
  faqQText: { flex: 1, fontSize: 18, fontWeight: '600', color: colors.text },
  faqA: { fontSize: 16, lineHeight: 26, color: colors.textSoft, paddingBottom: 22, maxWidth: 640 },
  credits: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 4, marginTop: 48 },
  creditText: { fontSize: 12, color: colors.muted },
});
