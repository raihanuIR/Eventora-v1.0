import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '../../../lib/api';
import { CATEGORIES, colors, radius } from '../../../lib/theme';
import { useBreakpoint } from '../../../hooks/useBreakpoint';
import { DashHeader, Panel } from '../../../components/Dashboard';
import { Icon } from '../../../components/Icon';
import { Button, Chip, EmptyState, ErrorText, Input } from '../../../components/ui';

export default function NewEvent() {
  const router = useRouter();
  const { isPhone } = useBreakpoint();
  const [venues, setVenues] = useState<any[] | null>(null);
  const [venueId, setVenueId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>('Concert');
  const [imageUrl, setImageUrl] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('18:00');
  const [types, setTypes] = useState<string[]>([]);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [publish, setPublish] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.organizerVenues().then((v) => { setVenues(v); if (v[0]) setVenueId(v[0].venue_id); }).catch((e) => { setError(e.message); setVenues([]); }); }, []);

  // seat types come from the chosen venue, so the organizer only sets prices that apply
  useEffect(() => {
    if (venueId == null) return;
    api.venue(venueId).then((v) => {
      const t = [...new Set(v.sections.map((s) => s.seat_type))];
      setTypes(t);
      setPrices((p) => Object.fromEntries(t.map((x) => [x, p[x] ?? ''])));
    }).catch(() => {});
  }, [venueId]);

  const submit = async () => {
    if (venueId == null) return;
    setBusy(true); setError(null);
    try {
      const ev = await api.createEvent({
        venue_id: venueId, title, description, event_date: date, start_time: time, publish, category,
        image_url: imageUrl.trim() || null,
        prices: Object.fromEntries(Object.entries(prices).map(([k, v]) => [k, Number(v)])),
      });
      router.replace(`/organizer/events/${ev.event_id}`);
    } catch (e: any) {
      const fe = e.body?.error?.fieldErrors;
      setError(fe ? Object.entries(fe).map(([k, v]) => `${k}: ${v}`).join('; ') : e.message);
    } finally { setBusy(false); }
  };

  if (venues && venues.length === 0) {
    return <EmptyState icon="map-pin" title="Create a venue first" text="Events need a venue with a seat layout." action={<Button title="Create a venue" onPress={() => router.push('/organizer/venues/new')} />} />;
  }
  const ready = title.trim() && /^\d{4}-\d{2}-\d{2}$/.test(date) && /^\d{2}:\d{2}$/.test(time) && venueId != null && types.every((t) => prices[t] !== '' && Number(prices[t]) >= 0);

  return (
    <>
      <DashHeader title="New event" subtitle="Add the details, then set a price for each seat type." />
      <Panel title="1. Details">
        <Input label="Title" placeholder="Event title" value={title} onChangeText={setTitle} />
        <Input label="Description" placeholder="What is this event about?" value={description} onChangeText={setDescription} multiline numberOfLines={4} style={{ minHeight: 90, textAlignVertical: 'top' }} />
        <Text style={styles.label}>Category</Text>
        <View style={styles.row}>{CATEGORIES.map((c) => <Chip key={c} label={c} active={category === c} onPress={() => setCategory(c)} />)}</View>
        <Input label="Cover image URL (optional)" icon="image" placeholder="https://..." value={imageUrl} onChangeText={setImageUrl} autoCapitalize="none" />
      </Panel>

      <Panel title="2. Date and venue">
        <View style={[styles.row, isPhone && { flexDirection: 'column' }]}>
          <View style={{ flex: 1 }}><Input label="Date" icon="calendar" placeholder="YYYY-MM-DD" value={date} onChangeText={setDate} /></View>
          <View style={{ flex: 1 }}><Input label="Start time" icon="clock" placeholder="HH:MM (24h)" value={time} onChangeText={setTime} /></View>
        </View>
        <Text style={styles.label}>Venue</Text>
        <View style={{ gap: 8 }}>
          {venues?.map((v) => (
            <Pressable key={v.venue_id} onPress={() => setVenueId(v.venue_id)} style={[styles.venue, venueId === v.venue_id && { borderColor: colors.primary, backgroundColor: colors.primarySoft }]}>
              <Icon name="map-pin" size={18} color={venueId === v.venue_id ? colors.primary : colors.muted} />
              <View style={{ flex: 1 }}>
                <Text style={styles.venueName}>{v.name}</Text>
                <Text style={styles.muted}>{v.city} · {v.capacity} seats</Text>
              </View>
              {venueId === v.venue_id && <Icon name="check-circle" size={20} color={colors.primary} />}
            </Pressable>
          ))}
        </View>
      </Panel>

      <Panel title="3. Prices">
        {types.length === 0 ? <Text style={styles.muted}>Choose a venue to set prices.</Text> : types.map((t) => (
          <Input key={t} label={`${t} seat price (৳)`} keyboardType="numeric" placeholder="e.g. 500" value={prices[t] ?? ''} onChangeText={(x) => setPrices((p) => ({ ...p, [t]: x }))} />
        ))}
      </Panel>

      <Panel title="4. Publish">
        <Pressable onPress={() => setPublish(!publish)} style={styles.toggle}>
          <View style={[styles.box, publish && { backgroundColor: colors.primary, borderColor: colors.primary }]}>{publish && <Icon name="check" size={13} color="#fff" />}</View>
          <View style={{ flex: 1 }}>
            <Text style={styles.venueName}>Publish immediately</Text>
            <Text style={styles.muted}>Off saves it as a draft that only you can see.</Text>
          </View>
        </Pressable>
        <ErrorText>{error}</ErrorText>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title={publish ? 'Create and publish' : 'Save draft'} size="lg" onPress={submit} loading={busy} disabled={!ready} />
          <Button title="Cancel" variant="ghost" size="lg" onPress={() => router.back()} />
        </View>
      </Panel>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  label: { color: colors.textSoft, fontWeight: '600', fontSize: 13 },
  muted: { color: colors.muted, fontSize: 13 },
  venue: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  venueName: { fontWeight: '800', color: colors.text },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
});
