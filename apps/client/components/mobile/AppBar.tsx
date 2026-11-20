import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { colors } from '../../lib/theme';
import { Icon, IconName } from '../Icon';

/** Top bar for pushed screens in the mobile app: back arrow, title, optional right action. */
export function AppBar({ title, back = true, right, onBack }: { title?: string; back?: boolean; right?: { icon: IconName; onPress: () => void }; onBack?: () => void }) {
  const router = useRouter();
  return (
    <View style={styles.bar}>
      {back ? (
        <Pressable onPress={() => (onBack ? onBack() : router.canGoBack() ? router.back() : router.replace('/'))} style={styles.btn} hitSlop={8} accessibilityLabel="Back">
          <Icon name="arrow-left" size={22} color={colors.text} />
        </Pressable>
      ) : <View style={styles.btn} />}
      <Text style={styles.title} numberOfLines={1}>{title}</Text>
      {right ? (
        <Pressable onPress={right.onPress} style={styles.btn} hitSlop={8}><Icon name={right.icon} size={21} color={colors.text} /></Pressable>
      ) : <View style={styles.btn} />}
    </View>
  );
}

/** Large screen title used on tab roots. */
export function LargeTitle({ title, subtitle, right }: { title: string; subtitle?: string; right?: React.ReactNode }) {
  return (
    <View style={styles.large}>
      <View style={{ flex: 1 }}>
        <Text style={styles.largeText}>{title}</Text>
        {subtitle ? <Text style={styles.sub}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', height: 56, paddingHorizontal: 8, backgroundColor: colors.bg },
  btn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '800', color: colors.text },
  large: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 },
  largeText: { fontSize: 30, fontWeight: '800', color: colors.text, letterSpacing: -0.8 },
  sub: { fontSize: 14, color: colors.muted, marginTop: 2 },
});
