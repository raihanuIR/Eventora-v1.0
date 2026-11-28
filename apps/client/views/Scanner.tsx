import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { colors as lightColors, darkTheme, font, radius } from '../lib/theme';

// the whole gate is a dark surface: easy to read at arm's length, in a dim hall
const colors = { ...lightColors, ...darkTheme };
import { useGate, type ScanOutcome } from '../hooks/useGate';
import { Guard } from '../components/Guard';
import { CheckInMap } from '../components/CheckInMap';
import { getMode } from '../lib/mode';
import { Icon } from '../components/Icon';
import { AppBar } from '../components/mobile/AppBar';
import { ClosedNotice, EventPicker, KIND, LiveCount, MuteButton, OfflineBar, RecentScans, ScanOverlay, clock } from '../components/GateParts';
import { Button, EmptyState, Skeleton } from '../components/ui';

/* ---------------------------------------------------------------- Android app */

function ScanCamera({ gate, onDone }: { gate: ReturnType<typeof useGate>; onDone: () => void }) {
  const [shown, setShown] = useState<ScanOutcome | null>(null);
  const close = useCallback(() => setShown(null), []);
  const onCode = async (data: string) => { const o = await gate.validate(data); if (o) setShown(o); };
  const count = gate.stats;

  // The camera keeps running after a result: the overlay clears itself and the next guest is scanned without a tap.
  return (
    <View style={styles.cameraScreen}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={shown || gate.busy ? undefined : ({ data }) => onCode(data)}
      />
      <View style={styles.frameWrap} pointerEvents="none">
        <View style={styles.frame} />
        <Text style={styles.frameHint}>{gate.busy ? 'Checking…' : 'Point at the ticket QR code'}</Text>
      </View>
      <View style={styles.cameraTop}>
        <Pressable onPress={onDone} style={styles.doneBtn} accessibilityRole="button" accessibilityLabel="Stop scanning">
          <Icon name="x" size={20} color="#fff" /><Text style={styles.doneText}>Done</Text>
        </Pressable>
        <View style={styles.pill}><Text style={styles.pillText}>{count ? `${count.checked_in} / ${count.sold} in` : '…'}</Text></View>
        <MuteButton muted={gate.muted} onPress={gate.toggleMute} light />
      </View>
      {gate.offline ? <View style={styles.cameraOffline}><OfflineBar pending={gate.pending} /></View> : null}
      <ScanOverlay outcome={shown} onClose={close} />
    </View>
  );
}

function MobileScannerBody() {
  const gate = useGate();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanning, setScanning] = useState(false);
  const [code, setCode] = useState('');
  const [shown, setShown] = useState<ScanOutcome | null>(null);
  const close = useCallback(() => setShown(null), []);

  const startScan = async () => {
    if (!permission?.granted) { const r = await requestPermission(); if (!r.granted) return; }
    setScanning(true);
  };
  const checkManual = async () => { const c = code; setCode(''); const o = await gate.validate(c); if (o) setShown(o); };

  if (scanning) return <ScanCamera gate={gate} onDone={() => { setScanning(false); void gate.refresh(); }} />;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <AppBar title="Entry gate" right={undefined} />
      {gate.offline ? <OfflineBar pending={gate.pending} /> : null}
      <ScrollView contentContainerStyle={styles.homePad} keyboardShouldPersistTaps="handled">
        <View style={styles.homeHead}>
          <Text style={styles.homeTitle}>Check-in</Text>
          <MuteButton muted={gate.muted} onPress={gate.toggleMute} />
        </View>

        {gate.events === null ? (
          <View style={{ gap: 12 }}><Skeleton height={64} /><Skeleton height={84} /><Skeleton height={72} /></View>
        ) : gate.events.length === 0 ? (
          <EmptyState dark icon="calendar" title={NONE.title} text={gate.error ?? (gate.offline ? NONE.offline : NONE.text)} action={<Button title="Check again" variant="secondary" onPress={() => void gate.reload()} />} />
        ) : (
          <>
            <EventPicker events={gate.events} selected={gate.eventId} onSelect={gate.selectEvent} />
            <LiveCount stats={gate.stats} />
            {gate.current && !gate.current.open ? <ClosedNotice event={gate.current} /> : (<>
            <Pressable onPress={startScan} style={({ pressed }) => [styles.bigScan, pressed && { opacity: 0.9 }]} accessibilityRole="button" accessibilityLabel="Scan tickets">
              <Icon name="camera" size={28} color="#fff" />
              <Text style={styles.bigScanText}>Scan tickets</Text>
            </Pressable>

            <View style={styles.manualRow}>
              <TextInput value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false} placeholder="Enter code instead" placeholderTextColor={colors.muted} style={styles.input} onSubmitEditing={checkManual} />
              <Button title="Check" variant="secondary" onPress={checkManual} disabled={!code.trim()} loading={gate.busy} />
            </View>
            </>)}

            <CheckInMap eventId={gate.eventId} onChange={gate.refresh} />

            <Text style={styles.sectionLabel}>Recent scans</Text>
            <View style={styles.listCard}><RecentScans scans={gate.recent} /></View>
          </>
        )}
      </ScrollView>
      <ScanOverlay outcome={shown} onClose={close} />
    </View>
  );
}

