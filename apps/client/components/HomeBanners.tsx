import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Booking, Ticket } from '@eventora/shared';
import { formatDate, formatTime, seatLabel } from '../lib/format';
import { colors, radius } from '../lib/theme';
import { Icon } from './Icon';
import { Button } from './ui';

export function PendingHoldBanner({
  booking,
  onPress,
  compact = false,
}: {
  booking: Booking;
  onPress: () => void;
  compact?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed, hovered }: any) => [
        styles.card,
        styles.pending,
        hovered && { borderColor: colors.warning },
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.icon, { backgroundColor: '#fff' }]}>
        <Icon name="clock" size={18} color={colors.warning} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.kicker}>ACTIVE SEAT HOLD</Text>
        <Text style={styles.title} numberOfLines={1}>{booking.event_title}</Text>
        <Text style={styles.pendingSub} numberOfLines={1}>Complete checkout before your 10-minute hold expires.</Text>
      </View>
      {compact ? (
        <Icon name="chevron-right" size={18} color={colors.warning} />
      ) : (
        <Button title="Finish booking" size="sm" onPress={onPress} />
      )}
    </Pressable>
  );
}

export function NextTicketBanner({
  ticket,
  onPress,
  compact = false,
}: {
  ticket: Ticket;
  onPress: () => void;
  compact?: boolean;
}) {
  const seat = seatLabel({
    section: ticket.section ?? '',
    row_label: ticket.row_label ?? '',
    seat_number: ticket.seat_number ?? 0,
  });
  const when = ticket.event_date ? `${formatDate(ticket.event_date)} · ${formatTime(ticket.start_time)}` : '';

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed, hovered }: any) => [
        styles.card,
        hovered && { borderColor: colors.primary },
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.icon, { backgroundColor: colors.primarySoft }]}>
        <Icon name="tag" size={18} color={colors.primary} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.kicker}>NEXT UPCOMING TICKET</Text>
        <Text style={styles.title} numberOfLines={1}>{ticket.event_title}</Text>
        <Text style={styles.sub} numberOfLines={1}>
          {when ? `${when} · ` : ''}{seat}
        </Text>
      </View>
      {compact ? (
        <Icon name="chevron-right" size={18} color={colors.primary} />
      ) : (
        <Button title="Open QR" size="sm" variant="secondary" onPress={onPress} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: 280,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
  },
  pending: {
    backgroundColor: colors.warningSoft,
    borderColor: '#fde68a',
  },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  kicker: { fontSize: 10, fontWeight: '600', letterSpacing: 0.8, color: colors.muted },
  title: { fontSize: 15, fontWeight: '700', color: colors.text, marginTop: 1 },
  sub: { fontSize: 12, color: colors.muted, marginTop: 1 },
  pendingSub: { fontSize: 12, color: colors.warning, marginTop: 1 },
});
