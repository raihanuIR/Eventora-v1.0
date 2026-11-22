import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '../../../lib/auth';
import { getMode } from '../../../lib/mode';
import { colors } from '../../../lib/theme';
import { AppBar } from '../../../components/mobile/AppBar';
import { Container, Page } from '../../../components/Layout';
import { LiveEngage } from '../../../components/LiveEngage';
import { Button } from '../../../components/ui';

/** Live polls and Q&A for an event (ticket holders and the organizer). */
export default function LiveRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const eventId = Number(id);
  const router = useRouter();
  const { user, loading } = useAuth();
  const mobile = getMode() === 'mobile';

  const body = loading ? null : !user ? (
    <View style={{ gap: 12, alignItems: 'flex-start' }}>
      <Text style={styles.title}>Live Q&A and polls</Text>
      <Text style={styles.muted}>Sign in with the account that holds your ticket to join.</Text>
      <Button title="Sign in" onPress={() => router.push({ pathname: '/login', params: { next: `/events/${eventId}/live` } })} />
    </View>
  ) : (
    <View style={{ gap: 16 }}>
      <Text style={styles.title}>Live Q&A and polls</Text>
      <LiveEngage eventId={eventId} />
    </View>
  );

  if (mobile) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <AppBar title="Live" />
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>{body}</ScrollView>
      </View>
    );
  }
  return (
    <Page>
      <Container style={{ paddingVertical: 28, maxWidth: 760 } as any}>{body}</Container>
    </Page>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 24, fontWeight: '800', color: colors.text, letterSpacing: -0.3 },
  muted: { color: colors.muted, fontSize: 14 },
});
