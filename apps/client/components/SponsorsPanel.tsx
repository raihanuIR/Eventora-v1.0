import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import type { Sponsor } from '@eventora/shared';
import { api } from '../lib/api';
import { colors } from '../lib/theme';
import { Panel } from './Dashboard';
import { SponsorStrip } from './SponsorStrip';
import { Badge, Button, Chip, ErrorText, Input } from './ui';

const TIERS = ['TITLE', 'GOLD', 'SILVER', 'BRONZE', 'PARTNER'] as const;
const MAX_BYTES = 1_500_000;

/** Reads a picked File as a base64 data URL (web only). */
function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => reject(new Error('Could not read that file'));
    fr.readAsDataURL(file);
  });
}

/**
 * Phone: pick a photo from the gallery and shrink it before upload (logos are small; a 12 MP photo would blow the limit).
 * Returns a PNG data URL, or null if the picker was dismissed. The picker modules are native, so they are required lazily.
 */
async function pickLogoOnPhone(): Promise<string | null> {
  const ImagePicker = require('expo-image-picker');
  const Manipulator = require('expo-image-manipulator');
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  if (r.canceled || !r.assets?.length) return null;
  const a = r.assets[0];
  const actions = a.width && a.width > 600 ? [{ resize: { width: 600 } }] : [];
  const out = await Manipulator.manipulateAsync(a.uri, actions, { format: Manipulator.SaveFormat.PNG, base64: true });
  if (!out.base64) throw new Error('Could not read that image');
  return `data:image/png;base64,${out.base64}`;
}

/** Organizer panel: add, edit and remove the sponsors shown on the event page and printed on tickets. */
export function SponsorsPanel({ eventId }: { eventId: number }) {
  const [list, setList] = useState<Sponsor[]>([]);
  const [uploadEnabled, setUploadEnabled] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<number | null>(null); // sponsor_id, or null = adding
  const [name, setName] = useState('');
  const [tier, setTier] = useState<(typeof TIERS)[number]>('PARTNER');
  const [logo, setLogo] = useState('');
  const [link, setLink] = useState('');
  const fileRef = useRef<any>(null);

  const load = useCallback(() => {
    api.sponsors(eventId).then((d) => { setList(d.sponsors); setUploadEnabled(d.upload_enabled); }).catch((e) => setError(e.message));
  }, [eventId]);
  useEffect(load, [load]);

  const reset = () => { setEditing(null); setName(''); setTier('PARTNER'); setLogo(''); setLink(''); };

  const save = async () => {
    setError(null);
    if (!name.trim()) { setError('Enter the sponsor name'); return; }
    setBusy(true);
    try {
      const body = { name: name.trim(), tier, logo_url: logo.trim(), link_url: link.trim() };
      if (editing) await api.updateSponsor(eventId, editing, body);
      else await api.addSponsor(eventId, body);
      reset();
      load();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  const remove = async (s: Sponsor) => {
    setError(null);
    try { await api.deleteSponsor(eventId, s.sponsor_id); if (editing === s.sponsor_id) reset(); load(); } catch (e) { setError((e as Error).message); }
  };

  const edit = (s: Sponsor) => {
    setEditing(s.sponsor_id); setName(s.name); setTier(s.tier); setLogo(s.logo_url ?? ''); setLink(s.link_url ?? '');
  };

  const pickOnPhone = async () => {
    setError(null);
    setBusy(true);
    try {
      const data = await pickLogoOnPhone();
      if (data) setLogo((await api.uploadSponsorLogo(data)).url);
    } catch (e) {
      setError((e as Error).message || 'Could not upload that image');
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (ev: any) => {
    const file: File | undefined = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    setError(null);
    if (file.size > MAX_BYTES) { setError('Logo is too large (max 1.5 MB)'); return; }
    setBusy(true);
    try {
      const { url } = await api.uploadSponsorLogo(await readFile(file));
      setLogo(url);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  const canPick = uploadEnabled;

  return (
    <Panel title="Sponsors">
      {list.length ? (
        <View style={{ gap: 8 }}>
          {list.map((s) => (
            <View key={s.sponsor_id} style={styles.row}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.name} numberOfLines={1}>{s.name}</Text>
                <Text style={styles.sub} numberOfLines={1}>{s.link_url ?? 'No link'}</Text>
              </View>
              <Badge label={s.tier} tone="primary" />
              <Button title="Edit" size="sm" variant="ghost" onPress={() => edit(s)} />
              <Button title="Remove" size="sm" variant="ghost" onPress={() => remove(s)} />
            </View>
          ))}
          <Text style={styles.sub}>Preview</Text>
          <SponsorStrip sponsors={list} />
        </View>
      ) : (
        <Text style={styles.sub}>No sponsors yet. They appear on the event page and at the foot of printed tickets.</Text>
      )}

      <View style={styles.form}>
        <Text style={styles.name}>{editing ? 'Edit sponsor' : 'Add a sponsor'}</Text>
        <Input label="Name" value={name} onChangeText={setName} maxLength={80} />
        <View style={{ gap: 6 }}>
          <Text style={styles.sub}>Tier</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {TIERS.map((t) => <Chip key={t} label={t} active={tier === t} onPress={() => setTier(t)} />)}
          </View>
        </View>
        <Input label="Logo link (https)" value={logo} onChangeText={setLogo} placeholder="https://…" autoCapitalize="none" />
        {canPick && (
          <View style={{ alignSelf: 'flex-start' }}>
            <Button title={busy ? 'Uploading…' : 'Upload a logo instead'} size="sm" variant="secondary" disabled={busy} onPress={() => (Platform.OS === 'web' ? fileRef.current?.click() : pickOnPhone())} />
            {/* the web file picker; RN has no picker without a native rebuild */}
            {Platform.OS === 'web' && React.createElement('input', { ref: fileRef, type: 'file', accept: 'image/png,image/jpeg,image/webp', onChange: onFile, style: { display: 'none' } })}
          </View>
        )}
        <Input label="Website (optional)" value={link} onChangeText={setLink} placeholder="https://…" autoCapitalize="none" />
        <ErrorText>{error}</ErrorText>
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          <Button title={editing ? 'Save sponsor' : 'Add sponsor'} disabled={busy} onPress={save} />
          {editing ? <Button title="Cancel" variant="ghost" onPress={reset} /> : null}
        </View>
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 10 },
  name: { fontWeight: '700', color: colors.text, fontSize: 14 },
  sub: { color: colors.muted, fontSize: 12 },
  form: { gap: 12, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 14 },
});
