import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Ticket } from '@eventora/shared';
import { api } from '../lib/api';
import { colors, radius } from '../lib/theme';
import { Icon } from './Icon';

/** Shows the name printed on a ticket's badge, with a small inline editor for valid tickets. */
export function TicketNameEditor({ ticket, name, onSaved }: { ticket: Ticket; name: string | null | undefined; onSaved: (name: string | null) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editable = ticket.status === 'VALID';

  if (!editable && !name) return null;

  const save = async () => {
    setBusy(true); setError(null);
    try {
      const r = await api.updateTicketName(ticket.ticket_id, draft);
      onSaved(r.attendee_name);
      setEditing(false);
    } catch (e: any) {
      setError(e?.message ?? 'Could not save the name');
    } finally {
      setBusy(false);
    }
  };

  if (editing) {
    return (
      <View style={{ gap: 6, alignSelf: 'stretch' }}>
        <View style={styles.editRow}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Name on the badge"
            placeholderTextColor="#98a2b3"
            autoCapitalize="words"
            maxLength={80}
            autoFocus
            style={styles.input}
            onSubmitEditing={save}
          />
          <Pressable onPress={save} disabled={busy} style={[styles.iconBtn, { backgroundColor: colors.primary }]} accessibilityLabel="Save name">
            <Icon name="check" size={16} color="#fff" />
          </Pressable>
          <Pressable onPress={() => setEditing(false)} style={styles.iconBtn} accessibilityLabel="Cancel">
            <Icon name="x" size={16} color={colors.textSoft} />
          </Pressable>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
    );
  }

  return (
    <View style={styles.row}>
      <Icon name="user" size={14} color={colors.muted} />
      <Text style={[styles.name, !name && { color: colors.muted, fontWeight: '500' }]} numberOfLines={1}>{name || 'Add a name for the badge'}</Text>
      {editable ? (
        <Pressable onPress={() => { setDraft(name ?? ''); setEditing(true); }} hitSlop={8} accessibilityLabel="Edit name">
          <Icon name="edit-2" size={14} color={colors.primary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 4 },
  name: { flexShrink: 1, fontSize: 13, fontWeight: '700', color: colors.text },
  editRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  input: { flex: 1, minWidth: 0, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 7, fontSize: 14, color: colors.text, backgroundColor: colors.surface },
  iconBtn: { width: 32, height: 32, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  error: { color: colors.danger, fontSize: 12 },
});
