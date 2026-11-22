import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Booking } from '@eventora/shared';
import { api } from '../lib/api';
import { colors } from '../lib/theme';
import { Card, Input } from './ui';

/** Names for the order's seats while checking out. The first seat defaults to the account holder. */
export function useAttendeeNames(booking: Booking | null, defaultFirst?: string) {
  const [names, setNames] = useState<Record<number, string>>({});
  const loadedFor = useRef<number | null>(null);

  useEffect(() => {
    if (!booking || loadedFor.current === booking.booking_id) return;
    loadedFor.current = booking.booking_id;
    const init: Record<number, string> = {};
    (booking.seats ?? []).forEach((s, i) => { init[s.event_seat_id] = s.attendee_name ?? (i === 0 ? defaultFirst ?? '' : ''); });
    setNames(init);
  }, [booking, defaultFirst]);

  return {
    names,
    setName: (seatId: number, value: string) => setNames((p) => ({ ...p, [seatId]: value })),
    /** Save to the server (call right before paying). */
    save: async () => {
      if (!booking?.seats?.length) return;
      await api.setAttendees(booking.booking_id, booking.seats.map((s) => ({ event_seat_id: s.event_seat_id, name: names[s.event_seat_id] ?? '' })));
    },
  };
}

export function AttendeeFields({ booking, state }: { booking: Booking; state: ReturnType<typeof useAttendeeNames> }) {
  const seats = booking.seats ?? [];
  if (seats.length === 0) return null;
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ gap: 2 }}>
        <Text style={styles.h2}>Who is attending?</Text>
        <Text style={styles.muted}>Printed on each ticket badge. Optional, and you can change it later in My tickets.</Text>
      </View>
      {seats.map((s) => (
        <Input
          key={s.event_seat_id}
          label={`${s.section} · Row ${s.row_label} · Seat ${s.seat_number}`}
          icon="user"
          value={state.names[s.event_seat_id] ?? ''}
          onChangeText={(v) => state.setName(s.event_seat_id, v)}
          placeholder="Full name"
          autoCapitalize="words"
          maxLength={80}
        />
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  h2: { fontSize: 18, fontWeight: '800', color: colors.text },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
});
