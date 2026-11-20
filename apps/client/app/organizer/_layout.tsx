import React from 'react';
import { Slot } from 'expo-router';
import { DashboardShell } from '../../components/Dashboard';
import { Guard } from '../../components/Guard';

export default function OrganizerLayout() {
  return (
    <DashboardShell
      title="Organizer"
      subtitle="Manage your events"
      items={[
        { label: 'Overview', to: '/organizer', icon: 'home', exact: true },
        { label: 'Events', to: '/organizer/events', icon: 'calendar' },
        { label: 'Venues', to: '/organizer/venues', icon: 'map-pin' },
        { label: 'Staff team', to: '/organizer/staff', icon: 'users' },
      ]}
    >
      <Guard roles={['ORGANIZER', 'ADMIN']}><Slot /></Guard>
    </DashboardShell>
  );
}
