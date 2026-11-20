import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { api } from '../lib/api';
import { colors, desk, radius, shadow } from '../lib/theme';
import { Guard } from '../components/Guard';
import { Icon } from '../components/Icon';
import { AppBar } from '../components/mobile/AppBar';
import { Button } from '../components/ui';

type Scan = {
  id: number;
  code: string;
  ok: boolean;
  message: string;
  detail?: string;
  at: Date;
};

/** Shared scanning logic: validates a code, keeps a history, and ignores repeat reads of the same code for a moment. */
function useScanner() {
  const [history, setHistory] = useState<Scan[]>([]);
  const [busy, setBusy] = useState(false);
  const last = useRef<{ code: string; t: number }>({ code: '', t: 0 });
  const seq = useRef(0);

  const validate = useCallback(async (raw: string) => {
    const code = raw.trim();
    if (!code || busy) return null;
    const now = Date.now();
    if (last.current.code === code && now - last.current.t < 4000) return null; // camera re-reads the same QR many times
    last.current = { code, t: now };
    setBusy(true);
    let scan: Scan;
    try {
      const res = await api.validateTicket(code);
      const summary = [res.customer_name, res.seat_type, res.seat].filter(Boolean).join(' · ');
      scan = {
        id: ++seq.current,
        code,
        ok: true,
        message: res.event || 'Valid ticket. Entry allowed.',
        detail: summary || 'Ticket checked in.',
        at: new Date(),
      };
    } catch (e) {
      scan = { id: ++seq.current, code, ok: false, message: (e as Error).message, at: new Date() };
    } finally { setBusy(false); }
    setHistory((h) => [scan, ...h].slice(0, 50));
    return scan;
  }, [busy]);

  return { history, busy, validate };
}

const short = (c: string) => (c.length > 14 ? `${c.slice(0, 6)}…${c.slice(-4)}` : c);
const clock = (d: Date) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/* ---------------------------------------------------------------- Android app */

function MobileScannerBody() {
  const [permission, requestPermission] = useCameraPermissions();
  const { history, busy, validate } = useScanner();
  const [current, setCurrent] = useState<Scan | null>(null);
  const [manual, setManual] = useState(false);
  const [code, setCode] = useState('');
  const paused = current != null;

  const onCode = async (data: string) => { const s = await validate(data); if (s) setCurrent(s); };

  // the result card goes away by itself after a moment so the next ticket can be scanned
  useEffect(() => {
    if (!current) return;
    const t = setTimeout(() => setCurrent(null), current.ok ? 1800 : 3500);
    return () => clearTimeout(t);
  }, [current]);

  const okCount = history.filter((h) => h.ok).length;

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <AppBar title="Scan tickets" />
      <View style={{ flex: 1 }}>
        {permission?.granted ? (
          <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={paused || busy ? undefined : ({ data }) => onCode(data)} />
        ) : (
          <View style={styles.center}>
            <Icon name="camera" size={44} color="#fff" />
            <Text style={styles.permTitle}>Camera access needed</Text>
            <Text style={styles.permText}>Allow the camera to scan ticket QR codes at the gate.</Text>
            <Button title="Allow camera" onPress={requestPermission} />
          </View>
        )}

        {permission?.granted && (
          <View style={styles.frameWrap} pointerEvents="none">
            <View style={[styles.frame, current && { borderColor: current.ok ? colors.success : colors.danger }]} />
            <Text style={styles.frameHint}>{busy ? 'Checking…' : 'Point at the ticket QR code'}</Text>
          </View>
        )}

        {current && (
          <View style={[styles.result, { backgroundColor: current.ok ? colors.success : colors.danger }]}>
            <Icon name={current.ok ? 'check-circle' : 'x-circle'} size={40} color="#fff" />
            <View style={{ flex: 1 }}>
              <Text style={styles.resultTitle}>{current.ok ? 'Entry allowed' : 'Not valid'}</Text>
              <Text style={styles.resultText}>{current.ok ? `${current.message}${current.detail ? ` — ${current.detail}` : ''}` : current.message}</Text>
            </View>
          </View>
        )}
      </View>

      <View style={styles.sheet}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={[styles.count, { backgroundColor: colors.successSoft }]}><Text style={[styles.countNum, { color: colors.success }]}>{okCount}</Text><Text style={styles.countLabel}>Admitted</Text></View>
          <View style={[styles.count, { backgroundColor: colors.dangerSoft }]}><Text style={[styles.countNum, { color: colors.danger }]}>{history.length - okCount}</Text><Text style={styles.countLabel}>Rejected</Text></View>
        </View>
        {manual ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false} placeholder="Type the ticket code" placeholderTextColor={colors.muted} style={styles.input} onSubmitEditing={() => { onCode(code); setCode(''); }} />
            <Button title="Check" onPress={() => { onCode(code); setCode(''); }} disabled={!code.trim()} loading={busy} />
          </View>
        ) : (
          <Button title="Enter code manually" variant="ghost" icon="hash" onPress={() => setManual(true)} />
        )}
      </View>
    </View>
  );
}

/* ---------------------------------------------------------------- Windows software */

