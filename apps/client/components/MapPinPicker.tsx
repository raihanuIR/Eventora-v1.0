import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MAP_ATTRIBUTION, MAP_TILE_URL } from '../lib/config';
import { hasPin, parseCoords } from '../lib/geo';
import { pinPickerHtml } from '../lib/pinPickerHtml';
import { colors } from '../lib/theme';
import { MapFrame } from './MapFrame';
import { Button, Input } from './ui';

/**
 * Organizer's pin picker: tap the map, or paste a Google Maps link / "lat, lng". The pin is the reliable path;
 * there is deliberately no address search (OpenStreetMap covers many Dhaka addresses poorly).
 */
export function MapPinPicker({ latitude, longitude, onChange, onClear, height = 280 }: {
  latitude?: number | null; longitude?: number | null; onChange: (lat: number, lng: number) => void; onClear?: () => void; height?: number;
}) {
  const [paste, setPaste] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [version, setVersion] = useState(0); // bumps when the pin is set from the text box, so the map re-centres
  const pin = hasPin({ latitude, longitude }) ? { lat: latitude as number, lng: longitude as number } : null;

  // The map page only needs to start where the pin is; it manages its own marker afterwards.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const html = useMemo(() => pinPickerHtml(pin, { url: MAP_TILE_URL, attribution: MAP_ATTRIBUTION }), [version]);

  const onMessage = useCallback((data: string) => {
    try {
      const m = JSON.parse(data);
      if (m?.type === 'pin' && Number.isFinite(m.lat) && Number.isFinite(m.lng)) { setProblem(null); onChange(m.lat, m.lng); }
    } catch { /* not ours */ }
  }, [onChange]);

  const apply = () => {
    const c = parseCoords(paste);
    if (!c) {
      setProblem(/goo\.gl|maps\.app/i.test(paste)
        ? 'Short links do not contain the location. Open the link, copy the long address from the browser, or tap the map instead.'
        : 'Could not find a location in that. Paste the full Google Maps link or two numbers like 23.81, 90.35.');
      return;
    }
    setProblem(null); setPaste(''); setVersion((v) => v + 1); onChange(c.lat, c.lng);
  };

  return (
    <View style={{ gap: 10 }}>
      <MapFrame html={html} height={height} title="Pick the venue location" onMessage={onMessage} />
      <Text style={styles.status}>
        {pin ? `Pin set at ${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)}` : 'No pin yet. Tap the map where the venue is.'}
      </Text>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <Input label="Or paste a Google Maps link / coordinates" placeholder="https://www.google.com/maps/@23.81,90.35,17z  or  23.81, 90.35" value={paste} onChangeText={setPaste} autoCapitalize="none" autoCorrect={false} onSubmitEditing={apply} />
        </View>
        <Button title="Use" variant="secondary" onPress={apply} disabled={!paste.trim()} />
      </View>
      {problem ? <Text style={styles.problem}>{problem}</Text> : null}
      {pin && onClear ? <View style={{ alignSelf: 'flex-start' }}><Button title="Remove pin" size="sm" variant="quiet" icon="trash-2" onPress={onClear} /></View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  status: { fontSize: 13, color: colors.textSoft },
  problem: { fontSize: 13, color: colors.danger, lineHeight: 19 },
});
