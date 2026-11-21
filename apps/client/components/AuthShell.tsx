import React from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { colors, desk, radius, shadow } from '../lib/theme';
import { getMode } from '../lib/mode';
import { useBreakpoint } from '../hooks/useBreakpoint';
import { Icon, IconName } from './Icon';
import { BrandLogo, BrandMark } from './Brand';

const IMG = 'https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?w=1400&q=70&auto=format&fit=crop';

/** Split-screen frame shared by the login and register pages. */
export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: React.ReactNode; footer?: React.ReactNode }) {
  const router = useRouter();
  const { isDesktop } = useBreakpoint();
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const perks: { icon: IconName; text: string }[] = [
    { icon: 'map-pin', text: 'Pick your exact seat on a live map' },
    { icon: 'lock', text: 'Seats held for 10 minutes while you pay' },
    { icon: 'smartphone', text: 'QR tickets on your phone' },
  ];
  const mode = getMode();
  // Mobile app: brand header on top, form sheet below.
  if (mode === 'mobile') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.ink }}>
        <LinearGradient colors={['#18181b', '#881337', '#e11d48']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.mHead}>
          <Pressable onPress={goBack} style={styles.mBack} hitSlop={10}>
            <Icon name="arrow-left" size={20} color="#fff" />
          </Pressable>
          <BrandMark size={52} />
          <Text style={styles.mBrand}>Eventora</Text>
          <Text style={styles.mTag}>Pick your seat. Keep it.</Text>
        </LinearGradient>
        <ScrollView style={styles.mSheet} contentContainerStyle={{ padding: 24, gap: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>{title}</Text>
          <Text style={[styles.sub, { marginTop: -8 }]}>{subtitle}</Text>
          {children}
          <View style={{ alignItems: 'center', marginTop: 4 }}>{footer}</View>
        </ScrollView>
      </View>
    );
  }
  // Desktop software: a compact sign-in dialog centred in the window.
  if (mode === 'desktop') {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: desk.workspace }} contentContainerStyle={styles.deskWrap}>
        <View style={{ width: '100%', maxWidth: 420, gap: 14 }}>
          <Pressable onPress={goBack} style={({ hovered }: any) => [styles.backBtn, hovered && { backgroundColor: colors.surfaceAlt }]}>
            <Icon name="arrow-left" size={16} color={colors.text} />
            <Text style={styles.backText}>Back</Text>
          </Pressable>
          <View style={[styles.card, { maxWidth: 420 }]}>
            <View style={{ marginBottom: 4 }}>
              <BrandLogo size="md" tag="Desktop" />
            </View>
            <Text style={styles.title}>{title}</Text>
            <Text style={[styles.sub, { marginTop: -8 }]}>{subtitle}</Text>
            {children}
          </View>
          <View style={{ alignItems: 'center' }}>{footer}</View>
        </View>
      </ScrollView>
    );
  }

  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.bg }}>
      {isDesktop && (
        <View style={styles.brand}>
          <Image source={{ uri: IMG }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          <LinearGradient colors={['rgba(9,9,11,0.9)', 'rgba(76,5,25,0.8)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <View style={styles.brandInner}>
            <View style={{ marginBottom: 24 }}>
              <BrandLogo size="lg" light />
            </View>
            <Text style={styles.brandTitle}>{'Pick your seat.\nKeep it.'}</Text>
            <View style={{ gap: 14, marginTop: 24 }}>
              {perks.map((p) => (
                <View key={p.text} style={styles.perk}>
                  <View style={styles.perkIcon}><Icon name={p.icon} size={18} color="#fff" /></View>
                  <Text style={styles.perkText}>{p.text}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      )}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.formWrap}>
        <View style={styles.card}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.sub}>{subtitle}</Text>
          {children}
        </View>
        {footer}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  mHead: { paddingTop: 36, paddingBottom: 44, alignItems: 'center', gap: 6, position: 'relative' },
  mBack: { position: 'absolute', left: 16, top: 16, width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  mLogo: { width: 60, height: 60, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' },
  mBrand: { color: '#fff', fontSize: 28, fontWeight: '800', letterSpacing: -0.6, marginTop: 8 },
  mTag: { color: 'rgba(255,255,255,0.85)', fontSize: 14 },
  mSheet: { flex: 1, backgroundColor: colors.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, marginTop: -24 },
  dLogo: { width: 32, height: 32, borderRadius: 9, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  deskWrap: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  backText: { fontSize: 14, fontWeight: '700', color: colors.text },
  brand: { width: '44%', maxWidth: 620, overflow: 'hidden', backgroundColor: '#0b1020' },
  brandInner: { flex: 1, padding: 64, justifyContent: 'center' },
  brandTitle: { color: '#fff', fontSize: 52, lineHeight: 58, fontWeight: '800', letterSpacing: -1.5 },
  perk: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  perkIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  perkText: { color: 'rgba(255,255,255,0.92)', fontSize: 16, fontWeight: '500' },
  formWrap: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 20, gap: 16 },
  card: { width: '100%', maxWidth: 440, gap: 16, backgroundColor: colors.surface, borderRadius: radius.xl, padding: 32, borderWidth: 1, borderColor: colors.border, ...shadow.card },
  title: { fontSize: 28, fontWeight: '800', color: colors.text, letterSpacing: -0.7 },
  sub: { color: colors.muted, marginTop: -8, marginBottom: 4, fontSize: 15 },
});
