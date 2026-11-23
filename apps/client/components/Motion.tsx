import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { colors, motion } from '../lib/theme';

const ease = Easing.bezier(...motion.ease);
const native = Platform.OS !== 'web';

/** Fades in and slides up a little. `index` staggers a list (60 ms each, at most 6). With reduced motion it only fades. */
export function FadeSlide({ index = 0, children, delay = 0, distance = 14, duration = motion.slow, step = 60 }: { index?: number; children: React.ReactNode; delay?: number; distance?: number; duration?: number; step?: number }) {
  const reduced = useReducedMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: reduced ? motion.fast : duration, delay: delay + Math.min(index, 6) * step, easing: ease, useNativeDriver: native }).start();
  }, [v, reduced, duration, delay, index, step]);
  return (
    <Animated.View style={{ opacity: v, transform: reduced ? [] : [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}

const PIECES = 24;
const PALETTE = [colors.primary, colors.gold, colors.ink];

/** A short burst of 24 confetti pieces falling and fading over about 1.2 seconds. Skipped with reduced motion. */
export function Confetti({ width = 360 }: { width?: number }) {
  const reduced = useReducedMotion();
  const t = useRef(new Animated.Value(0)).current;
  const pieces = useMemo(() => Array.from({ length: PIECES }, (_, i) => ({
    x: ((i * 37) % 100) / 100, drift: (((i * 53) % 100) / 100 - 0.5) * 80, size: 6 + (i % 4) * 2, color: PALETTE[i % PALETTE.length],
    rot: 120 + ((i * 29) % 240), delay: (i % 6) * 40, round: i % 3 === 0,
  })), []);
  useEffect(() => {
    if (reduced) return;
    Animated.timing(t, { toValue: 1, duration: 1200, easing: Easing.out(Easing.quad), useNativeDriver: native }).start();
  }, [t, reduced]);
  if (reduced) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden', zIndex: 5 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {pieces.map((p, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute', left: p.x * width, top: -10, width: p.size, height: p.round ? p.size : p.size * 0.45, borderRadius: p.round ? p.size : 2, backgroundColor: p.color,
            opacity: t.interpolate({ inputRange: [0, 0.15, 0.8, 1], outputRange: [0, 1, 1, 0] }),
            transform: [
              { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, 260 + p.delay] }) },
              { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, p.drift] }) },
              { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.rot}deg`] }) },
            ],
          }}
        />
      ))}
    </View>
  );
}
