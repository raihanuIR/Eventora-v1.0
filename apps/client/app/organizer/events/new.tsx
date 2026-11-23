import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { EventSummary } from '@eventora/shared';
import { api } from '../../../lib/api';
import { getItem, removeItem, setItem } from '../../../lib/storage';
import { CATEGORIES, colors, radius, shadow } from '../../../lib/theme';
import { useBreakpoint } from '../../../hooks/useBreakpoint';
import { DashHeader, Panel } from '../../../components/Dashboard';
import { DateTimeField, todayYmd } from '../../../components/DateTimeField';
import { EventCard } from '../../../components/EventCard';
import { Icon } from '../../../components/Icon';
import { ImageUploadField } from '../../../components/ImageUploadField';
import { VenueThumb } from '../../../components/VenueThumb';
import { WhereCard } from '../../../components/WhereCard';
import { Button, Chip, EmptyState, ErrorText, Input, Segmented } from '../../../components/ui';

type TermsTab = 'commission' | 'payouts' | 'policy';
const TERMS_VERSION = 'v1.0';
const DRAFT_KEY = 'event_form_draft';

type Errors = Record<string, string>;

/** Brings the first field with a problem into view (web and the Windows app; on a phone the errors sit under each field). */
function scrollToField(key: string) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const el = document.getElementById(`field-${key}`);
  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

const Required = ({ label }: { label: string }) => <Text style={styles.label}>{label} <Text style={{ color: colors.danger }}>*</Text></Text>;

