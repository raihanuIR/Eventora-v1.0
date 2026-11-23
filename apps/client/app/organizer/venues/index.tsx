import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { colors, radius } from '../../../lib/theme';
import { ImageUploadField } from '../../../components/ImageUploadField';
import { Cover } from '../../../components/Cover';
import { DashHeader } from '../../../components/Dashboard';
import { Icon } from '../../../components/Icon';
import { MapPinPicker } from '../../../components/MapPinPicker';
import { Badge, Button, EmptyState, ErrorText, Input, Skeleton, SuccessText } from '../../../components/ui';

export default function OrganizerVenues() {
  const router = useRouter();
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const [venues, setVenues] = useState<any[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [arrivalNotes, setArrivalNotes] = useState('');
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.organizerVenues().then(setVenues).catch((e) => { setError(e.message); setVenues([]); });
  }, []);
  useEffect(load, [load]);

  const startEdit = (v: any) => {
    setEditing(v.venue_id);
    setName(v.name ?? '');
    setCity(v.city ?? '');
    setAddress(v.address ?? '');
    setDescription(v.description ?? '');
    setImageUrl(v.image_url ?? '');
    setArrivalNotes(v.arrival_notes ?? '');
    setPin(typeof v.latitude === 'number' && typeof v.longitude === 'number' ? { lat: v.latitude, lng: v.longitude } : null);
    setError(null);
    setSaved(null);
  };

  const saveEdit = async () => {
    if (editing == null) return;
    setBusy(true); setError(null); setSaved(null);
    try {
      await api.updateVenue(editing, {
        name: name.trim(),
        city: city.trim(),
        address: address.trim(),
        description: description.trim() || null,
        image_url: imageUrl.trim() || null,
        latitude: pin?.lat ?? null,
        longitude: pin?.lng ?? null,
        arrival_notes: arrivalNotes.trim() || null,
      });
      setEditing(null);
      setSaved('Venue updated.');
      load();
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <>
      <DashHeader
        title="Venues"
        subtitle={isAdmin ? 'Manage platform and organizer venues.' : 'Use platform venues or create and edit your own.'}
        action={
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Button title="Refresh" size="sm" variant="ghost" icon="refresh-cw" onPress={load} />
            <Button title="New venue" icon="plus" onPress={() => router.push('/organizer/venues/new')} />
          </View>
        }
      />
      <ErrorText>{error}</ErrorText>
      <SuccessText>{saved}</SuccessText>
      {venues == null && <Skeleton height={96} />}
      {venues?.length === 0 && !error && <EmptyState icon="map-pin" title="No venues yet" text="Create a venue and define its seating sections." action={<Button title="Create venue" onPress={() => router.push('/organizer/venues/new')} />} />}
      <View style={{ gap: 12 }}>
        {venues?.map((v) => {
          const canEdit = Boolean(v.can_edit ?? (isAdmin || v.created_by === user?.user_id));
          const ownerBadge =
            v.owner_role === 'ADMIN'
              ? { label: 'Platform venue', tone: 'neutral' as const }
              : v.created_by === user?.user_id
                ? { label: 'Your venue', tone: 'primary' as const }
                : v.owner_name
                  ? { label: `By ${v.owner_name}`, tone: 'neutral' as const }
                  : null;
          return (
          <View key={v.venue_id} style={styles.card}>
            <View style={styles.row}>
              <Cover category="Other" imageUrl={v.image_url} seed={v.venue_id} height={84} style={{ width: 84, borderRadius: radius.md }} />
              <View style={{ flex: 1, gap: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Text style={styles.name}>{v.name}</Text>
                  {ownerBadge && <Badge label={ownerBadge.label} tone={ownerBadge.tone} />}
                </View>
                <View style={styles.line}><Icon name="map-pin" size={13} color={colors.muted} /><Text style={styles.muted}>{[v.address, v.city].filter(Boolean).join(', ')}</Text></View>
                <View style={styles.line}><Icon name="users" size={13} color={colors.muted} /><Text style={styles.muted}>{v.capacity} seats</Text></View>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {canEdit && (
                  <Button title={editing === v.venue_id ? 'Close' : 'Edit'} size="sm" variant="secondary" onPress={() => (editing === v.venue_id ? setEditing(null) : startEdit(v))} />
                )}
                <Button title="View" size="sm" variant="ghost" onPress={() => router.push(`/venues/${v.venue_id}`)} />
              </View>
            </View>
            {canEdit && editing === v.venue_id && (
              <View style={styles.editBox}>
                <Input label="Venue name" value={name} onChangeText={setName} />
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}><Input label="City" value={city} onChangeText={setCity} /></View>
                  <View style={{ flex: 2 }}><Input label="Address" value={address} onChangeText={setAddress} /></View>
                </View>
                <Input label="Description" value={description} onChangeText={setDescription} multiline style={{ minHeight: 70, textAlignVertical: 'top' }} />
                <ImageUploadField label="Venue photo" value={imageUrl} onChange={setImageUrl} kind="venue" />
                <MapPinPicker latitude={pin?.lat} longitude={pin?.lng} onChange={(lat, lng) => setPin({ lat, lng })} onClear={() => setPin(null)} height={240} />
                <Input label="Arrival notes (optional)" value={arrivalNotes} onChangeText={setArrivalNotes} maxLength={500} multiline style={{ minHeight: 60, textAlignVertical: 'top' }} />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button title="Save changes" size="sm" loading={busy} disabled={!name.trim()} onPress={saveEdit} />
                  <Button title="Cancel" size="sm" variant="ghost" onPress={() => setEditing(null)} />
                </View>
              </View>
            )}
          </View>
          );
        })}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 12, borderWidth: 1, borderColor: colors.border, gap: 12 },
  row: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  editBox: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, gap: 10 },
  name: { fontSize: 16, fontWeight: '600', color: colors.text },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  muted: { fontSize: 13, color: colors.muted },
});
