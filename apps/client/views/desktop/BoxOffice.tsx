import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { EventSeat, EventSummary } from '@eventora/shared';
import { api } from '../../lib/api';
import { dayMonth, formatMoney, formatTime } from '../../lib/format';
import { colors, desk, radius, tierColorFor } from '../../lib/theme';
import { useSeats } from '../../hooks/useSeats';
import { SeatMap } from '../../components/SeatMap';
import { Icon } from '../../components/Icon';
import { Badge, Button, Skeleton } from '../../components/ui';

type Scan = { id: number; code: string; ok: boolean; message: string; at: Date };

/**
 * Staff / Organizer Box Office & Door Desk:
 * - Left: pick an event, inspect live seat map, and calculate walk-up seat quotes.
 * - Right: fast keyboard / USB-scanner ticket check-in with live admitted/rejected log.
 */
export default function BoxOfficeView() {
  const [events, setEvents] = useState<EventSummary[] | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedSeats, setSelectedSeats] = useState<Set<number>>(new Set());

  // Door check-in state
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<Scan[]>([]);
  const seq = useRef(0);
  const inputRef = useRef<any>(null);

  useEffect(() => {
    api.events().then((e) => {
      setEvents(e);
      if (e[0]) setSelectedId(e[0].event_id);
    }).catch(() => setEvents([]));
  }, []);

  useEffect(() => { setSelectedSeats(new Set()); }, [selectedId]);

  const { seats, loading, reload } = useSeats(selectedId ?? 0);
  const activeEvent = useMemo(() => events?.find((e) => e.event_id === selectedId) ?? null, [events, selectedId]);

  const toggleSeat = useCallback((seat: EventSeat) => {
    setSelectedSeats((prev) => {
      const next = new Set(prev);
      if (next.has(seat.event_seat_id)) next.delete(seat.event_seat_id);
      else next.add(seat.event_seat_id);
      return next;
    });
  }, []);

  const quotedSeats = useMemo(() => seats.filter((s) => selectedSeats.has(s.event_seat_id)), [seats, selectedSeats]);
  const quoteTotal = quotedSeats.reduce((sum, s) => sum + Number(s.price), 0);
  const availableCount = useMemo(() => seats.filter((s) => s.status === 'AVAILABLE').length, [seats]);

  const validateCode = async () => {
    const raw = code.trim();
    if (!raw || busy) return;
    setBusy(true);
    let scan: Scan;
    try {
      await api.validateTicket(raw);
      scan = { id: ++seq.current, code: raw, ok: true, message: 'Valid ticket · Entry allowed', at: new Date() };
    } catch (e) {
      scan = { id: ++seq.current, code: raw, ok: false, message: (e as Error).message, at: new Date() };
    } finally {
      setBusy(false);
      setCode('');
      setTimeout(() => inputRef.current?.focus(), 30);
    }
    setHistory((h) => [scan, ...h].slice(0, 40));
  };

  const admitted = history.filter((h) => h.ok).length;

  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      {/* Left: Live seat map & walk-up price quote */}
      <View style={{ flex: 1, minWidth: 0, backgroundColor: desk.workspace }}>
        <View style={styles.topBar}>
          <View>
            <Text style={styles.title}>Box Office & Door Desk</Text>
            <Text style={styles.sub}>Inspect live seat availability, quote walk-up totals, and validate tickets at the gate.</Text>
          </View>
          <Button title="Refresh map" size="sm" variant="ghost" icon="refresh-cw" onPress={reload} />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.eventStrip}>
          {events == null && <Skeleton height={44} width={220} />}
          {events?.map((e) => {
            const active = e.event_id === selectedId;
            const { day, month } = dayMonth(e.event_date);
            return (
              <Pressable key={e.event_id} onPress={() => setSelectedId(e.event_id)} style={[styles.eventTab, active && styles.eventTabActive]}>
                <Text style={[styles.tabDate, active && { color: colors.primary }]}>{day} {month}</Text>
                <Text style={[styles.tabTitle, active && { color: colors.text }]} numberOfLines={1}>{e.title}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 12 }}>
          {activeEvent && (
            <View style={styles.metaRow}>
              <Badge label={activeEvent.category} tone="primary" />
              <Text style={styles.metaText}>{formatTime(activeEvent.start_time)} · {activeEvent.venue.name}</Text>
              <View style={{ flex: 1 }} />
              <Text style={styles.availText}>{availableCount} / {seats.length} seats free</Text>
            </View>
          )}
          <View style={styles.mapBox}>
            {selectedId == null || (loading && !seats.length)
              ? <Skeleton height={380} />
              : <SeatMap seats={seats} selected={selectedSeats} onToggle={toggleSeat} height={410} />}
          </View>
        </ScrollView>

        {/* Walk-up quote bar */}
        <View style={styles.quoteBar}>
          <View style={{ flex: 1, gap: 4 }}>
            {quotedSeats.length === 0 ? (
              <Text style={styles.sub}>Click available seats on the map to calculate a walk-up quote.</Text>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {quotedSeats.map((s) => (
                  <Pressable key={s.event_seat_id} onPress={() => toggleSeat(s)} style={styles.seatChip}>
                    <View style={[styles.dot, { backgroundColor: tierColorFor(s.seat_type) }]} />
                    <Text style={styles.chipText}>{s.section} {s.row_label}{s.seat_number}</Text>
                    <Text style={styles.chipPrice}>{formatMoney(s.price)}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </View>
          {quotedSeats.length > 0 && <Button title="Clear" size="sm" variant="ghost" onPress={() => setSelectedSeats(new Set())} />}
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.quoteLabel}>{quotedSeats.length} {quotedSeats.length === 1 ? 'seat' : 'seats'}</Text>
            <Text style={styles.quoteTotal}>{formatMoney(quoteTotal)}</Text>
          </View>
        </View>
      </View>

      {/* Right: Fast gate check-in */}
      <View style={styles.gate}>
        <View style={styles.gateHead}>
          <Text style={styles.gateTitle}>Gate check-in</Text>
          <Text style={styles.sub}>USB scanner or type code + Enter</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
            <TextInput
              ref={inputRef}
              value={code}
              onChangeText={setCode}
              onSubmitEditing={validateCode}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="Scan or paste ticket QR…"
              placeholderTextColor="#98a2b3"
              style={styles.scanInput}
            />
            <Button title="Check" size="sm" onPress={validateCode} loading={busy} disabled={!code.trim()} />
          </View>
          <View style={styles.counters}>
            <View style={[styles.counter, { backgroundColor: colors.successSoft }]}>
              <Text style={[styles.counterNum, { color: colors.success }]}>{admitted}</Text>
              <Text style={styles.counterLabel}>Admitted</Text>
            </View>
            <View style={[styles.counter, { backgroundColor: colors.dangerSoft }]}>
              <Text style={[styles.counterNum, { color: colors.danger }]}>{history.length - admitted}</Text>
              <Text style={styles.counterLabel}>Rejected</Text>
            </View>
          </View>
        </View>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 8 }}>
          {history.length === 0 && (
            <Text style={styles.emptyLog}>Scans from this session will appear here.</Text>
          )}
          {history.map((h) => (
            <View key={h.id} style={[styles.logRow, { borderLeftColor: h.ok ? colors.success : colors.danger }]}>
              <Icon name={h.ok ? 'check-circle' : 'x-circle'} size={16} color={h.ok ? colors.success : colors.danger} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.logMsg} numberOfLines={1}>{h.message}</Text>
                <Text style={styles.logCode} numberOfLines={1}>{h.code} · {h.at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</Text>
              </View>
            </View>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 14, backgroundColor: desk.pane, borderBottomWidth: 1, borderBottomColor: desk.line },
  title: { fontSize: 16, fontWeight: '800', color: colors.text },
  sub: { fontSize: 12, color: colors.muted, marginTop: 1 },
  eventStrip: { paddingHorizontal: 16, paddingVertical: 10, gap: 8, backgroundColor: desk.pane, borderBottomWidth: 1, borderBottomColor: desk.line },
  eventTab: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.sm, borderWidth: 1, borderColor: desk.line, backgroundColor: desk.workspace, maxWidth: 210 },
  eventTabActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  tabDate: { fontSize: 10, fontWeight: '800', color: colors.muted, textTransform: 'uppercase' },
  tabTitle: { fontSize: 13, fontWeight: '700', color: colors.textSoft },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  metaText: { fontSize: 12, color: colors.muted },
  availText: { fontSize: 12, fontWeight: '700', color: colors.text },
  mapBox: { backgroundColor: desk.pane, borderWidth: 1, borderColor: desk.line, borderRadius: radius.lg, padding: 14 },
  quoteBar: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 12, backgroundColor: desk.pane, borderTopWidth: 1, borderTopColor: desk.line },
  seatChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8, backgroundColor: desk.workspace, borderWidth: 1, borderColor: desk.line },
  dot: { width: 8, height: 8, borderRadius: 3 },
  chipText: { fontSize: 12, fontWeight: '700', color: colors.text },
  chipPrice: { fontSize: 11, color: colors.muted },
  quoteLabel: { fontSize: 11, color: colors.muted, fontWeight: '600' },
  quoteTotal: { fontSize: 20, fontWeight: '800', color: colors.text },

  gate: { width: 340, backgroundColor: desk.pane, borderLeftWidth: 1, borderLeftColor: desk.line },
  gateHead: { padding: 16, gap: 6, borderBottomWidth: 1, borderBottomColor: desk.line },
  gateTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  scanInput: { flex: 1, height: 34, borderRadius: radius.sm, borderWidth: 1, borderColor: desk.line, backgroundColor: desk.workspace, paddingHorizontal: 10, fontSize: 13, color: colors.text, ...({ outlineStyle: 'none' } as any) },
  counters: { flexDirection: 'row', gap: 8, marginTop: 6 },
  counter: { flex: 1, borderRadius: radius.sm, paddingVertical: 8, paddingHorizontal: 10, alignItems: 'center' },
  counterNum: { fontSize: 18, fontWeight: '800' },
  counterLabel: { fontSize: 11, fontWeight: '700', color: colors.muted },
  emptyLog: { padding: 24, textAlign: 'center', fontSize: 12, color: colors.muted },
  logRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, backgroundColor: desk.workspace, borderRadius: radius.sm, borderLeftWidth: 3 },
  logMsg: { fontSize: 12, fontWeight: '700', color: colors.text },
  logCode: { fontSize: 11, color: colors.muted, marginTop: 1 },
});
