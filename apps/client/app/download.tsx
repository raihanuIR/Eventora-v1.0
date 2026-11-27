import React, { useEffect, useMemo, useState } from 'react';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { api, type DownloadAsset } from '../lib/api';
import { formatDate } from '../lib/format';
import { RELEASES_REPO } from '../lib/site';
import { colors, radius, shadow } from '../lib/theme';
import { useBreakpoint } from '../hooks/useBreakpoint';
import { Container, Page, PageHero, Section } from '../components/Layout';
import { Icon, IconName } from '../components/Icon';
import { Badge, Button } from '../components/ui';
import { Band, Heading, PHOTO, PhotoCredits, Shot, SHOT } from '../components/landing/parts';

type Asset = DownloadAsset;
type Found = { windows: Asset | null; android: Asset | null };
type State = { status: 'loading' } | { status: 'error' } | ({ status: 'ready' } & Found);

const RELEASES_PAGE = `https://github.com/${RELEASES_REPO}/releases`;

const mb = (bytes: number) => `${(bytes / 1048576).toFixed(0)} MB`;

function detectDevice(): 'android' | 'windows' | 'other' {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return 'other';
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return 'android';
  if (/windows/i.test(ua)) return 'windows';
  return 'other';
}

function open(url: string) {
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.href = url;
  else Linking.openURL(url).catch(() => undefined);
}

