import React, { useState } from 'react';
import { Image, Platform, StyleSheet, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { categoryLook } from '../lib/theme';
import { Icon } from './Icon';

/**
 * Event / venue artwork. Uses the photo when there is one and it loads,
 * otherwise falls back to a category gradient with an icon.
 */
export function Cover({
  category, imageUrl, height = 160, iconSize = 56, children, style, hovered = false, shade = false,
}: {
  category?: string | null; imageUrl?: string | null; height?: number; iconSize?: number;
  children?: React.ReactNode; style?: ViewStyle; hovered?: boolean; shade?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const look = categoryLook(category);
  const photo = !!imageUrl && !failed;
  const zoom: any = Platform.OS === 'web'
    ? { transform: [{ scale: hovered ? 1.06 : 1 }], transitionProperty: 'transform', transitionDuration: '500ms', transitionTimingFunction: 'ease' }
    : null;
  return (
    <View style={[{ height, overflow: 'hidden', backgroundColor: look.colors[0] }, style]}>
      <LinearGradient colors={look.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      {photo ? (
        <Image source={{ uri: imageUrl! }} style={[StyleSheet.absoluteFill, zoom]} resizeMode="cover" onError={() => setFailed(true)} />
      ) : (
        <>
          <View style={[styles.blob, { right: -40, top: -40, width: 180, height: 180 }]} />
          <View style={[styles.blob, { left: -30, bottom: -70, width: 160, height: 160 }]} />
          <View style={{ ...(StyleSheet.absoluteFill as object), alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={look.icon} size={iconSize} color="rgba(255,255,255,0.9)" />
          </View>
        </>
      )}
      {shade && <LinearGradient colors={['rgba(11,16,32,0)', 'rgba(11,16,32,0.75)']} style={StyleSheet.absoluteFill} />}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  blob: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.14)' },
});