export default function NewEvent() {
  const router = useRouter();
  const { isPhone, isDesktop } = useBreakpoint();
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
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Restore what was typed if the organizer left to add a venue and came back.
  useEffect(() => {
    getItem(DRAFT_KEY).then((raw) => {
      if (!raw) return;
      try {
        const d = JSON.parse(raw);
        setTitle(d.title ?? ''); setDescription(d.description ?? ''); setCategory(d.category ?? 'Concert'); setImageUrl(d.imageUrl ?? '');
        setDate(d.date ?? ''); setTime(d.time ?? '18:00'); setPrices(d.prices ?? {});
      } catch { /* ignore a damaged draft */ }
      void removeItem(DRAFT_KEY);
    });
  }, []);

  useEffect(() => {
    api.organizerVenues().then((v) => { setVenues(v); setVenueId((cur) => cur ?? v[0]?.venue_id ?? null); }).catch((e) => { setError(e.message); setVenues([]); });
  }, []);

  // seat types come from the chosen venue, so the organizer only sets prices that apply
  useEffect(() => {
    if (venueId == null) return;
    api.venue(venueId).then((v) => {
      const t = [...new Set(v.sections.map((s) => s.seat_type))];
      setTypes(t);
      setPrices((p) => Object.fromEntries(t.map((x) => [x, p[x] ?? ''])));
    }).catch(() => {});
  }, [venueId]);

  const chosen = venues?.find((v) => v.venue_id === venueId) ?? null;

  const validate = (): Errors => {
    const e: Errors = {};
    if (!title.trim()) e.title = 'Give the event a title';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) e.date = 'Choose the date';
    else if (date < todayYmd()) e.date = 'The date cannot be in the past';
    if (!/^\d{2}:\d{2}$/.test(time)) e.time = 'Choose the start time';
    if (venueId == null) e.venue = 'Choose a venue';
    types.forEach((t) => {
      const v = prices[t];
      if (v === undefined || v === '') e[`price-${t}`] = `Enter a price for ${t} seats`;
      else if (!Number.isFinite(Number(v)) || Number(v) < 0) e[`price-${t}`] = 'Enter a price of 0 or more';
    });
    return e;
  };

  /** Publish or Save as draft: check the form first, then ask for the organizer terms. */
  const start = (publishNow: boolean) => {
    const e = validate();
    setErrors(e);
    setError(null);
    const first = Object.keys(e)[0];
    if (first) { scrollToField(first); return; }
    setPublish(publishNow);
    setTermsAgreed(false); setTermsTab('commission'); setTermsOpen(true);
  };

  const submit = async () => {
    if (venueId == null || !termsAgreed) return;
    setBusy(true); setError(null);
    try {
      const ev = await api.createEvent({
        venue_id: venueId, title: title.trim(), description, event_date: date, start_time: time, publish, category,
        image_url: imageUrl.trim() || null,
        prices: Object.fromEntries(Object.entries(prices).map(([k, v]) => [k, Number(v)])),
        accept_terms: true,
        terms_version: TERMS_VERSION,
      });
      setTermsOpen(false);
      router.replace(`/organizer/events/${ev.event_id}`);
    } catch (e: any) {
      const fe = e.body?.error?.fieldErrors as Record<string, string[]> | undefined;
      if (fe) {
        // show the server's field problems under the matching fields
        const map: Errors = {};
        Object.entries(fe).forEach(([k, v]) => { map[k === 'event_date' ? 'date' : k === 'start_time' ? 'time' : k === 'venue_id' ? 'venue' : k] = String(v[0] ?? v); });
        setErrors(map);
        const first = Object.keys(map)[0];
        if (first) scrollToField(first);
        setError('Some details need another look. See the marked fields.');
      } else setError(e.message);
      setTermsOpen(false);
    } finally { setBusy(false); }
  };

  const addVenue = async () => {
    await setItem(DRAFT_KEY, JSON.stringify({ title, description, category, imageUrl, date, time, prices }));
    router.push('/organizer/venues/new');
  };

  // what the public event card will look like, updated as the organizer types
  const preview = useMemo<EventSummary>(() => {
    const nums = Object.values(prices).map(Number).filter((n) => Number.isFinite(n) && n >= 0 && n > 0);
    return {
      event_id: 0, title: title.trim() || 'Your event title', description, event_date: date || todayYmd(), start_time: time || '18:00', status: 'DRAFT', category,
      image_url: imageUrl.trim() || null,
      venue: { venue_id: chosen?.venue_id ?? 0, name: chosen?.name ?? 'Choose a venue', address: chosen?.address ?? '', city: chosen?.city ?? '', capacity: chosen?.capacity ?? 0 },
      min_price: nums.length ? Math.min(...nums) : 0, max_price: nums.length ? Math.max(...nums) : 0,
      available_seats: chosen?.capacity ?? 0, total_seats: chosen?.capacity ?? 0,
    };
  }, [title, description, date, time, category, imageUrl, prices, chosen]);

  if (venues && venues.length === 0) {
    return <EmptyState icon="map-pin" title="Create a venue first" text="Events need a venue with a seat layout." action={<Button title="Create a venue" onPress={() => router.push('/organizer/venues/new')} />} />;
  }

  const form = (
    <View style={{ flex: 1, gap: 20, minWidth: 0 }}>
      <Panel title="1. Details">
        <View nativeID="field-title" style={{ gap: 6 }}>
          <Required label="Title" />
          <Input placeholder="Event title" value={title} onChangeText={(v) => { setTitle(v); if (errors.title) setErrors((e) => ({ ...e, title: '' })); }} maxLength={120} />
          {errors.title ? <Text style={styles.error}>{errors.title}</Text> : null}
        </View>
        <Input label="Description" placeholder="What is this event about?" value={description} onChangeText={setDescription} multiline numberOfLines={4} style={{ minHeight: 90, textAlignVertical: 'top' }} />
        <Text style={styles.label}>Category</Text>
        <View style={styles.row}>{CATEGORIES.map((c) => <Chip key={c} label={c} active={category === c} onPress={() => setCategory(c)} />)}</View>
        <ImageUploadField label="Cover picture" value={imageUrl} onChange={setImageUrl} kind="cover" />
      </Panel>

      <Panel title="2. Date and venue">
        <View style={[styles.row, isPhone && { flexDirection: 'column' }]}>
          <View nativeID="field-date" style={{ flex: 1 }}><DateTimeField kind="date" label="Date *" value={date} min={todayYmd()} onChange={(v) => { setDate(v); setErrors((e) => ({ ...e, date: '' })); }} error={errors.date} /></View>
          <View nativeID="field-time" style={{ flex: 1 }}><DateTimeField kind="time" label="Start time *" value={time} onChange={(v) => { setTime(v); setErrors((e) => ({ ...e, time: '' })); }} error={errors.time} /></View>
        </View>
        <View nativeID="field-venue" style={{ gap: 8 }}>
          <Required label="Venue" />
          {venues?.map((v) => (
            <Pressable key={v.venue_id} onPress={() => { setVenueId(v.venue_id); setErrors((e) => ({ ...e, venue: '' })); }} style={[styles.venue, venueId === v.venue_id && { borderColor: colors.primary, backgroundColor: colors.primarySoft }]} accessibilityRole="radio" accessibilityState={{ selected: venueId === v.venue_id }}>
              <VenueThumb sections={v.sections} />
              <View style={{ flex: 1 }}>
                <Text style={styles.venueName}>{v.name}</Text>
                <Text style={styles.muted}>{[v.address, v.city].filter(Boolean).join(', ')}</Text>
                <Text style={styles.muted}>{v.capacity} seats</Text>
              </View>
              {venueId === v.venue_id && <Icon name="check-circle" size={20} color={colors.primary} />}
            </Pressable>
          ))}
          {errors.venue ? <Text style={styles.error}>{errors.venue}</Text> : null}
          <View style={{ alignSelf: 'flex-start' }}><Button title="Add a new venue" icon="plus" size="sm" variant="quiet" onPress={addVenue} /></View>
        </View>
        {chosen && (chosen.latitude != null || chosen.address) ? <WhereCard venue={chosen} mapHeight={150} title="Venue location" /> : null}
      </Panel>

      <Panel title="3. Prices">
        {types.length === 0 ? <Text style={styles.muted}>Choose a venue to set prices.</Text> : types.map((t) => (
          <View key={t} nativeID={`field-price-${t}`} style={{ gap: 6 }}>
            <Required label={`${t} seat price (৳)`} />
            <Input keyboardType="numeric" placeholder="e.g. 500" value={prices[t] ?? ''} onChangeText={(x) => { setPrices((p) => ({ ...p, [t]: x })); setErrors((e) => ({ ...e, [`price-${t}`]: '' })); }} />
            {errors[`price-${t}`] ? <Text style={styles.error}>{errors[`price-${t}`]}</Text> : null}
          </View>
        ))}
      </Panel>

      <Panel title="4. Publish">
        <Text style={styles.muted}>Publish puts the event on sale right away. A draft is only visible to you until you publish it.</Text>
        <ErrorText>{error}</ErrorText>
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          <Button title="Publish" icon="check-circle" size="lg" onPress={() => start(true)} loading={busy && publish} />
          <Button title="Save as draft" size="lg" variant="secondary" onPress={() => start(false)} loading={busy && !publish} />
          <Button title="Cancel" variant="quiet" size="lg" onPress={() => router.back()} />
        </View>
      </Panel>
    </View>
  );

  return (
    <>
      <DashHeader title="New event" subtitle="Add the details, then set a price for each seat type." />
      <View style={{ flexDirection: isDesktop ? 'row' : 'column', gap: 20, alignItems: 'flex-start' }}>
        {form}
        {isDesktop ? (
          <View style={styles.previewCol}>
            <Text style={styles.previewLabel}>Preview: how guests see it</Text>
            <View style={{ pointerEvents: 'none' } as any}><EventCard event={preview} onPress={() => undefined} /></View>
          </View>
        ) : null}
      </View>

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
                <Button title="Cancel" variant="quiet" onPress={() => setTermsOpen(false)} disabled={busy} />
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
  label: { color: colors.textSoft, fontWeight: '500', fontSize: 13 },
  error: { color: colors.danger, fontSize: 12 },
  muted: { color: colors.muted, fontSize: 13 },
  venue: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  venueName: { fontWeight: '600', color: colors.text },
  previewCol: { width: 340, gap: 8, ...({ position: 'sticky', top: 88 } as any) },
  previewLabel: { fontSize: 12, fontWeight: '600', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(11,16,32,0.58)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  modal: { width: 560, maxWidth: '100%', maxHeight: '88%', backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', ...shadow.lift },
  modalHead: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 18, borderBottomWidth: 1, borderBottomColor: colors.border },
  modalIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  modalTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
  modalSub: { fontSize: 12, color: colors.muted, marginTop: 1 },
  modalBody: { padding: 18, maxHeight: 260 },
  termHead: { fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: 2 },
  termText: { fontSize: 13, color: colors.textSoft, lineHeight: 20 },
  bold: { fontWeight: '600', color: colors.text },
  modalFoot: { padding: 18, gap: 14, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surfaceAlt },
  agreeRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  agreeText: { flex: 1, fontSize: 12, fontWeight: '600', color: colors.text, lineHeight: 18 },
});