function DownloadCard({
  icon, title, subtitle, asset, state, steps, note, recommended, qr,
}: {
  icon: IconName; title: string; subtitle: string; asset: Asset | null; state: State['status']; steps: string[];
  note: string; recommended: boolean; qr?: boolean;
}) {
  const { isPhone } = useBreakpoint();
  const missing = state === 'ready' && !asset;
  return (
    <View style={[styles.card, recommended && { borderColor: colors.primary }]}>
      <View style={styles.cardHead}>
        <View style={styles.iconBox}><Icon name={icon} size={26} color={colors.primary} /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>{title}</Text>
          <Text style={styles.cardSub}>{subtitle}</Text>
        </View>
        {recommended ? <Badge label="For your device" tone="primary" /> : null}
      </View>

      {state === 'loading' ? <Text style={styles.meta}>Checking for the latest version…</Text> : null}
      {asset ? (
        <>
          <Text style={styles.meta}>{asset.version ? `Version ${asset.version}` : 'Latest build'} · {mb(asset.size)} · released {formatDate(asset.published.slice(0, 10))}</Text>
          <Button title={`Download for ${title}`} icon="download" size="lg" onPress={() => open(asset.url)} />
        </>
      ) : null}
      {missing ? <Text style={styles.meta}>This download isn't published yet. Check back soon.</Text> : null}
      {state === 'error' ? (
        <>
          <Text style={styles.meta}>We couldn't check the latest version right now.</Text>
          <Button title="Open the downloads page" icon="external-link" variant="secondary" onPress={() => open(RELEASES_PAGE)} />
        </>
      ) : null}

      {qr && asset && !isPhone && Platform.OS === 'web' ? (
        <View style={styles.qrRow}>
          <View style={styles.qrBox}><QRCode value={asset.url} size={96} backgroundColor="#fff" /></View>
          <Text style={[styles.meta, { flex: 1 }]}>On a computer? Scan this with your phone's camera to download the app there.</Text>
        </View>
      ) : null}

      <View style={{ gap: 6 }}>
        <Text style={styles.stepsTitle}>How to install</Text>
        {steps.map((s, i) => (
          <View key={i} style={styles.stepRow}>
            <Text style={styles.stepNum}>{i + 1}</Text>
            <Text style={styles.stepText}>{s}</Text>
          </View>
        ))}
      </View>
      <View style={styles.note}>
        <Icon name="info" size={14} color={colors.muted} />
        <Text style={styles.noteText}>{note}</Text>
      </View>
    </View>
  );
}

export default function Download() {
  const { isPhone } = useBreakpoint();
  const [state, setState] = useState<State>({ status: 'loading' });
  const device = useMemo(detectDevice, []);

  useEffect(() => {
    let alive = true;
    api.downloads()
      .then((d) => alive && setState(d.unavailable ? { status: 'error' } : { status: 'ready', windows: d.windows, android: d.android }))
      .catch(() => alive && setState({ status: 'error' }));
    return () => { alive = false; };
  }, []);

  const found: Found = state.status === 'ready' ? state : { windows: null, android: null };
  const windows = (
    <DownloadCard
      key="win"
      icon="monitor"
      title="Windows"
      subtitle="Desktop app with box office, scanning and printing"
      asset={found.windows}
      state={state.status}
      recommended={device === 'windows'}
      steps={['Download the installer and open it.', 'If Windows shows "Windows protected your PC", click More info, then Run anyway.', 'Follow the installer, then open Eventora from the Start menu.']}
      note="The installer is not code-signed yet, so Windows may warn you the first time. The app updates itself afterwards."
    />
  );
  const android = (
    <DownloadCard
      key="and"
      icon="smartphone"
      title="Android"
      subtitle="Browse events, pick seats and keep your QR tickets on your phone"
      asset={found.android}
      state={state.status}
      recommended={device === 'android'}
      qr
      steps={['Download the APK file on your phone.', 'Open it. If Android asks, allow installs from this browser or file manager.', 'Tap Install, then open Eventora.']}
      note='This app is not on the Play Store, so Android shows an "install unknown apps" prompt. Only install it from this page.'
    />
  );
  const cards = device === 'android' ? [android, windows] : [windows, android];

  return (
    <Page>
      <PageHero
        title="Get the Eventora app"
        subtitle="Download the Windows desktop app or the Android app. Both always link to the newest version."
        crumbs={[{ label: 'Home', to: '/' }, { label: 'Download' }]}
        photo={PHOTO.stage}
        photoLabel="Performers on a lit stage"
      />
      <Section>
        <Container max={980}>
          <View style={[styles.grid, isPhone && { flexDirection: 'column' }]}>
            {cards.map((c) => <View key={c.key as string} style={{ flex: 1 }}>{c}</View>)}
          </View>
          <Text style={styles.foot}>
            Prefer the browser? Eventora works on any device at this website, with no install. Need an older version? See{' '}
            <Text style={styles.footLink} onPress={() => open(RELEASES_PAGE)}>all releases</Text>.
          </Text>
        </Container>
      </Section>
      <Band color={colors.ink}>
        <Heading light title="The same seats on every screen" text="Book on the web or your phone; your tickets follow your account." />
        <View style={{ flexDirection: isPhone ? 'column' : 'row', alignItems: 'center', gap: 24 }}>
          {!isPhone && <Shot shot={SHOT.seats} label="Eventora seat map on a computer" style={{ flex: 3.4 }} />}
          <Shot shot={SHOT.phone} label="The seat map in the phone layout" style={isPhone ? { width: '100%', maxWidth: 320 } : { flex: 1 }} />
        </View>
        <PhotoCredits light />
      </Band>
    </Page>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', gap: 20, alignItems: 'stretch' },
  card: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.border, padding: 22, gap: 16, ...shadow.card },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  iconBox: { width: 52, height: 52, borderRadius: 16, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 20, fontWeight: '600', color: colors.text },
  cardSub: { fontSize: 13, color: colors.muted, lineHeight: 19 },
  meta: { fontSize: 13, color: colors.muted, lineHeight: 19 },
  qrRow: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: 12 },
  qrBox: { padding: 6, backgroundColor: '#fff', borderRadius: radius.sm },
  stepsTitle: { fontSize: 13, fontWeight: '600', color: colors.text, textTransform: 'uppercase', letterSpacing: 0.5 },
  stepRow: { flexDirection: 'row', gap: 10 },
  stepNum: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.ink, color: '#fff', fontSize: 11, fontWeight: '600', textAlign: 'center', lineHeight: 20, overflow: 'hidden' },
  stepText: { flex: 1, fontSize: 14, color: colors.textSoft, lineHeight: 20 },
  note: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 },
  noteText: { flex: 1, fontSize: 12, color: colors.muted, lineHeight: 18 },
  foot: { marginTop: 22, fontSize: 14, color: colors.muted, textAlign: 'center', lineHeight: 22 },
  footLink: { color: colors.primary, fontWeight: '700' },
});
