import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient as SvgGradient, Path, Rect, Stop } from 'react-native-svg';
import { colors } from '../lib/theme';

/**
 * Custom Eventora geometric brand mark: a stylized ticket silhouette with a central stage spark.
 */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 36 36" fill="none">
      <Defs>
        <SvgGradient id="evGrad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={colors.primary} />
          <Stop offset="1" stopColor={colors.accent} />
        </SvgGradient>
      </Defs>
      <Rect width="36" height="36" rx="10" fill="url(#evGrad)" />
      {/* Ticket silhouette with side notches */}
      <Path
        d="M9 12.5C9 11.12 10.12 10 11.5 10H24.5C25.88 10 27 11.12 27 12.5V15.2C25.62 15.2 24.5 16.32 24.5 17.7C24.5 19.08 25.62 20.2 27 20.2V23.5C27 24.88 25.88 26 24.5 26H11.5C10.12 26 9 24.88 9 23.5V20.2C10.38 20.2 11.5 19.08 11.5 17.7C11.5 16.32 10.38 15.2 9 15.2V12.5Z"
        fill="#FFFFFF"
        fillOpacity="0.96"
      />
      {/* Four-point event spark inside the ticket */}
      <Path
        d="M18 13.4L19.15 16.55L22.3 17.7L19.15 18.85L18 22L16.85 18.85L13.7 17.7L16.85 16.55L18 13.4Z"
        fill="url(#evGrad)"
      />
    </Svg>
  );
}

export function BrandLogo({
  size = 'md',
  light = false,
  tag,
}: {
  size?: 'sm' | 'md' | 'lg';
  light?: boolean;
  tag?: string;
}) {
  const iconSize = size === 'sm' ? 28 : size === 'lg' ? 40 : 32;
  const fontSize = size === 'sm' ? 16 : size === 'lg' ? 24 : 20;

  return (
    <View style={styles.wrap}>
      <BrandMark size={iconSize} />
      <Text style={[styles.word, { fontSize, color: light ? '#ffffff' : colors.text }]}>
        Event<Text style={{ color: light ? '#fda4af' : colors.primary }}>ora</Text>
      </Text>
      {tag ? (
        <View style={[styles.tag, light && styles.tagLight]}>
          <Text style={[styles.tagText, light && { color: 'rgba(255,255,255,0.85)' }]}>{tag}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  word: { fontWeight: '800', letterSpacing: -0.6 },
  tag: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5, backgroundColor: colors.primarySoft },
  tagLight: { backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' },
  tagText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.7, textTransform: 'uppercase', color: colors.primary },
});
