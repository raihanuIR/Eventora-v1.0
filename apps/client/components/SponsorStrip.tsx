import React from 'react';
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Sponsor } from '@eventora/shared';
import { colors, radius } from '../lib/theme';

const TIER_LABEL: Record<string, string> = {
  TITLE: 'Title sponsor',
  GOLD: 'Gold sponsors',
  SILVER: 'Silver sponsors',
  BRONZE: 'Bronze sponsors',
  PARTNER: 'Partners',
};
const TIER_ORDER = ['TITLE', 'GOLD', 'SILVER', 'BRONZE', 'PARTNER'];
// logo box width per tier: bigger sponsors get bigger logos
const TIER_WIDTH: Record<string, number> = { TITLE: 180, GOLD: 140, SILVER: 112, BRONZE: 92, PARTNER: 92 };

function open(url?: string | null) {
  if (url) Linking.openURL(url).catch(() => undefined);
}

/** Sponsor logos grouped by tier. Renders nothing when the event has no sponsors. */
export function SponsorStrip({ sponsors }: { sponsors?: Sponsor[] | null }) {
  if (!sponsors?.length) return null;
  const groups = TIER_ORDER.map((tier) => ({ tier, items: sponsors.filter((s) => s.tier === tier) })).filter((g) => g.items.length);
  return (
    <View style={{ gap: 14 }}>
      {groups.map((g) => (
        <View key={g.tier} style={{ gap: 8 }}>
          <Text style={styles.tier}>{TIER_LABEL[g.tier]}</Text>
          <View style={styles.row}>
            {g.items.map((s) => (
              <Pressable
                key={s.sponsor_id}
                disabled={!s.link_url}
                onPress={() => open(s.link_url)}
                accessibilityRole={s.link_url ? 'link' : undefined}
                accessibilityLabel={s.name}
                style={[styles.box, { width: TIER_WIDTH[g.tier] ?? 92 }]}
              >
                {s.logo_url ? (
                  <Image source={{ uri: s.logo_url }} style={styles.logo} resizeMode="contain" accessibilityLabel={s.name} />
                ) : (
                  <Text style={styles.name} numberOfLines={2}>{s.name}</Text>
                )}
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tier: { fontSize: 11, fontWeight: '600', letterSpacing: 0.6, color: colors.muted, textTransform: 'uppercase' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  box: {
    height: 64,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  logo: { width: '100%', height: '100%' },
  name: { fontSize: 13, fontWeight: '600', color: '#18181b', textAlign: 'center' },
});
