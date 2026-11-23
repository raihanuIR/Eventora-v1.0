import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, shadow } from '../lib/theme';
import { Cover } from './Cover';
import { Icon } from './Icon';

export interface VenueLite {
  venue_id: number; name: string; city: string; address?: string; capacity: number;
  image_url?: string | null; description?: string | null; upcoming_events?: number;
}

export function VenueCard({ venue, onPress }: { venue: VenueLite; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" style={{ flex: 1 }}>
      {({ hovered }: any) => (
        <View style={[styles.card, hovered && styles.hover]}>
          <Cover category="Other" imageUrl={venue.image_url} seed={venue.venue_id} height={170} hovered={hovered} shade>
            <View style={styles.overlay}>
              <Text style={styles.name}>{venue.name}</Text>
              <View style={styles.row}><Icon name="map-pin" size={13} color="rgba(255,255,255,0.85)" /><Text style={styles.sub}>{venue.city}</Text></View>
            </View>
          </Cover>
          <View style={styles.body}>
            <View style={styles.row}><Icon name="users" size={14} color={colors.muted} /><Text style={styles.meta}>{venue.capacity} seats</Text></View>
            <View style={styles.row}><Icon name="calendar" size={14} color={colors.primary} /><Text style={[styles.meta, { color: colors.primary, fontWeight: '700' }]}>{venue.upcoming_events ?? 0} upcoming {venue.upcoming_events === 1 ? 'event' : 'events'}</Text></View>
          </View>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, ...shadow.card,
    ...(Platform.OS === 'web' ? ({ transitionProperty: 'transform, box-shadow', transitionDuration: '200ms' } as any) : null),
  },
  hover: { ...shadow.lift, transform: [{ translateY: -4 }] } as any,
  overlay: { position: 'absolute', left: 16, right: 16, bottom: 14, gap: 3 },
  name: { color: '#fff', fontSize: 20, fontWeight: '600', letterSpacing: -0.3 },
  sub: { color: 'rgba(255,255,255,0.85)', fontSize: 13 },
  body: { padding: 14, gap: 6, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  meta: { fontSize: 13, color: colors.muted },
});
