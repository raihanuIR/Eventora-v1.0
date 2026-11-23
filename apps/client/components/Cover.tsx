import React, { useEffect, useRef, useState } from 'react';
import { Animated, Image, Platform, StyleSheet, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, motion } from '../lib/theme';
import { PosterArt } from './PosterArt';

/** Image shapes used across the app. */
export const ratio = { card: 16 / 9, hero: 21 / 9, heroMobile: 4 / 3, poster: 4 / 5 } as const;

/**
 * Event / venue artwork. A photo when there is one and it loads (fades in, with a shade so text on top stays readable),
 * otherwise a generated poster. `seed` (event or venue id) keeps each poster different and stable.
 */
export function Cover({
  category, imageUrl, height = 160, children, style, hovered = false, shade = true, seed,
}: {
  category?: string | null; imageUrl?: string | null; height?: number; iconSize?: number;
  children?: React.ReactNode; style?: ViewStyle; hovered?: boolean; shade?: boolean; seed?: string | number | null;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => { setFailed(false); setLoaded(false); fade.setValue(0); }, [imageUrl, fade]);
  useEffect(() => {
    if (loaded) Animated.timing(fade, { toValue: 1, duration: motion.base, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [loaded, fade]);

  const photo = !!imageUrl && !failed;
  const zoom: any = Platform.OS === 'web'
    ? { transform: [{ scale: hovered ? 1.05 : 1 }], transitionProperty: 'transform', transitionDuration: '500ms', transitionTimingFunction: 'ease' }
    : null;
  return (
    <View style={[{ height, overflow: 'hidden', backgroundColor: colors.ink }, style]}>
      <View style={StyleSheet.absoluteFill}><PosterArt category={category} seed={seed ?? imageUrl ?? category ?? 'x'} /></View>
      {photo ? (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }, zoom]}>
          <Image source={{ uri: imageUrl! }} style={StyleSheet.absoluteFill} resizeMode="cover" onLoad={() => setLoaded(true)} onError={() => setFailed(true)} />
        </Animated.View>
      ) : null}
      {photo && shade ? <LinearGradient colors={['rgba(15,13,20,0)', 'rgba(15,13,20,0.75)']} style={StyleSheet.absoluteFill} pointerEvents="none" /> : null}
      {children}
    </View>
  );
}
