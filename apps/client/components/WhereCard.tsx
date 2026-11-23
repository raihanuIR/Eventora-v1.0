import React, { useState } from 'react';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { directionsUrl, hasPin } from '../lib/geo';
import { MAP_ATTRIBUTION, MAP_TILE_URL } from '../lib/config';
import { venueMapHtml } from '../lib/pinPickerHtml';
import { copyOrShare } from '../lib/share';
import { colors } from '../lib/theme';
import { Icon } from './Icon';
import { MapFrame } from './MapFrame';
import { Button, Card } from './ui';

export interface WhereVenue { name?: string | null; address?: string | null; city?: string | null; latitude?: number | null; longitude?: number | null; arrival_notes?: string | null }

export function openDirections(v: WhereVenue) {
  const url = directionsUrl(v);
  if (!url) return;
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.open(url, '_blank', 'noopener');
  else Linking.openURL(url).catch(() => undefined);
}

/**
 * "Where" card: venue, address, arrival note, a small map and a directions button. The text and the directions link
 * are always shown, so a map that cannot load (offline, blocked, or an older app build) never leaves a blank box.
 */
export function WhereCard({ venue, mapHeight = 200, title = 'Where' }: { venue?: WhereVenue | null; mapHeight?: number; title?: string }) {
  const [note, setNote] = useState<string | null>(null);
  if (!venue) return null;
  const pin = hasPin(venue);
  const addressLine = [venue.address, venue.city].filter(Boolean).join(', ');
  if (!pin && !addressLine && !venue.arrival_notes) return null;

  const copy = async () => {
    const r = await copyOrShare([venue.name, addressLine].filter(Boolean).join(', '));
    setNote(r === 'copied' ? 'Address copied' : r === 'failed' ? 'Could not copy' : null);
    setTimeout(() => setNote(null), 2200);
  };

  return (
    <Card style={{ gap: 12 }}>
      <Text style={styles.title}>{title}</Text>
      <View style={{ gap: 2 }}>
        {venue.name ? <Text style={styles.name}>{venue.name}</Text> : null}
        {addressLine ? <Text style={styles.line}>{addressLine}</Text> : null}
      </View>
      {venue.arrival_notes ? (
        <View style={styles.note}>
          <Icon name="info" size={16} color={colors.textSoft} />
          <Text style={styles.noteText}>{venue.arrival_notes}</Text>
        </View>
      ) : null}
      {pin ? <MapFrame html={venueMapHtml({ lat: venue.latitude as number, lng: venue.longitude as number }, { url: MAP_TILE_URL, attribution: MAP_ATTRIBUTION })} height={mapHeight} title={`Map of ${venue.name ?? 'the venue'}`} /> : null}
      <View style={styles.actions}>
        <Button title="Get directions" icon="navigation" variant="secondary" size="sm" onPress={() => openDirections(venue)} />
        {addressLine ? <Button title={note ?? 'Copy address'} icon="copy" variant="quiet" size="sm" onPress={copy} /> : null}
      </View>
      {pin ? <Text style={styles.credit}>Map data © OpenStreetMap contributors</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 18, fontWeight: '700', color: colors.text },
  name: { fontSize: 15, fontWeight: '600', color: colors.text },
  line: { fontSize: 14, color: colors.textSoft, lineHeight: 20 },
  note: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: colors.surfaceAlt, borderRadius: 10, padding: 10 },
  noteText: { flex: 1, fontSize: 13, color: colors.textSoft, lineHeight: 19 },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
  credit: { fontSize: 11, color: colors.muted },
});
