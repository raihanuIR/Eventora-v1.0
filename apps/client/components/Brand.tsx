import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { colors } from '../lib/theme';

const LOGO_SRC = require('../assets/icon.png');

/**
 * Eventora brand mark using the Midnight Ribbon "E" app icon across Web, Desktop, and Mobile.
 */
export function BrandMark({ size = 28 }: { size?: number }) {
  const radius = Math.max(6, Math.round(size * 0.24));
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        overflow: 'hidden',
        backgroundColor: '#09090B',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.12)',
      }}
    >
      <Image source={LOGO_SRC} style={{ width: size, height: size }} resizeMode="cover" />
    </View>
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
        Event<Text style={{ color: light ? '#f472b6' : colors.primary }}>ora</Text>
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
