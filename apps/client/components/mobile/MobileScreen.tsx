import React from 'react';
import { ScrollView, View } from 'react-native';
import { AppBar } from './AppBar';

/** A pushed screen in the mobile app: app bar plus a scrolling padded body. Wraps pages that were written for the website. */
export function MobileScreen({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ flex: 1 }}>
      <AppBar title={title} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 120 }} showsVerticalScrollIndicator={false}>{children}</ScrollView>
    </View>
  );
}