function DesktopScannerBody() {
  const { history, busy, validate } = useScanner();
  const [code, setCode] = useState('');
  const input = useRef<any>(null);
  const latest = history[0] ?? null;
  const okCount = history.filter((h) => h.ok).length;

  const submit = async () => { const c = code; setCode(''); await validate(c); input.current?.focus(); };
  useEffect(() => { input.current?.focus(); }, []);

  return (
    <View style={styles.deskWrap}>
      <View style={styles.deskMain}>
        <View>
          <Text style={styles.deskTitle}>Entry gate</Text>
          <Text style={styles.deskSub}>Scan with a USB barcode reader, or type the code and press Enter.</Text>
        </View>

        <View style={styles.deskInputRow}>
          <Icon name="hash" size={20} color={colors.muted} />
          <TextInput ref={input} value={code} onChangeText={setCode} autoFocus autoCapitalize="none" autoCorrect={false} placeholder="Scan or type ticket code…" placeholderTextColor={colors.muted} onSubmitEditing={submit} style={[styles.deskInput, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]} />
          <Button title="Validate" onPress={submit} loading={busy} disabled={!code.trim()} />
        </View>

        <View style={[styles.deskResult, latest ? { backgroundColor: latest.ok ? colors.successSoft : colors.dangerSoft, borderColor: latest.ok ? colors.success : colors.danger } : null]}>
          {latest ? (
            <>
              <Icon name={latest.ok ? 'check-circle' : 'x-circle'} size={72} color={latest.ok ? colors.success : colors.danger} />
              <Text style={[styles.deskResultTitle, { color: latest.ok ? colors.success : colors.danger }]}>{latest.ok ? 'ENTRY ALLOWED' : 'NOT VALID'}</Text>
              <Text style={styles.deskResultText}>{latest.message}</Text>
              {latest.detail ? <Text style={[styles.deskResultText, { fontWeight: '700', color: colors.text }]}>{latest.detail}</Text> : null}
              <Text style={styles.deskCode}>{short(latest.code)} · {clock(latest.at)}</Text>
            </>
          ) : (
            <>
              <Icon name="camera" size={56} color={colors.muted} />
              <Text style={styles.deskResultTitle}>Ready to scan</Text>
              <Text style={styles.deskResultText}>Results show here in big letters so the gate is easy to read from a distance.</Text>
            </>
          )}
        </View>
      </View>

      <View style={styles.deskSide}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={[styles.count, { backgroundColor: colors.successSoft }]}><Text style={[styles.countNum, { color: colors.success }]}>{okCount}</Text><Text style={styles.countLabel}>Admitted</Text></View>
          <View style={[styles.count, { backgroundColor: colors.dangerSoft }]}><Text style={[styles.countNum, { color: colors.danger }]}>{history.length - okCount}</Text><Text style={styles.countLabel}>Rejected</Text></View>
        </View>
        <Text style={styles.deskHead}>Recent scans</Text>
        <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator>
          {history.length === 0 ? <Text style={styles.deskSub}>Nothing scanned yet.</Text> : history.map((h) => (
            <View key={h.id} style={styles.logRow}>
              <Icon name={h.ok ? 'check-circle' : 'x-circle'} size={18} color={h.ok ? colors.success : colors.danger} />
              <View style={{ flex: 1 }}>
                <Text style={styles.logCode}>{short(h.code)}</Text>
                <Text style={styles.logMsg} numberOfLines={1}>{h.ok ? (h.detail || h.message) : h.message}</Text>
              </View>
              <Text style={styles.logTime}>{clock(h.at)}</Text>
            </View>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

export function MobileScanner() {
  return <Guard roles={['STAFF', 'ADMIN']}><MobileScannerBody /></Guard>;
}
export function DesktopScanner() {
  return <Guard roles={['STAFF', 'ADMIN']}><DesktopScannerBody /></Guard>;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32 },
  permTitle: { color: '#fff', fontSize: 20, fontWeight: '800' },
  permText: { color: 'rgba(255,255,255,0.7)', textAlign: 'center', marginBottom: 8 },
  frameWrap: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 18 },
  frame: { width: 250, height: 250, borderRadius: 28, borderWidth: 4, borderColor: 'rgba(255,255,255,0.9)' },
  frameHint: { color: '#fff', fontWeight: '700', backgroundColor: 'rgba(0,0,0,0.5)', paddingHorizontal: 14, paddingVertical: 7, borderRadius: radius.pill, overflow: 'hidden' },
  result: { position: 'absolute', left: 16, right: 16, top: 16, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, borderRadius: radius.lg, ...shadow.lift },
  resultTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  resultText: { color: 'rgba(255,255,255,0.92)', fontSize: 14, marginTop: 2 },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, gap: 12 },
  count: { flex: 1, borderRadius: radius.md, padding: 12, alignItems: 'center' },
  countNum: { fontSize: 26, fontWeight: '800' },
  countLabel: { fontSize: 12, color: colors.textSoft, fontWeight: '700' },
  input: { flex: 1, height: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, color: colors.text, backgroundColor: colors.bg },

  deskWrap: { flex: 1, flexDirection: 'row', backgroundColor: desk.workspace, padding: 24, gap: 20 },
  deskMain: { flex: 1, gap: 18 },
  deskTitle: { fontSize: 22, fontWeight: '800', color: colors.text },
  deskSub: { color: colors.muted, fontSize: 13, marginTop: 4 },
  deskInputRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 2, borderColor: colors.primary, paddingLeft: 16, paddingRight: 8, paddingVertical: 8 },
  deskInput: { flex: 1, fontSize: 18, fontWeight: '700', color: colors.text, paddingVertical: 8 },
  deskResult: { flex: 1, minHeight: 260, borderRadius: radius.xl, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
  deskResultTitle: { fontSize: 34, fontWeight: '800', color: colors.text, letterSpacing: -0.5 },
  deskResultText: { fontSize: 16, color: colors.textSoft, textAlign: 'center', maxWidth: 420 },
  deskCode: { fontSize: 13, color: colors.muted, marginTop: 6 },
  deskSide: { width: 320, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 16, gap: 12 },
  deskHead: { fontSize: 13, fontWeight: '800', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.8 },
  logRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border },
  logCode: { fontWeight: '800', color: colors.text, fontSize: 13 },
  logMsg: { color: colors.muted, fontSize: 12 },
  logTime: { color: colors.muted, fontSize: 12 },
});
