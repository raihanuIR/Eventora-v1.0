import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '../../../lib/api';
import { getItem } from '../../../lib/storage';
import { colors, radius, tierColorFor } from '../../../lib/theme';
import { DashHeader, Panel } from '../../../components/Dashboard';
import { Icon } from '../../../components/Icon';
import { Venue3DPreview } from '../../../components/Venue3DPreview';
import { ImageUploadField } from '../../../components/ImageUploadField';
import { MapPinPicker } from '../../../components/MapPinPicker';
import { Button, Chip, ErrorText, Input } from '../../../components/ui';

type Sec = { section: string; rows: string; seats_per_row: string; seat_type: string };
const TYPES = ['VIP', 'PREMIUM', 'REGULAR'];

export default function NewVenue() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [arrivalNotes, setArrivalNotes] = useState('');
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [sections, setSections] = useState<Sec[]>([{ section: 'A', rows: '5', seats_per_row: '10', seat_type: 'VIP' }, { section: 'B', rows: '8', seats_per_row: '12', seat_type: 'REGULAR' }]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (i: number, k: keyof Sec, v: string) => setSections((p) => p.map((s, j) => (j === i ? { ...s, [k]: v } : s)));
  const total = sections.reduce((s, x) => s + (Number(x.rows) || 0) * (Number(x.seats_per_row) || 0), 0);
  const valid = name.trim() && sections.length > 0 && sections.every((s) => s.section.trim() && Number(s.rows) >= 1 && Number(s.seats_per_row) >= 1);

  const submit = async () => {
    setBusy(true); setError(null);
    try {
      await api.createVenue({
        name: name.trim(), city: city.trim(), address: address.trim(),
        description: description.trim() || null, image_url: imageUrl.trim() || null,
        latitude: pin?.lat ?? null, longitude: pin?.lng ?? null, arrival_notes: arrivalNotes.trim() || null,
        sections: sections.map((s) => ({ section: s.section.trim(), rows: Number(s.rows), seats_per_row: Number(s.seats_per_row), seat_type: s.seat_type })),
      });
      // when an event form was left half-done to add this venue, go back to it
      const draft = await getItem('event_form_draft').catch(() => null);
      router.replace(draft ? '/organizer/events/new' : '/organizer/venues');
    } catch (e: any) {
      const fe = e.body?.error?.fieldErrors;
      setError(fe ? Object.entries(fe).map(([k, v]) => `${k}: ${v}`).join('; ') : e.message);
    } finally { setBusy(false); }
  };

  return (
    <>
      <DashHeader title="New venue" subtitle="Describe the venue, then lay out its seating sections." />
      <Panel title="1. Venue details">
        <Input label="Venue name" placeholder="e.g. City Auditorium" value={name} onChangeText={setName} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Input label="City" value={city} onChangeText={setCity} /></View>
          <View style={{ flex: 2 }}><Input label="Address" value={address} onChangeText={setAddress} /></View>
        </View>
        <Input label="Description (optional)" value={description} onChangeText={setDescription} multiline style={{ minHeight: 80, textAlignVertical: 'top' }} />
        <ImageUploadField label="Venue photo (optional)" value={imageUrl} onChange={setImageUrl} kind="venue" />
      </Panel>

      <Panel title="Location on the map (optional)">
        <Text style={styles.muted}>Drop a pin so guests see the venue on a map and can get directions. Add a note about the gate, parking or the nearest bus stop.</Text>
        <MapPinPicker latitude={pin?.lat} longitude={pin?.lng} onChange={(lat, lng) => setPin({ lat, lng })} onClear={() => setPin(null)} />
        <Input label="Arrival notes (optional)" placeholder="e.g. Use Gate 2. Parking behind the building. Nearest bus stop: Rupnagar." value={arrivalNotes} onChangeText={setArrivalNotes} maxLength={500} multiline style={{ minHeight: 70, textAlignVertical: 'top' }} />
      </Panel>

      <Panel title="2. Seating sections">
        <Text style={styles.muted}>Each section is a block of rows. Rows are lettered A, B, C… and seats numbered from 1.</Text>
        {sections.map((s, i) => (
          <View key={i} style={styles.sec}>
            <View style={styles.secHead}>
              <View style={[styles.dot, { backgroundColor: tierColorFor(s.seat_type) }]} />
              <Text style={styles.secTitle}>Section {s.section || '?'}</Text>
              <View style={{ flex: 1 }} />
              {sections.length > 1 && <Pressable onPress={() => setSections((p) => p.filter((_, j) => j !== i))}><Icon name="trash-2" size={18} color={colors.danger} /></Pressable>}
            </View>
            <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
              <View style={styles.f}><Input label="Name" value={s.section} onChangeText={(v) => set(i, 'section', v)} /></View>
              <View style={styles.f}><Input label="Rows" keyboardType="numeric" value={s.rows} onChangeText={(v) => set(i, 'rows', v)} /></View>
              <View style={styles.f}><Input label="Seats per row" keyboardType="numeric" value={s.seats_per_row} onChangeText={(v) => set(i, 'seats_per_row', v)} /></View>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {TYPES.map((t) => <Chip key={t} label={t} active={s.seat_type === t} onPress={() => set(i, 'seat_type', t)} />)}
            </View>
          </View>
        ))}
        <View style={{ alignSelf: 'flex-start' }}>
          <Button title="Add section" icon="plus" variant="ghost" onPress={() => setSections((p) => [...p, { section: String.fromCharCode(65 + p.length), rows: '5', seats_per_row: '10', seat_type: 'REGULAR' }])} />
        </View>
        <Venue3DPreview
          compact
          venueName={name.trim() || undefined}
          sections={sections.map((s) => ({
            section: s.section.trim() || '?',
            seat_type: s.seat_type,
            rows: Math.max(0, Number(s.rows) || 0),
            seats_per_row: Math.max(0, Number(s.seats_per_row) || 0),
            seats: (Math.max(0, Number(s.rows) || 0)) * (Math.max(0, Number(s.seats_per_row) || 0)),
          }))}
        />
      </Panel>

      <Panel>
        <Text style={styles.total}>Total capacity: {total} seats</Text>
        <ErrorText>{error}</ErrorText>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Create venue" size="lg" onPress={submit} loading={busy} disabled={!valid} />
          <Button title="Cancel" variant="ghost" size="lg" onPress={() => router.back()} />
        </View>
      </Panel>
    </>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted, fontSize: 13, lineHeight: 20 },
  sec: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 14, gap: 12, backgroundColor: colors.surfaceAlt },
  secHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  secTitle: { fontWeight: '700', color: colors.text },
  dot: { width: 12, height: 12, borderRadius: 4 },
  f: { flexGrow: 1, flexBasis: 120 },
  total: { fontSize: 18, fontWeight: '700', color: colors.text },
});
