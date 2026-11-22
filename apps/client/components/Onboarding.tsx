import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getMode } from '../lib/mode';
import { getItem, setItem } from '../lib/storage';
import { colors, radius } from '../lib/theme';
import { BrandLogo } from './Brand';
import { Button } from './ui';
import { Icon, IconName } from './Icon';

const KEY = 'onboarded';

interface Slide { icon: IconName; title: string; text: string; colors: [string, string]; chips: { icon: IconName; label: string }[] }

const SLIDES: Slide[] = [
  {
    icon: 'search', colors: ['#e11d48', '#9f1239'], title: 'Find events you will love',
    text: 'Concerts, tech talks, sports and more. Search, filter by category, and see what is on near you.',
    chips: [{ icon: 'music', label: 'Music' }, { icon: 'cpu', label: 'Tech' }, { icon: 'flag', label: 'Sports' }],
  },
  {
    icon: 'grid', colors: ['#7c3aed', '#4c1d95'], title: 'Pick your exact seat',
    text: 'See the live seat map, choose where you sit, and watch seats update in real time as others book.',
    chips: [{ icon: 'clock', label: '10 min hold' }, { icon: 'zap', label: 'Live map' }],
  },
  {
    icon: 'smartphone', colors: ['#0891b2', '#155e75'], title: 'Tickets that live on your phone',
    text: 'Pay securely and get a QR ticket straight away, with your name on it. Show it at the door and walk in.',
    chips: [{ icon: 'check-circle', label: 'Instant QR' }, { icon: 'user', label: 'Your name' }],
  },
  {
    icon: 'message-circle', colors: ['#ea580c', '#9a3412'], title: 'Join in during the event',
    text: 'Vote in live polls, ask questions and upvote others, then rate the event and get your certificate.',
    chips: [{ icon: 'bar-chart-2', label: 'Live polls' }, { icon: 'award', label: 'Certificate' }],
  },
  {
    icon: 'briefcase', colors: ['#059669', '#065f46'], title: 'Hosting an event?',
    text: 'Organizers can sell tickets, run the box office, scan entry with staff, and follow sales and ratings live.',
    chips: [{ icon: 'dollar-sign', label: 'Sales' }, { icon: 'maximize', label: 'QR scan' }],
  },
];

/** True when this is a fresh install of the phone or Windows app: show the intro once. */
export function useShowOnboarding(): { show: boolean | null; finish: () => void } {
  const [show, setShow] = useState<boolean | null>(null);
  useEffect(() => {
    if (getMode() === 'website') { setShow(false); return; }
    let alive = true;
    (async () => {
      const [done, token] = await Promise.all([getItem(KEY), getItem('token')]);
      if (!alive) return;
      // someone who is already signed in has used the app before this intro existed
      if (!done && token) await setItem(KEY, '1');
      setShow(!done && !token);
    })();
    return () => { alive = false; };
  }, []);
  const finish = () => { setShow(false); void setItem(KEY, '1'); };
  return { show, finish };
}

const drag = { WebkitAppRegion: 'drag' } as any;
const noDrag = { WebkitAppRegion: 'no-drag' } as any;

