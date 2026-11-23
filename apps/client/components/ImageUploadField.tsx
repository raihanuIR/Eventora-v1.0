import React, { useRef, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '../lib/api';
import { pickPhoneImage, shrinkFile } from '../lib/imageUpload';
import { colors, radius } from '../lib/theme';
import { Icon } from './Icon';
import { Button, Input } from './ui';

/**
 * Upload a cover or photo: drag and drop or click on the web and desktop apps, the gallery on a phone. The picture is
 * shrunk first, uploaded through the server, and the resulting https address is what gets saved. "Or paste a link"
 * stays available for anyone who already hosts the image.
 */
export function ImageUploadField({ label, value, onChange, kind = 'cover', error }: {
  label: string; value: string; onChange: (url: string) => void; kind?: 'cover' | 'venue'; error?: string | null;
}) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [warn, setWarn] = useState<string | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const input = useRef<any>(null);

  const upload = async (dataUrl: string) => {
    setBusy(true); setProblem(null);
    try {
      const { url } = await api.uploadImage(dataUrl, kind);
      onChange(url);
    } catch (e) {
      setProblem((e as Error).message || 'Upload failed');
    } finally { setBusy(false); }
  };

  const handleFile = async (file?: File | null) => {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/i.test(file.type)) { setProblem('Choose a PNG, JPG or WebP picture'); return; }
    setBusy(true); setProblem(null); setWarn(null);
    try {
      // a gentle check (never blocks): small or oddly shaped pictures look soft or get cropped on the event card
      if (typeof createImageBitmap === 'function') {
        const bmp = await createImageBitmap(file).catch(() => null);
        if (bmp) {
          const off = Math.abs(bmp.width / bmp.height - 16 / 9) > 0.35;
          if (bmp.width < 1200) setWarn('This picture is small and may look soft. Best at 1600 x 900.');
          else if (off) setWarn('This picture is not widescreen, so the edges will be cropped on the event card.');
          bmp.close?.();
        }
      }
      await upload(await shrinkFile(file));
    } catch (e) { setProblem((e as Error).message); setBusy(false); }
  };

  const pickOnPhone = async () => {
    setBusy(true); setProblem(null);
    try {
      const data = await pickPhoneImage();
      setBusy(false);
      if (data) await upload(data);
    } catch (e) { setProblem((e as Error).message); setBusy(false); }
  };

  const web = Platform.OS === 'web';
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.label}>{label}</Text>
      {React.createElement(
        (web ? 'div' : View) as any,
        (web ? {
          onDragOver: (e: any) => { e.preventDefault(); setOver(true); },
          onDragLeave: () => setOver(false),
          onDrop: (e: any) => { e.preventDefault(); setOver(false); void handleFile(e.dataTransfer?.files?.[0]); },
          style: { display: 'flex' },
        } : undefined) as any,
        <View style={[styles.zone, over && { borderColor: colors.primary, backgroundColor: colors.primarySoft }, !!error && { borderColor: colors.danger }]}>
          {value ? <Image source={{ uri: value }} style={styles.preview} resizeMode="cover" accessibilityLabel="Selected picture" /> : (
            <View style={styles.empty}>
              <Icon name="image" size={28} color={colors.muted} />
              <Text style={styles.hint}>{web ? 'Drag a picture here, or choose one' : 'Choose a picture from your gallery'}</Text>
            </View>
          )}
          <View style={styles.actions}>
            <Button title={busy ? 'Uploading…' : value ? 'Replace picture' : 'Choose picture'} icon="upload" size="sm" variant="secondary" disabled={busy} onPress={() => (web ? input.current?.click() : pickOnPhone())} />
            {value ? <Button title="Remove" size="sm" variant="quiet" disabled={busy} onPress={() => onChange('')} /> : null}
          </View>
        </View>,
      )}
      {web && React.createElement('input', { ref: input, type: 'file', accept: 'image/png,image/jpeg,image/webp', style: { display: 'none' }, onChange: (e: any) => { void handleFile(e.target.files?.[0]); e.target.value = ''; } })}
      <Text style={styles.sub}>Best at 1600 x 900 (16:9). PNG, JPG or WebP, up to 2 MB.</Text>
      {warn ? <Text style={styles.warn}>{warn}</Text> : null}
      {problem ? <Text style={styles.error}>{problem}</Text> : null}
      {error && !problem ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable onPress={() => setLinkOpen((o) => !o)} accessibilityRole="button" hitSlop={6}>
        <Text style={styles.link}>{linkOpen ? 'Hide link field' : 'Or paste a link to a picture'}</Text>
      </Pressable>
      {linkOpen ? <Input placeholder="https://…" value={value} onChangeText={onChange} autoCapitalize="none" autoCorrect={false} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.textSoft, fontWeight: '500', fontSize: 13 },
  zone: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.border, borderRadius: radius.lg, padding: 12, gap: 10, backgroundColor: colors.surface, flex: 1 },
  preview: { width: '100%', aspectRatio: 16 / 9, borderRadius: radius.md, backgroundColor: colors.surfaceAlt },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 22 },
  hint: { color: colors.muted, fontSize: 13, textAlign: 'center' },
  actions: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' },
  sub: { color: colors.muted, fontSize: 12 },
  warn: { color: colors.warning, fontSize: 12 },
  error: { color: colors.danger, fontSize: 12 },
  link: { color: colors.primary, fontSize: 13, fontWeight: '600' },
});
