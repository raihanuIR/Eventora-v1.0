import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '../../../lib/api';
import { CATEGORIES, colors, radius, shadow } from '../../../lib/theme';
import { useBreakpoint } from '../../../hooks/useBreakpoint';
import { DashHeader, Panel } from '../../../components/Dashboard';
import { Icon } from '../../../components/Icon';
import { Button, Chip, EmptyState, ErrorText, Input, Segmented } from '../../../components/ui';

type TermsTab = 'commission' | 'payouts' | 'policy';
const TERMS_VERSION = 'v1.0';

export default function NewEvent() {
  const router = useRouter();
  const { isPhone } = useBreakpoint();
  const [venues, setVenues] = useState<any[] | null>(null);
  const [venueId, setVenueId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>('Concert');
  const [imageUrl, setImageUrl] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('18:00');
  const [types, setTypes] = useState<string[]>([]);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [publish, setPublish] = useState(true);
  const [termsOpen, setTermsOpen] = useState(false);
  const [termsTab, setTermsTab] = useState<TermsTab>('commission');
  const [termsAgreed, setTermsAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.organizerVenues().then((v) => { setVenues(v); if (v[0]) setVenueId(v[0].venue_id); }).catch((e) => { setError(e.message); setVenues([]); }); }, []);

  // seat types come from the chosen venue, so the organizer only sets prices that apply
  useEffect(() => {
    if (venueId == null) return;
    api.venue(venueId).then((v) => {
      const t = [...new Set(v.sections.map((s) => s.seat_type))];
      setTypes(t);
      setPrices((p) => Object.fromEntries(t.map((x) => [x, p[x] ?? ''])));
    }).catch(() => {});
  }, [venueId]);

  const submit = async () => {
    if (venueId == null || !termsAgreed) return;
    setBusy(true); setError(null);
    try {
      const ev = await api.createEvent({
        venue_id: venueId, title, description, event_date: date, start_time: time, publish, category,
        image_url: imageUrl.trim() || null,
        prices: Object.fromEntries(Object.entries(prices).map(([k, v]) => [k, Number(v)])),
        accept_terms: true,
        terms_version: TERMS_VERSION,
      });
      setTermsOpen(false);
      router.replace(`/organizer/events/${ev.event_id}`);
    } catch (e: any) {
      const fe = e.body?.error?.fieldErrors;
      setError(fe ? Object.entries(fe).map(([k, v]) => `${k}: ${v}`).join('; ') : e.message);
      setTermsOpen(false);
    } finally { setBusy(false); }
  };

  if (venues && venues.length === 0) {
    return <EmptyState icon="map-pin" title="Create a venue first" text="Events need a venue with a seat layout." action={<Button title="Create a venue" onPress={() => router.push('/organizer/venues/new')} />} />;
  }
  const ready = title.trim() && /^\d{4}-\d{2}-\d{2}$/.test(date) && /^\d{2}:\d{2}$/.test(time) && venueId != null && types.every((t) => prices[t] !== '' && Number(prices[t]) >= 0);

  return (
    <>
      <DashHeader title="New event" subtitle="Add the details, then set a price for each seat type." />
      <Panel title="1. Details">
        <Input label="Title" placeholder="Event title" value={title} onChangeText={setTitle} />
        <Input label="Description" placeholder="What is this event about?" value={description} onChangeText={setDescription} multiline numberOfLines={4} style={{ minHeight: 90, textAlignVertical: 'top' }} />
        <Text style={styles.label}>Category</Text>
        <View style={styles.row}>{CATEGORIES.map((c) => <Chip key={c} label={c} active={category === c} onPress={() => setCategory(c)} />)}</View>
        <Input label="Cover image URL (optional)" icon="image" placeholder="https://..." value={imageUrl} onChangeText={setImageUrl} autoCapitalize="none" />
      </Panel>

      <Panel title="2. Date and venue">
        <View style={[styles.row, isPhone && { flexDirection: 'column' }]}>
          <View style={{ flex: 1 }}><Input label="Date" icon="calendar" placeholder="YYYY-MM-DD" value={date} onChangeText={setDate} /></View>
          <View style={{ flex: 1 }}><Input label="Start time" icon="clock" placeholder="HH:MM (24h)" value={time} onChangeText={setTime} /></View>
        </View>
        <Text style={styles.label}>Venue</Text>
        <View style={{ gap: 8 }}>
          {venues?.map((v) => (
            <Pressable key={v.venue_id} onPress={() => setVenueId(v.venue_id)} style={[styles.venue, venueId === v.venue_id && { borderColor: colors.primary, backgroundColor: colors.primarySoft }]}>
              <Icon name="map-pin" size={18} color={venueId === v.venue_id ? colors.primary : colors.muted} />
              <View style={{ flex: 1 }}>
                <Text style={styles.venueName}>{v.name}</Text>
                <Text style={styles.muted}>{v.city} · {v.capacity} seats</Text>
              </View>
              {venueId === v.venue_id && <Icon name="check-circle" size={20} color={colors.primary} />}
            </Pressable>
          ))}
        </View>
      </Panel>

      <Panel title="3. Prices">
        {types.length === 0 ? <Text style={styles.muted}>Choose a venue to set prices.</Text> : types.map((t) => (
          <Input key={t} label={`${t} seat price (৳)`} keyboardType="numeric" placeholder="e.g. 500" value={prices[t] ?? ''} onChangeText={(x) => setPrices((p) => ({ ...p, [t]: x }))} />
        ))}
      </Panel>

      <Panel title="4. Publish">
        <Pressable onPress={() => setPublish(!publish)} style={styles.toggle}>
          <View style={[styles.box, publish && { backgroundColor: colors.primary, borderColor: colors.primary }]}>{publish && <Icon name="check" size={13} color="#fff" />}</View>
          <View style={{ flex: 1 }}>
            <Text style={styles.venueName}>Publish immediately</Text>
            <Text style={styles.muted}>Off saves it as a draft that only you can see.</Text>
          </View>
        </Pressable>
        <ErrorText>{error}</ErrorText>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button
            title={publish ? 'Create and publish' : 'Save draft'}
            size="lg"
            onPress={() => { setError(null); setTermsAgreed(false); setTermsTab('commission'); setTermsOpen(true); }}
            loading={busy}
            disabled={!ready}
          />
          <Button title="Cancel" variant="ghost" size="lg" onPress={() => router.back()} />
        </View>
      </Panel>

      <Modal transparent visible={termsOpen} animationType="fade" onRequestClose={() => { if (!busy) setTermsOpen(false); }}>
        <Pressable style={styles.backdrop} onPress={() => !busy && setTermsOpen(false)}>
          <Pressable style={styles.modal} onPress={() => {}}>
            <View style={styles.modalHead}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <View style={styles.modalIcon}><Icon name="file-text" size={18} color={colors.primary} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle}>Organizer Terms & Commission Agreement</Text>
                  <Text style={styles.modalSub}>Version {TERMS_VERSION} · Recorded with your event</Text>
                </View>
              </View>
              <Pressable onPress={() => !busy && setTermsOpen(false)} hitSlop={8}>
                <Icon name="x" size={18} color={colors.muted} />
              </Pressable>
            </View>

            <View style={{ paddingHorizontal: 18, paddingTop: 14 }}>
              <Segmented<TermsTab>
                value={termsTab}
                onChange={setTermsTab}
                options={[
                  { value: 'commission', label: 'Commission' },
                  { value: 'payouts', label: 'Payouts' },
                  { value: 'policy', label: 'Cancellations' },
                ]}
              />
            </View>

            <ScrollView style={styles.modalBody} contentContainerStyle={{ gap: 10 }}>
              {termsTab === 'commission' && (
                <>
                  <Text style={styles.termHead}>Platform Commission Rates</Text>
                  <Text style={styles.termText}>• <Text style={styles.bold}>Online Ticket Sales — 5% commission:</Text> Eventora collects online ticket payments and deducts a 5% platform & payment-processing commission from gross online sales.</Text>
                  <Text style={styles.termText}>• <Text style={styles.bold}>Box Office / Staff Sales — 2% commission:</Text> All walk-up tickets issued via the Box Office POS incur a 2% platform commission for live seat locking, QR issuance, printing, and gate validation.</Text>
                  <Text style={styles.termText}>• <Text style={styles.bold}>No hidden buyer fee:</Text> Customers pay the exact ticket price you set; commissions are deducted from organizer settlement.</Text>
                </>
              )}
              {termsTab === 'payouts' && (
                <>
                  <Text style={styles.termHead}>Settlement & Payouts</Text>
                  <Text style={styles.termText}>• <Text style={styles.bold}>Net online settlement:</Text> Eventora holds online proceeds until settlement and transfers your net balance via Bank, bKash, Nagad, or Cash.</Text>
                  <Text style={styles.termText}>• <Text style={styles.bold}>Box Office deduction:</Text> You and your staff keep physical cash/card collected at the counter. The 2% Box Office commission is automatically deducted from your online payout balance.</Text>
                  <Text style={styles.termText}>• <Text style={styles.bold}>Box Office–only events:</Text> If Box Office commissions exceed your online sales, the remaining balance is owed to Eventora and tracked under your Payouts ledger.</Text>
                </>
              )}
              {termsTab === 'policy' && (
                <>
                  <Text style={styles.termHead}>Event Cancellations & Venues</Text>
                  <Text style={styles.termText}>• <Text style={styles.bold}>Cancelled events:</Text> Cancelling a published event immediately voids all issued tickets and marks orders cancelled. Refunds are coordinated before any payout release.</Text>
                  <Text style={styles.termText}>• <Text style={styles.bold}>Platform venues:</Text> You may host events at Admin-managed platform venues, but only platform administrators may modify those venues.</Text>
                  <Text style={styles.termText}>• <Text style={styles.bold}>Audit record:</Text> By accepting below, your agreement timestamp and terms version ({TERMS_VERSION}) are permanently stored with this event.</Text>
                </>
              )}
            </ScrollView>

            <View style={styles.modalFoot}>
              <Pressable onPress={() => setTermsAgreed((v) => !v)} style={styles.agreeRow}>
                <View style={[styles.box, termsAgreed && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
                  {termsAgreed && <Icon name="check" size={13} color="#fff" />}
                </View>
                <Text style={styles.agreeText}>
                  I have read and agree to the 5% online / 2% box office commission rates, payout rules, and Eventora Organizer Agreement ({TERMS_VERSION}).
                </Text>
              </Pressable>
              <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                <Button title="Cancel" variant="ghost" onPress={() => setTermsOpen(false)} disabled={busy} />
                <Button
                  title={publish ? 'Agree & publish event' : 'Agree & save draft'}
                  icon="check"
                  loading={busy}
                  disabled={!termsAgreed}
                  onPress={submit}
                />
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  label: { color: colors.textSoft, fontWeight: '600', fontSize: 13 },
  muted: { color: colors.muted, fontSize: 13 },
  venue: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  venueName: { fontWeight: '800', color: colors.text },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(11,16,32,0.58)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  modal: { width: 560, maxWidth: '100%', maxHeight: '88%', backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', ...shadow.lift },
  modalHead: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 18, borderBottomWidth: 1, borderBottomColor: colors.border },
  modalIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  modalTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  modalSub: { fontSize: 12, color: colors.muted, marginTop: 1 },
  modalBody: { padding: 18, maxHeight: 260 },
  termHead: { fontSize: 14, fontWeight: '800', color: colors.text, marginBottom: 2 },
  termText: { fontSize: 13, color: colors.textSoft, lineHeight: 20 },
  bold: { fontWeight: '800', color: colors.text },
  modalFoot: { padding: 18, gap: 14, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surfaceAlt },
  agreeRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  agreeText: { flex: 1, fontSize: 12, fontWeight: '700', color: colors.text, lineHeight: 18 },
});
