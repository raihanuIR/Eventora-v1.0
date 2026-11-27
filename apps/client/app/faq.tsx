import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { FAQ } from '../lib/site';
import { colors } from '../lib/theme';
import { Page, PageHero } from '../components/Layout';
import { Accordion, Band, Heading, PHOTO, PhotoCredits } from '../components/landing/parts';
import { Button } from '../components/ui';

export default function FaqPage() {
  const router = useRouter();
  return (
    <Page>
      <PageHero title="Questions, answered" subtitle="Seats, tickets and payments." crumbs={[{ label: 'Home', to: '/' }, { label: 'FAQ' }]} photo={PHOTO.auditorium} photoLabel="An audience seated in a theatre facing a lit stage" />
      <Band>
        <View style={{ width: '100%', maxWidth: 860, alignSelf: 'center' }}><Accordion items={FAQ} /></View>
      </Band>
      <Band color={colors.gold}>
        <Heading title="Still need help?" text="Our team is happy to help with bookings and events."
          right={<Button title="Contact us" size="lg" variant="dark" onPress={() => router.push('/contact')} />} />
        <PhotoCredits />
      </Band>
    </Page>
  );
}
