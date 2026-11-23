import React, { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { api } from '../lib/api';
import { formatDate, formatTime } from '../lib/format';
import { copyOrShare, eventUrl, shareLink } from '../lib/share';
import { colors, radius } from '../lib/theme';
import { Button, Card } from './ui';
import { useToast } from './ToastHost';

interface ShareableEvent { event_id: number; title: string; status: string; event_date?: string; start_time?: string; venue?: { name?: string } | null }

/** The text an organizer can paste into a post or message. */
export function eventCaption(e: ShareableEvent): string {
  const when = e.event_date ? `${formatDate(String(e.event_date).slice(0, 10))}${e.start_time ? ` · ${formatTime(e.start_time)}` : ''}` : '';
  return [e.title, [when, e.venue?.name].filter(Boolean).join(' at '), `Book your seat: ${eventUrl(e.event_id)}`].filter(Boolean).join('\n');
}

/** Copy / share / preview actions for one event. Pressing copy or share also ticks the "share it" checklist step. */
function useShareActions(e: ShareableEvent) {
  const toast = useToast();
  const [note, setNote] = useState<string | null>(null);
  const flash = (m: string | null) => { setNote(m); if (m) setTimeout(() => setNote(null), 2200); };
  const remember = () => { void api.markEventShared(e.event_id).catch(() => undefined); };
  return {
    note,
    copy: async () => { const r = await copyOrShare(eventUrl(e.event_id), e.title); flash(r === 'copied' ? 'Link copied' : r === 'failed' ? 'Could not copy' : null); if (r === 'copied') toast.show('Link copied', 'success'); if (r !== 'failed') remember(); },
    share: async () => { const r = await shareLink(eventUrl(e.event_id), e.title); flash(r === 'copied' ? 'Link copied' : r === 'failed' ? 'Could not share' : null); if (r !== 'failed') remember(); },
    preview: () => {
      const url = eventUrl(e.event_id);
      if (Platform.OS === 'web' && typeof window !== 'undefined') window.open(url, '_blank', 'noopener');
      else void copyOrShare(url, e.title);
    },
  };
}

/** Shown instead of a row of zeros while an event has no sales. */
export function NoSalesPanel({ event }: { event: ShareableEvent }) {
  const a = useShareActions(event);
  const published = event.status === 'PUBLISHED';
  return (
    <Card style={{ gap: 12 }}>
      <Text style={styles.title}>No sales yet</Text>
      <Text style={styles.text}>
        {published ? 'Share your event to get the first booking.' : 'Publish this event, then share it to get the first booking.'}
      </Text>
      {published ? (
        <View style={styles.actions}>
          <Button title={a.note ?? 'Copy link'} icon="link" variant="secondary" onPress={a.copy} />
          <Button title="Share" icon="share-2" variant="secondary" onPress={a.share} />
          <Button title="Preview public page" icon="external-link" variant="quiet" onPress={a.preview} />
        </View>
      ) : null}
    </Card>
  );
}

/** The public link, its QR code and a ready caption, in one place. */
export function ShareKit({ event }: { event: ShareableEvent }) {
  const a = useShareActions(event);
  const [captionNote, setCaptionNote] = useState<string | null>(null);
  if (event.status !== 'PUBLISHED') return null;
  const url = eventUrl(event.event_id);
  const caption = eventCaption(event);
  const copyCaption = async () => {
    const r = await copyOrShare(caption, event.title);
    setCaptionNote(r === 'copied' ? 'Caption copied' : null);
    setTimeout(() => setCaptionNote(null), 2200);
  };
  return (
    <Card style={{ gap: 14 }}>
      <Text style={styles.title}>Share kit</Text>
      <View style={styles.kit}>
        <View style={styles.qr}><QRCode value={url} size={128} backgroundColor="#fff" /></View>
        <View style={{ flex: 1, minWidth: 220, gap: 10 }}>
          <View style={{ gap: 4 }}>
            <Text style={styles.label}>Public link</Text>
            <Text selectable style={styles.url} numberOfLines={2}>{url}</Text>
            <View style={styles.actions}>
              <Button title={a.note ?? 'Copy link'} icon="link" size="sm" variant="secondary" onPress={a.copy} />
              <Button title="Share" icon="share-2" size="sm" variant="secondary" onPress={a.share} />
            </View>
          </View>
          <View style={{ gap: 4 }}>
            <Text style={styles.label}>Ready-made caption</Text>
            <Text selectable style={styles.caption}>{caption}</Text>
            <View style={{ alignSelf: 'flex-start' }}><Button title={captionNote ?? 'Copy caption'} icon="copy" size="sm" variant="quiet" onPress={copyCaption} /></View>
          </View>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 18, fontWeight: '700', color: colors.text },
  text: { fontSize: 15, color: colors.textSoft, lineHeight: 22 },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
  kit: { flexDirection: 'row', gap: 18, flexWrap: 'wrap', alignItems: 'flex-start' },
  qr: { padding: 10, backgroundColor: '#fff', borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  label: { fontSize: 12, fontWeight: '600', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  url: { fontSize: 14, color: colors.text },
  caption: { fontSize: 14, color: colors.textSoft, lineHeight: 21, backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: 10 },
});
