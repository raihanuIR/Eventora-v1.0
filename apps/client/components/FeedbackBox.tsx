import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Ticket } from '@eventora/shared';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { printCertificate } from '../lib/print';
import { colors, radius } from '../lib/theme';
import { Icon } from './Icon';

/** For checked-in tickets only: star rating + comment for the event, and a printable certificate of attendance. */
export function FeedbackBox({ ticket, name }: { ticket: Ticket; name?: string | null }) {
  const { user } = useAuth();
  const [rating, setRating] = useState(ticket.feedback_rating ?? 0);
  const [comment, setComment] = useState(ticket.feedback_comment ?? '');
  const [saved, setSaved] = useState(ticket.feedback_rating != null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (ticket.status !== 'USED') return null;

  const save = async () => {
    if (!rating) { setError('Tap a star to rate the event'); return; }
    setBusy(true); setError(null);
    try {
      await api.leaveFeedback(ticket.ticket_id, rating, comment.trim());
      setSaved(true);
    } catch (e: any) {
      setError(e?.message ?? 'Could not save your feedback');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.box}>
      <Text style={styles.title}>{saved ? 'Thanks for your feedback' : 'How was the event?'}</Text>
      <View style={styles.stars}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} onPress={() => { setRating(n); setSaved(false); }} accessibilityLabel={`${n} star${n === 1 ? '' : 's'}`} hitSlop={4}>
            <Icon name="star" size={26} color={n <= rating ? '#f59e0b' : colors.border} />
          </Pressable>
        ))}
      </View>
      <TextInput
        value={comment}
        onChangeText={(v) => { setComment(v); setSaved(false); }}
        placeholder="Tell the organizer what you thought (optional)"
        placeholderTextColor="#98a2b3"
        multiline
        maxLength={1000}
        style={styles.input}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.actions}>
        <Pressable onPress={save} disabled={busy || saved} style={[styles.btn, { backgroundColor: colors.primary }, (busy || saved) && { opacity: 0.55 }]}>
          <Text style={[styles.btnText, { color: '#fff' }]}>{saved ? 'Saved' : busy ? 'Saving…' : 'Send feedback'}</Text>
        </Pressable>
        {Platform.OS === 'web' && (
          <Pressable onPress={() => printCertificate(ticket, name || user?.name || '')} style={styles.btn}>
            <Icon name="award" size={13} color={colors.textSoft} />
            <Text style={styles.btnText}>Print certificate</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'stretch', gap: 8, marginTop: 8, padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceAlt },
  title: { fontSize: 13, fontWeight: '800', color: colors.text },
  stars: { flexDirection: 'row', gap: 6 },
  input: { minHeight: 56, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, backgroundColor: '#fff', padding: 10, fontSize: 13, color: colors.text, textAlignVertical: 'top' },
  error: { color: colors.danger, fontSize: 12 },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border },
  btnText: { fontSize: 12, fontWeight: '700', color: colors.textSoft },
});
