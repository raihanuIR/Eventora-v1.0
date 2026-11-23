import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import QRCode from 'react-native-qrcode-svg';
import { MAX_SEATS_PER_BOOKING, type EventSeat, type EventSummary, type Ticket } from '@eventora/shared';
import { api } from '../../lib/api';
import { dayMonth, formatDate, formatMoney, formatTime, seatLabel } from '../../lib/format';
import { printBadges, printCounterTicket, printCounterTickets, printCustomerTicket, type TicketCustomerInfo } from '../../lib/print';
import { categoryLook, colors, desk, radius, tierColorFor } from '../../lib/theme';
import { useSeats } from '../../hooks/useSeats';
import { SeatMap } from '../../components/SeatMap';
import { BrandMark } from '../../components/Brand';
import { Icon } from '../../components/Icon';
import { Badge, Button, ErrorText, Input, Segmented, Skeleton } from '../../components/ui';

/**
 * Staff / Organizer Box Office Counter POS:
 * - Left: compact event strip + live SeatMap to pick walk-up seats.
 * - Right: Customer details form (name, email, phone, payment method) -> direct sale -> exact visual ticket preview & 80mm counter print.
 */
type LookupTicket = Ticket & { customer_name?: string; customer_email?: string; customer_phone?: string };

export default function BoxOfficeView() {
  const [events, setEvents] = useState<EventSummary[] | null>(null);
  const [shift, setShift] = useState<{ cash_total: number; card_total: number; orders_count: number; tickets_sold: number } | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedSeats, setSelectedSeats] = useState<Set<number>>(new Set());
  const [paneTab, setPaneTab] = useState<'sell' | 'lookup'>('sell');

  // Ticket lookup / reprint state
  const [lookupQ, setLookupQ] = useState('');
  const [lookupList, setLookupList] = useState<LookupTicket[] | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  // Customer & payment form
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [method, setMethod] = useState<'CASH' | 'CARD'>('CASH');
  const [badgeNames, setBadgeNames] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false); // "3 seats, ৳2,400, Cash. Issue?" before any money is recorded
  const [nameKey, setNameKey] = useState(0); // bumping this re-focuses the customer name field for the next sale

  // Last completed counter sale (displays exact visual tickets ready to print)
  const [issued, setIssued] = useState<{ tickets: Ticket[]; customer: TicketCustomerInfo; total: number } | null>(null);

  const loadLookup = useCallback((q = lookupQ) => {
    setLookupError(null);
    api.lookupTickets(q.trim())
      .then(setLookupList)
      .catch((e) => { setLookupError((e as Error).message); setLookupList([]); });
  }, [lookupQ]);

  useEffect(() => {
    if (paneTab !== 'lookup') return;
    const t = setTimeout(() => loadLookup(lookupQ), 250);
    return () => clearTimeout(t);
  }, [paneTab, lookupQ, loadLookup]);

  const loadSummary = useCallback(() => {
    api.boxOfficeSummary()
      .then((res) => {
        setEvents(res.events);
        setShift(res.shift);
        setSelectedId((prev) => (prev && res.events.some((e) => e.event_id === prev) ? prev : res.events[0]?.event_id ?? null));
      })
      .catch(() => setEvents([]));
  }, []);

  useEffect(() => { loadSummary(); }, [loadSummary]);

  useEffect(() => {
    setSelectedSeats(new Set());
    setError(null);
  }, [selectedId]);

  const { seats, loading, reload } = useSeats(selectedId ?? 0);
  const activeEvent = useMemo(() => events?.find((e) => e.event_id === selectedId) ?? null, [events, selectedId]);

  const toggleSeat = useCallback((seat: EventSeat) => {
    setError(null);
    setSelectedSeats((prev) => {
      const next = new Set(prev);
      if (next.has(seat.event_seat_id)) next.delete(seat.event_seat_id);
      else if (next.size >= MAX_SEATS_PER_BOOKING) {
        setError(`Up to ${MAX_SEATS_PER_BOOKING} seats per counter order.`);
        return prev;
      } else next.add(seat.event_seat_id);
      return next;
    });
  }, []);

  const chosen = useMemo(() => seats.filter((s) => selectedSeats.has(s.event_seat_id)), [seats, selectedSeats]);
  const total = chosen.reduce((sum, s) => sum + Number(s.price), 0);
  const availableCount = useMemo(() => seats.filter((s) => s.status === 'AVAILABLE').length, [seats]);

  const askConfirm = () => {
    if (!selectedId || chosen.length === 0) return;
    if (name.trim().length < 2) { setError('Enter the customer name.'); return; }
    if (!email.trim().includes('@')) { setError('Enter a valid customer email.'); return; }
    setError(null);
    setConfirming(true);
  };

  // the sheet closes by itself if the seat choice is emptied or changed while it is open
  useEffect(() => { setConfirming(false); }, [selectedSeats, method, selectedId]);

  const sellTickets = async () => {
    if (!selectedId || chosen.length === 0) return;
    if (name.trim().length < 2) { setError('Enter the customer name.'); return; }
    if (!email.trim().includes('@')) { setError('Enter a valid customer email.'); return; }
    setConfirming(false);
    setBusy(true);
    setError(null);
    try {
      const res = await api.boxOfficeSell({
        event_id: selectedId,
        event_seat_ids: chosen.map((s) => s.event_seat_id),
        customer_name: name.trim(),
        customer_email: email.trim(),
        customer_phone: phone.trim(),
        payment_method: method,
        attendee_names: Object.fromEntries(chosen.map((s) => [s.event_seat_id, (badgeNames[s.event_seat_id] ?? '').trim()]).filter(([, n]) => n)),
      });
      setIssued({ tickets: res.tickets, customer: res.customer, total });
      setSelectedSeats(new Set());
      setBadgeNames({});
      reload();
      loadSummary();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const resetSale = () => {
    setNameKey((k) => k + 1);
    setConfirming(false);
    setIssued(null);
    setBadgeNames({});
    setName('');
    setEmail('');
    setPhone('');
    setError(null);
  };

  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      {/* Left: Compact Event Strip + Live Seat Map */}
      <View style={{ flex: 1, minWidth: 0, backgroundColor: desk.workspace }}>
        <View style={styles.topBar}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Box Office Counter</Text>
            <Text style={styles.sub}>Assigned upcoming events only · select seats and issue & print tickets directly.</Text>
          </View>
          {shift && (
            <View style={styles.shiftPills}>
              <View style={[styles.shiftPill, styles.shiftPillTotal]}>
                <Text style={styles.shiftKicker}>TODAY TOTAL</Text>
                <Text style={styles.shiftVal}>{formatMoney(Number(shift.cash_total) + Number(shift.card_total))}</Text>
              </View>
              <View style={styles.shiftPill}>
                <Text style={styles.shiftKicker}>TODAY CASH</Text>
                <Text style={styles.shiftVal}>{formatMoney(shift.cash_total)}</Text>
              </View>
              <View style={styles.shiftPill}>
                <Text style={styles.shiftKicker}>TODAY CARD</Text>
                <Text style={styles.shiftVal}>{formatMoney(shift.card_total)}</Text>
              </View>
              <View style={styles.shiftPill}>
                <Text style={styles.shiftKicker}>TICKETS</Text>
                <Text style={styles.shiftVal}>{shift.tickets_sold}</Text>
              </View>
            </View>
          )}
          <Button title="Refresh" size="sm" variant="ghost" icon="refresh-cw" onPress={() => { reload(); loadSummary(); }} />
        </View>

        {/* Compact fixed-height event strip */}
        <View style={styles.stripWrap}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.eventStrip}>
            {events == null && <Skeleton height={44} width={200} />}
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
        </View>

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
              ? <Skeleton height={420} />
              : <SeatMap seats={seats} selected={selectedSeats} onToggle={toggleSeat} height={470} />}
          </View>
        </ScrollView>
      </View>

      {/* Right: Direct Counter Sale Form, Issued Ticket Preview, OR Ticket Lookup & Reprint */}
      <View style={styles.counterPane}>
        <View style={styles.paneSwitch}>
          <Segmented<'sell' | 'lookup'>
            value={paneTab}
            onChange={setPaneTab}
            options={[
              { value: 'sell', label: 'Counter sale' },
              { value: 'lookup', label: 'Find & reprint' },
            ]}
          />
        </View>

        {paneTab === 'lookup' ? (
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 12 }}>
            <View>
              <Text style={styles.paneTitle}>Find & reprint tickets</Text>
              <Text style={styles.sub}>Search by customer name, email, phone, order #, or ticket #.</Text>
            </View>
            <Input
              icon="search"
              placeholder="Name, email, phone, #id…"
              value={lookupQ}
              onChangeText={setLookupQ}
              autoCapitalize="none"
            />
            <ErrorText>{lookupError}</ErrorText>
            {lookupList == null && <View style={{ gap: 8 }}><Skeleton height={86} /><Skeleton height={86} /></View>}
            {lookupList && lookupList.length === 0 && (
              <Text style={[styles.sub, { textAlign: 'center', paddingVertical: 20 }]}>No matching tickets found.</Text>
            )}
            {lookupList?.map((t) => {
              const cust = { name: t.customer_name, email: t.customer_email, phone: t.customer_phone };
              const seat = seatLabel({ section: t.section ?? '', row_label: t.row_label ?? '', seat_number: t.seat_number ?? 0 });
              return (
                <View key={t.ticket_id} style={styles.lookupCard}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <Text style={styles.lookupName} numberOfLines={1}>{t.customer_name || 'Customer'}</Text>
                    <Badge
                      label={t.status === 'VALID' ? 'Valid' : t.status === 'USED' ? 'Used' : 'Cancelled'}
                      tone={t.status === 'VALID' ? 'success' : 'neutral'}
                    />
                  </View>
                  <Text style={styles.sub} numberOfLines={1}>
                    {[t.customer_phone, t.customer_email].filter(Boolean).join(' · ')}
                  </Text>
                  <Text style={styles.lookupEvent} numberOfLines={1}>{t.event_title}</Text>
                  <Text style={styles.sub} numberOfLines={1}>
                    {seat} · {t.seat_type} · Ticket #{t.ticket_id} · Order #{t.booking_id}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                    <Button title="Reprint (80mm)" icon="printer" size="sm" onPress={() => printCounterTicket(t, cust)} style={{ flex: 1 }} />
                    <Button title="A4" icon="file-text" size="sm" variant="ghost" onPress={() => printCustomerTicket(t)} />
                    {t.status === 'VALID' && <Button title="Badge" icon="award" size="sm" variant="ghost" onPress={() => printBadges([t])} />}
                  </View>
                </View>
              );
            })}
          </ScrollView>
        ) : issued ? (
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 18, gap: 14 }}>
            <View style={styles.successBar}>
              <Icon name="check-circle" size={18} color={colors.success} />
              <View style={{ flex: 1 }}>
                <Text style={styles.successTitle}>Sale completed · {formatMoney(issued.total)}</Text>
                <Text style={styles.sub}>{issued.tickets.length} {issued.tickets.length === 1 ? 'ticket' : 'tickets'} issued to {issued.customer.name}</Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button
                title={issued.tickets.length > 1 ? `Print all (${issued.tickets.length})` : 'Print ticket (80mm)'}
                icon="printer"
                size="sm"
                onPress={() => printCounterTickets(issued.tickets, issued.customer)}
                style={{ flex: 1 }}
              />
              <Button title="Print badges" icon="award" size="sm" variant="secondary" onPress={() => printBadges(issued.tickets.map((t) => ({ ...t, customer_name: issued.customer.name })))} />
              <Button title="New sale" size="sm" variant="ghost" onPress={resetSale} />
            </View>

            {/* Exact visual ticket preview matching what prints */}
            {issued.tickets.map((t) => {
              const look = categoryLook(t.category);
              const tierCol = tierColorFor(t.seat_type ?? 'REGULAR');
              return (
                <View key={t.ticket_id} style={styles.ticketPreview}>
                  <LinearGradient colors={['#0f0f12', '#2b121b', '#881337']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.tpHead}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                        <BrandMark size={22} />
                        <Text style={styles.tpBrand}>Event<Text style={{ color: '#fda4af' }}>ora</Text></Text>
                      </View>
                      <Badge label={t.category ?? 'Admit 1'} tone="dark" />
                    </View>
                    <Text style={styles.tpTitle} numberOfLines={2}>{t.event_title}</Text>
                    <Text style={styles.tpMeta}>{t.event_date ? `${formatDate(t.event_date)} · ${formatTime(t.start_time)}` : ''}</Text>
                    <Text style={styles.tpMeta}>{t.venue_name}</Text>
                  </LinearGradient>
                  <LinearGradient colors={['#e11d48', ...look.colors]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: 4 }} />

                  <View style={{ padding: 14, gap: 10 }}>
                    <View style={styles.holderBox}>
                      <Text style={styles.kicker}>TICKET HOLDER</Text>
                      <Text style={styles.holderName}>{issued.customer.name}</Text>
                      {t.attendee_name ? <Text style={styles.sub}>Badge name: {t.attendee_name}</Text> : null}
                      <Text style={styles.sub} numberOfLines={1}>
                        {[issued.customer.phone, issued.customer.email].filter(Boolean).join(' · ')}
                      </Text>
                    </View>

                    <View style={styles.seatDarkBar}>
                      <View style={{ alignItems: 'center' }}><Text style={styles.seatKicker}>SEC</Text><Text style={styles.seatVal}>{t.section}</Text></View>
                      <View style={{ alignItems: 'center' }}><Text style={styles.seatKicker}>ROW</Text><Text style={styles.seatVal}>{t.row_label}</Text></View>
                      <View style={{ alignItems: 'center' }}><Text style={styles.seatKicker}>SEAT</Text><Text style={styles.seatVal}>{t.seat_number}</Text></View>
                      <View style={{ alignItems: 'center' }}><Text style={styles.seatKicker}>TIER</Text><Text style={[styles.seatVal, { color: tierCol }]}>{t.seat_type}</Text></View>
                    </View>

                    <View style={styles.qrArea}>
                      <View style={styles.qrFrame}><QRCode value={t.qr_code} size={140} backgroundColor="#fff" /></View>
                      <Text selectable style={styles.qrCodeText}>{t.qr_code}</Text>
                      <Text style={styles.sub}>Ticket #{t.ticket_id} · Order #{t.booking_id}</Text>
                    </View>

                    <Button title="Print this ticket (80mm)" icon="printer" size="sm" variant="secondary" onPress={() => printCounterTicket(t, issued.customer)} />
                  </View>
                </View>
              );
            })}
          </ScrollView>
        ) : (
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 18, gap: 14 }}>
            <View>
              <Text style={styles.paneTitle}>Counter ticket sale</Text>
              <Text style={styles.sub}>Fill customer details and click seats on the map to issue tickets.</Text>
            </View>

            <Input key={`name-${nameKey}`} autoFocus label="Customer name" icon="user" placeholder="Full name" value={name} onChangeText={setName} />
            <Input label="Email address" icon="mail" placeholder="customer@example.com" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
            <Input label="Contact number" icon="phone" placeholder="+880 1XXX-XXXXXX" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />

            <View style={{ gap: 6 }}>
              <Text style={styles.fieldLabel}>Payment received</Text>
              <Segmented<'CASH' | 'CARD'>
                value={method}
                onChange={setMethod}
                options={[{ value: 'CASH', label: 'Cash' }, { value: 'CARD', label: 'Card / POS' }]}
              />
            </View>

            <View style={styles.orderBox}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.fieldLabel}>Selected seats ({chosen.length})</Text>
                {chosen.length > 0 && (
                  <Pressable onPress={() => setSelectedSeats(new Set())}><Text style={styles.clearLink}>Clear</Text></Pressable>
                )}
              </View>
              {chosen.length === 0 ? (
                <Text style={styles.sub}>Click available seats on the map to add them.</Text>
              ) : (
                <View style={{ gap: 6 }}>
                  {chosen.map((s) => (
                    <View key={s.event_seat_id} style={{ gap: 6 }}>
                      <View style={styles.seatRow}>
                        <View style={[styles.dot, { backgroundColor: tierColorFor(s.seat_type) }]} />
                        <Text style={styles.chipText}>{s.section} · Row {s.row_label} · Seat {s.seat_number}</Text>
                        <Text style={styles.chipPrice}>{formatMoney(s.price)}</Text>
                        <Pressable onPress={() => toggleSeat(s)} hitSlop={6}><Icon name="x" size={13} color={colors.muted} /></Pressable>
                      </View>
                      <Input
                        icon="user"
                        placeholder={`Name on badge (optional, defaults to ${name.trim() || 'customer'})`}
                        value={badgeNames[s.event_seat_id] ?? ''}
                        onChangeText={(v) => setBadgeNames((p) => ({ ...p, [s.event_seat_id]: v }))}
                        autoCapitalize="words"
                        maxLength={80}
                      />
                    </View>
                  ))}
                </View>
              )}
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Total</Text>
                <Text style={styles.totalVal}>{formatMoney(total)}</Text>
              </View>
            </View>

            <ErrorText>{error}</ErrorText>

            {confirming ? (
              <View style={styles.confirm}>
                <Text style={styles.confirmTitle}>
                  Issue {chosen.length} {chosen.length === 1 ? 'seat' : 'seats'} · {formatMoney(total)} · {method === 'CASH' ? 'Cash' : 'Card / POS'}?
                </Text>
                <Text style={styles.sub}>For {name.trim()} ({email.trim()}). The payment is recorded when you confirm.</Text>
                <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                  <Button title="Back" variant="ghost" onPress={() => setConfirming(false)} />
                  <Button title="Confirm & issue" icon="check-circle" size="lg" loading={busy} onPress={sellTickets} />
                </View>
              </View>
            ) : (
              <Button
                title={chosen.length > 0 ? `Sell & Issue (${formatMoney(total)})` : 'Select seats to sell'}
                icon="check-circle"
                size="lg"
                loading={busy}
                disabled={chosen.length === 0 || !name.trim() || !email.trim()}
                onPress={askConfirm}
              />
            )}
          </ScrollView>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shiftPillTotal: { borderWidth: 1, borderColor: colors.primary },
  confirm: { gap: 10, padding: 14, borderRadius: radius.lg, borderWidth: 2, borderColor: colors.primary, backgroundColor: colors.surface },
  confirmTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 20, paddingVertical: 12, backgroundColor: desk.pane, borderBottomWidth: 1, borderBottomColor: desk.line },
  shiftPills: { flexDirection: 'row', gap: 8 },
  shiftPill: { backgroundColor: desk.workspace, borderWidth: 1, borderColor: desk.line, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 5 },
  shiftKicker: { fontSize: 9, fontWeight: '600', letterSpacing: 0.7, color: colors.muted },
  shiftVal: { fontSize: 13, fontWeight: '800', color: colors.text },
  title: { fontSize: 16, fontWeight: '700', color: colors.text },
  sub: { fontSize: 12, color: colors.muted, marginTop: 1 },
  stripWrap: { backgroundColor: desk.pane, borderBottomWidth: 1, borderBottomColor: desk.line, paddingVertical: 10 },
  eventStrip: { paddingHorizontal: 16, gap: 8, alignItems: 'center' },
  eventTab: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.sm, borderWidth: 1, borderColor: desk.line, backgroundColor: desk.workspace, maxWidth: 210, height: 48, justifyContent: 'center' },
  eventTabActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  tabDate: { fontSize: 10, fontWeight: '700', color: colors.muted, textTransform: 'uppercase' },
  tabTitle: { fontSize: 13, fontWeight: '700', color: colors.textSoft },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  metaText: { fontSize: 12, color: colors.muted },
  availText: { fontSize: 12, fontWeight: '700', color: colors.text },
  mapBox: { backgroundColor: desk.pane, borderWidth: 1, borderColor: desk.line, borderRadius: radius.lg, padding: 14 },

  counterPane: { width: 380, backgroundColor: desk.pane, borderLeftWidth: 1, borderLeftColor: desk.line },
  paneSwitch: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: desk.line },
  lookupCard: { backgroundColor: desk.workspace, borderRadius: radius.md, borderWidth: 1, borderColor: desk.line, padding: 12, gap: 3 },
  lookupName: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.text },
  lookupEvent: { fontSize: 12, fontWeight: '700', color: colors.textSoft, marginTop: 3 },
  paneTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: colors.textSoft },
  clearLink: { fontSize: 12, fontWeight: '700', color: colors.primary },
  orderBox: { backgroundColor: desk.workspace, borderRadius: radius.md, borderWidth: 1, borderColor: desk.line, padding: 12, gap: 10 },
  seatRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 9, height: 9, borderRadius: 3 },
  chipText: { flex: 1, fontSize: 12, fontWeight: '700', color: colors.text },
  chipPrice: { fontSize: 12, fontWeight: '600', color: colors.text },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: desk.line, paddingTop: 10 },
  totalLabel: { fontSize: 13, fontWeight: '700', color: colors.textSoft },
  totalVal: { fontSize: 20, fontWeight: '800', color: colors.text },

  successBar: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.successSoft, borderRadius: radius.md, padding: 12 },
  successTitle: { fontSize: 13, fontWeight: '700', color: colors.success },

  ticketPreview: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: desk.line, backgroundColor: '#fff' },
  tpHead: { padding: 14, gap: 2 },
  tpBrand: { color: '#fff', fontSize: 14, fontWeight: '600' },
  tpTitle: { color: '#fff', fontSize: 16, fontWeight: '600', lineHeight: 20 },
  tpMeta: { color: 'rgba(255,255,255,0.8)', fontSize: 11 },
  holderBox: { backgroundColor: desk.workspace, borderRadius: radius.sm, padding: 10, borderWidth: 1, borderColor: desk.line },
  kicker: { fontSize: 9, fontWeight: '600', letterSpacing: 0.8, color: colors.muted },
  holderName: { fontSize: 14, fontWeight: '600', color: colors.text, marginTop: 1 },
  seatDarkBar: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#0f0f12', borderRadius: radius.sm, paddingVertical: 9, paddingHorizontal: 14 },
  seatKicker: { fontSize: 8, fontWeight: '600', color: '#a1a1aa', letterSpacing: 0.7 },
  seatVal: { fontSize: 13, fontWeight: '600', color: '#fff', marginTop: 1 },
  qrArea: { alignItems: 'center', gap: 6, paddingTop: 4 },
  qrFrame: { padding: 8, borderRadius: radius.md, borderWidth: 2, borderColor: colors.primary, backgroundColor: '#fff' },
  qrCodeText: { fontSize: 10, color: colors.textSoft, backgroundColor: desk.workspace, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
});