/* ---------------------------------------------------------------- Windows software and the website */

function DesktopScannerBody() {
  const gate = useGate();
  const [code, setCode] = useState('');
  const input = useRef<any>(null);
  const latest = gate.outcomes[0] ?? null;
  const look = latest ? KIND[latest.kind] : null;
  const open = gate.current?.open ?? false;
  const closed = gate.current && !gate.current.open ? gate.current : null;

  const submit = async () => { const c = code; setCode(''); await gate.validate(c); input.current?.focus(); };
  useEffect(() => { if (open) input.current?.focus(); }, [gate.eventId, open]);

  const body = (
    <View style={{ flexGrow: 1, backgroundColor: darkTheme.bg }}>
      {gate.offline ? <OfflineBar pending={gate.pending} /> : null}
      <View style={styles.deskWrap}>
        <View style={styles.deskMain}>
          <View style={styles.deskHead}>
            <View style={{ flex: 1 }}>
              <Text style={styles.deskTitle}>Entry gate</Text>
              <Text style={styles.deskSub}>Scan with the camera, a barcode reader, or type the code.</Text>
            </View>
            <MuteButton muted={gate.muted} onPress={gate.toggleMute} />
          </View>

          {gate.events === null ? <Skeleton height={64} /> : gate.events.length === 0 ? (
            <EmptyState dark icon="calendar" title={NONE.title} text={gate.error ?? (gate.offline ? NONE.offline : NONE.text)} action={<Button title="Check again" variant="secondary" onPress={() => void gate.reload()} />} />
          ) : (
            <View style={{ gap: 12 }}>
              <EventPicker events={gate.events} selected={gate.eventId} onSelect={gate.selectEvent} />
              <LiveCount stats={gate.stats} />
            </View>
          )}

          {closed ? <ClosedNotice event={closed} /> : null}
          {open ? (<>

          <View style={styles.deskInputRow}>
            <Icon name="hash" size={20} color={colors.muted} />
            <TextInput
              ref={input} value={code} onChangeText={setCode} autoFocus autoCapitalize="none" autoCorrect={false}
              placeholder="Scan or type ticket code…" placeholderTextColor={colors.muted} onSubmitEditing={submit}
              style={[styles.deskInput, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]}
            />
            <Button title="Check" onPress={submit} loading={gate.busy} disabled={!code.trim()} />
          </View>

          <View style={[styles.deskResult, look ? { backgroundColor: look.bg, borderColor: look.bg } : null]}>
            {latest && look ? (
              <>
                <Icon name={look.icon} size={80} color="#fff" />
                <Text style={styles.deskResultTitle}>{latest.title}</Text>
                {latest.subtitle ? <Text style={styles.deskResultText}>{latest.subtitle}</Text> : null}
                {latest.detail ? <Text style={styles.deskResultDetail}>{latest.detail}</Text> : null}
                <Text style={styles.deskCode}>{look.label} · {clock(latest.at)}</Text>
              </>
            ) : (
              <>
                <Icon name="maximize" size={56} color={colors.muted} />
                <Text style={[styles.deskResultTitle, { color: colors.text }]}>Ready for the next guest</Text>
              </>
            )}
          </View>
          </>) : null}
        </View>

        <View style={styles.deskSide}>
          <Text style={styles.sectionLabel}>Recent scans</Text>
          <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator><RecentScans scans={gate.recent} /></ScrollView>
        </View>
      </View>
      {gate.eventId != null ? (
        <View style={styles.deskMap}><CheckInMap eventId={gate.eventId} onChange={gate.refresh} /></View>
      ) : null}
    </View>
  );
  // the website page already scrolls; the Windows app needs its own
  return getMode() === 'desktop' ? <ScrollView style={{ flex: 1, backgroundColor: darkTheme.bg }} contentContainerStyle={{ flexGrow: 1 }}>{body}</ScrollView> : body;
}

