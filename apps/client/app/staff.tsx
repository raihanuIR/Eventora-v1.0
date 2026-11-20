import React, { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { api } from '../lib/api';
import { colors, radius } from '../lib/theme';
import { Container, Page } from '../components/Layout';
import { Guard } from '../components/Guard';
import { Icon } from '../components/Icon';
import { Button, Card, Input } from '../components/ui';

type Result = { ok: boolean; message: string; detail?: string } | null;

// FR15: staff validate tickets. Camera scanning on Android; typing or a USB barcode scanner works everywhere.
function WebStaff() {
  return <Page footer={false}><Guard roles={['STAFF', 'ADMIN']}><Scanner /></Guard></Page>;
}

function Scanner() {
  const [permission, requestPermission] = useCameraPermissions();
  const [code, setCode] = useState('');
  const [result, setResult] = useState<Result>(null);
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(true);

  const validate = async (qr: string) => {
    if (!qr || busy) return;
    setBusy(true);
    try {
      const res = await api.validateTicket(qr);
      const detail = [res.customer_name, res.seat_type, res.seat].filter(Boolean).join(' · ');
      setResult({ ok: true, message: res.event ? `Valid — ${res.event}` : 'Valid ticket. Entry allowed.', detail: detail || undefined });
    } catch (e) {
      setResult({ ok: false, message: (e as Error).message });
    } finally {
      setBusy(false); setScanning(false); setCode('');
    }
  };

  const useCamera = Platform.OS !== 'web';

  return (
    <Container max={560} style={{ paddingTop: 28, paddingBottom: 32 }}>
      <Card style={{ gap: 16 }}>
        <View style={{ gap: 4 }}>
          <Text style={styles.title}>Validate tickets</Text>
          <Text style={styles.muted}>Scan the QR code, or type or scan the code with a barcode reader.</Text>
        </View>

        {useCamera && (permission?.granted ? (
          scanning && (
            <View style={styles.camera}>
              <CameraView style={{ flex: 1 }} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={({ data }) => validate(data)} />
            </View>
          )
        ) : (
          <Button title="Allow camera" icon="camera" onPress={requestPermission} />
        ))}

        <Input label="Ticket code" icon="hash" placeholder="Paste or scan the ticket code" value={code} onChangeText={setCode} autoCapitalize="none" onSubmitEditing={() => validate(code.trim())} />
        <Button title="Validate" size="lg" onPress={() => validate(code.trim())} loading={busy} disabled={!code.trim()} />

        {result && (
          <View style={[styles.result, { backgroundColor: result.ok ? colors.successSoft : colors.dangerSoft }]}>
            <Icon name={result.ok ? 'check-circle' : 'x-circle'} size={28} color={result.ok ? colors.success : colors.danger} />
            <Text style={[styles.resultText, { color: result.ok ? colors.success : colors.danger }]}>{result.message}</Text>
            {result.detail ? <Text style={[styles.muted, { textAlign: 'center', fontWeight: '700' }]}>{result.detail}</Text> : null}
          </View>
        )}
        {!scanning && <Button title="Scan next ticket" variant="dark" onPress={() => { setResult(null); setScanning(true); }} />}
      </Card>
    </Container>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 24, fontWeight: '800', color: colors.text, letterSpacing: -0.5 },
  muted: { color: colors.muted, fontSize: 14 },
  camera: { height: 300, borderRadius: radius.lg, overflow: 'hidden' },
  result: { padding: 18, borderRadius: radius.lg, alignItems: 'center', gap: 8 },
  resultText: { fontWeight: '800', textAlign: 'center', fontSize: 16 },
});

// switcher: each interface has its own scanner screen
import { getMode } from '../lib/mode';
import { DesktopScanner, MobileScanner } from '../views/Scanner';
export default function StaffRoute() {
  const mode = getMode();
  return mode === 'mobile' ? <MobileScanner /> : mode === 'desktop' ? <DesktopScanner /> : <WebStaff />;
}
