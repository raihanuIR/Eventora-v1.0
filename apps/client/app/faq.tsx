import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { FAQ } from '../lib/site';
import { colors, radius, shadow } from '../lib/theme';
import { Container, Page, PageHero } from '../components/Layout';
import { Icon } from '../components/Icon';
import { Button } from '../components/ui';

export default function FaqPage() {
  const router = useRouter();
  const [open, setOpen] = useState<number | null>(0);
  return (
    <Page>
      <PageHero title="Frequently asked questions" subtitle="Quick answers about seats, tickets and payments." crumbs={[{ label: 'Home', to: '/' }, { label: 'FAQ' }]} />
      <Container max={820} style={{ paddingTop: 32, paddingBottom: 24, gap: 12 }}>
        {FAQ.map((f, i) => {
          const isOpen = open === i;
          return (
            <View key={f.q} style={[styles.item, isOpen && { borderColor: colors.primary }]}>
              <Pressable onPress={() => setOpen(isOpen ? null : i)} style={styles.q}>
                <Text style={styles.qText}>{f.q}</Text>
                <Icon name={isOpen ? 'minus' : 'plus'} size={20} color={isOpen ? colors.primary : colors.muted} />
              </Pressable>
              {isOpen && <Text style={styles.a}>{f.a}</Text>}
            </View>
          );
        })}
        <View style={styles.more}>
          <Text style={styles.moreTitle}>Still need help?</Text>
          <Text style={styles.moreText}>Our team is happy to help with bookings and events.</Text>
          <Button title="Contact us" onPress={() => router.push('/contact')} />
        </View>
      </Container>
    </Page>
  );
}

const styles = StyleSheet.create({
  item: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, ...shadow.card },
  q: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: 20 },
  qText: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.text },
  a: { paddingHorizontal: 20, paddingBottom: 20, fontSize: 15, lineHeight: 24, color: colors.textSoft },
  more: { alignItems: 'center', gap: 8, padding: 28, marginTop: 12, backgroundColor: colors.primarySoft, borderRadius: radius.lg },
  moreTitle: { fontSize: 20, fontWeight: '600', color: colors.text },
  moreText: { color: colors.textSoft, marginBottom: 6 },
});
