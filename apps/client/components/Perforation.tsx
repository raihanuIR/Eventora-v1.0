import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '../lib/theme';

const NOTCH = 10; // radius of the half-circle cut-outs

/**
 * The ticket-edge: a dashed line with a half-circle cut-out at each end. Used on four things only: the ticket card,
 * the seat summary, the confirmation receipt and the printed ticket.
 * `notchColor` must match whatever sits behind the card (the page, a surface or ink), or the cut-outs show as dots.
 * Place it so its ends sit on the card's edges: for a horizontal line, give the parent no horizontal padding around it
 * (or use a negative margin of NOTCH).
 */
export function Perforation({ orientation = 'horizontal', notchColor = colors.bg, lineColor = colors.border }: {
  orientation?: 'horizontal' | 'vertical'; notchColor?: string; lineColor?: string;
}) {
  const horizontal = orientation === 'horizontal';
  return (
    <View style={horizontal ? styles.h : styles.v} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.notch, horizontal ? { left: -NOTCH } : { top: -NOTCH }, { backgroundColor: notchColor }]} />
      <View style={[horizontal ? styles.lineH : styles.lineV, { borderColor: lineColor }]} />
      <View style={[styles.notch, horizontal ? { right: -NOTCH } : { bottom: -NOTCH }, { backgroundColor: notchColor }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  h: { height: NOTCH * 2, justifyContent: 'center', alignSelf: 'stretch' },
  v: { width: NOTCH * 2, alignItems: 'center', alignSelf: 'stretch' },
  lineH: { height: 0, borderTopWidth: 2, borderStyle: 'dashed', marginHorizontal: NOTCH + 4 },
  lineV: { flex: 1, width: 0, borderLeftWidth: 2, borderStyle: 'dashed', marginVertical: NOTCH + 4 },
  notch: { position: 'absolute', width: NOTCH * 2, height: NOTCH * 2, borderRadius: NOTCH },
});