const NONE = {
  title: 'No events to check in',
  text: 'Events from organizers who added you as staff appear here once they are published.',
  offline: "Can't load your events. Check your connection.",
};

export function MobileScanner() {
  return <Guard roles={['STAFF', 'ADMIN']}><MobileScannerBody /></Guard>;
}
export function DesktopScanner() {
  return <Guard roles={['STAFF', 'ADMIN']}><DesktopScannerBody /></Guard>;
}

const styles = StyleSheet.create({
  cameraScreen: { flex: 1, backgroundColor: '#000' },
  cameraTop: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, paddingTop: 48, zIndex: 5 },
  cameraOffline: { position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 5 },
  doneBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.16)', paddingHorizontal: 14, height: 40, borderRadius: 20 },
  doneText: { color: '#fff', fontWeight: '600', fontSize: 15 },
  pill: { backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 14, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  pillText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  frameWrap: { ...StyleSheet.absoluteFill as object, alignItems: 'center', justifyContent: 'center', gap: 18 },
  frame: { width: 260, height: 260, borderRadius: 28, borderWidth: 4, borderColor: 'rgba(255,255,255,0.9)' },
  frameHint: { color: '#fff', fontWeight: '600', backgroundColor: 'rgba(0,0,0,0.5)', paddingHorizontal: 14, paddingVertical: 7, borderRadius: radius.pill, overflow: 'hidden' },

  homePad: { padding: 16, gap: 14, paddingBottom: 40 },
  homeHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  homeTitle: { fontSize: 28, fontWeight: '700', color: colors.text, letterSpacing: -0.4 },
  bigScan: { minHeight: 76, borderRadius: radius.lg, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  bigScanText: { color: '#fff', fontSize: 22, fontWeight: '700' },
  manualRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: { flex: 1, height: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, color: colors.text, backgroundColor: colors.surface },
  sectionLabel: { fontSize: 13, fontWeight: '600', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.8 },
  listCard: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, paddingVertical: 4 },

  deskWrap: { flexDirection: 'row', padding: 24, gap: 20, minHeight: 640 },
  deskMap: { paddingHorizontal: 24, paddingBottom: 24 },
  deskMain: { flex: 1, gap: 16 },
  deskHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  deskTitle: { fontSize: 24, fontWeight: '700', color: colors.text },
  deskSub: { color: colors.muted, fontSize: 13, marginTop: 4 },
  deskInputRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 2, borderColor: colors.primary, paddingLeft: 16, paddingRight: 8, paddingVertical: 8 },
  deskInput: { flex: 1, fontSize: 18, fontWeight: '600', color: colors.text, paddingVertical: 8 },
  deskResult: { flex: 1, minHeight: 280, borderRadius: radius.xl, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
  deskResultTitle: { fontSize: 44, fontWeight: '700', color: '#fff', letterSpacing: -0.5, textAlign: 'center' },
  deskResultText: { fontSize: 20, color: '#fff', textAlign: 'center', maxWidth: 520, fontWeight: '600' },
  deskResultDetail: { fontSize: 16, color: 'rgba(255,255,255,0.92)', textAlign: 'center' },
  deskCode: { fontSize: 13, color: 'rgba(255,255,255,0.85)', marginTop: 6 },
  deskSide: { width: 320, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 16, gap: 8 },
});