/** First-launch intro: swipe (phone) or use the arrows/keys (desktop) through what the app does, then enter. */
export function Onboarding({ onDone }: { onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const desktop = getMode() === 'desktop';
  const [index, setIndex] = useState(0);
  const [areaH, setAreaH] = useState(0); // a horizontal scroller does not stretch its pages vertically
  const scroller = useRef<any>(null);
  const last = index === SLIDES.length - 1;

  const go = (i: number) => {
    const n = Math.max(0, Math.min(SLIDES.length - 1, i));
    setIndex(n);
    scroller.current?.scrollTo({ x: n * width, animated: true });
  };

  // desktop keyboard: arrows to move, Enter for next/finish, Esc to skip
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(index + 1);
      else if (e.key === 'ArrowLeft') go(index - 1);
      else if (e.key === 'Enter') (last ? onDone() : go(index + 1));
      else if (e.key === 'Escape') onDone();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const iconSize = Math.min(210, Math.max(130, height * 0.26));

  return (
    <View style={[styles.root, { paddingTop: desktop ? 0 : insets.top, paddingBottom: Math.max(insets.bottom, 16) }]}>
      {desktop ? <View style={[styles.dragBar, drag]} /> : null}
      <View style={[styles.top, desktop && { paddingTop: 12, paddingRight: 150 }]}>
        <View style={noDrag}><BrandLogo size="md" /></View>
        {!last && (
          <Pressable onPress={onDone} hitSlop={10} style={noDrag} accessibilityRole="button" accessibilityLabel="Skip intro">
            <Text style={styles.skip}>Skip</Text>
          </Pressable>
        )}
      </View>

      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        style={{ flex: 1 }}
        contentContainerStyle={{ height: areaH || '100%' }}
        onLayout={(e) => setAreaH(e.nativeEvent.layout.height)}
      >
        {SLIDES.map((s) => (
          <View key={s.title} style={[styles.page, { width, height: areaH || undefined }]}>
            <View style={styles.content}>
              <LinearGradient colors={s.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.art, { width: iconSize, height: iconSize, borderRadius: iconSize * 0.28 }]}>
                <View style={[styles.ring, { width: iconSize * 0.74, height: iconSize * 0.74, borderRadius: iconSize * 0.37 }]} />
                <Icon name={s.icon} size={iconSize * 0.4} color="#fff" />
              </LinearGradient>
              <View style={styles.chips}>
                {s.chips.map((c) => (
                  <View key={c.label} style={styles.chip}>
                    <Icon name={c.icon} size={13} color={s.colors[0]} />
                    <Text style={[styles.chipText, { color: s.colors[1] }]}>{c.label}</Text>
                  </View>
                ))}
              </View>
              <Text style={styles.title}>{s.title}</Text>
              <Text style={styles.text}>{s.text}</Text>
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={styles.footer}>
        <View style={styles.dots}>
          {SLIDES.map((s, i) => (
            <Pressable key={s.title} onPress={() => go(i)} hitSlop={8} accessibilityLabel={`Go to slide ${i + 1}`}>
              <View style={[styles.dot, i === index && styles.dotActive]} />
            </Pressable>
          ))}
        </View>
        <View style={styles.actions}>
          {desktop && index > 0 ? <Button title="Back" variant="ghost" onPress={() => go(index - 1)} /> : null}
          <Button
            title={last ? 'Get started' : 'Next'}
            size="lg"
            iconRight={last ? undefined : 'arrow-right'}
            onPress={() => (last ? onDone() : go(index + 1))}
            style={{ minWidth: 190 }}
          />
        </View>
        {desktop ? <Text style={styles.hint}>Use the arrow keys, Enter to continue, Esc to skip</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  dragBar: { position: 'absolute', top: 0, left: 0, right: 0, height: 52 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 22, paddingTop: 10 },
  skip: { fontSize: 15, fontWeight: '700', color: colors.muted },
  page: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  content: { width: '100%', maxWidth: 520, alignItems: 'center', gap: 16 },
  art: { alignItems: 'center', justifyContent: 'center', marginBottom: 6, overflow: 'hidden' },
  ring: { position: 'absolute', borderWidth: 2, borderColor: 'rgba(255,255,255,0.28)' },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.surfaceAlt, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { fontSize: 12, fontWeight: '800' },
  title: { fontSize: 28, fontWeight: '800', color: colors.text, textAlign: 'center', letterSpacing: -0.5, marginTop: 6 },
  text: { fontSize: 16, lineHeight: 24, color: colors.muted, textAlign: 'center' },
  footer: { alignItems: 'center', gap: 16, paddingHorizontal: 24, paddingTop: 10 },
  dots: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.border },
  dotActive: { width: 26, backgroundColor: colors.primary },
  actions: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  hint: { fontSize: 12, color: colors.muted },
});
