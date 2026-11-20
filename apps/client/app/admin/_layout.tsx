import React from 'react';
import { Slot } from 'expo-router';
import { DashboardShell } from '../../components/Dashboard';
import { Guard } from '../../components/Guard';

export default function AdminLayout() {
  return (
    <DashboardShell
      title="Admin"
      subtitle="Platform management"
      items={[
        { label: 'Overview', to: '/admin', icon: 'home', exact: true },
        { label: 'Users', to: '/admin/users', icon: 'users' },
        { label: 'Role requests', to: '/admin/requests', icon: 'user-check' },
        { label: 'Events', to: '/admin/events', icon: 'calendar' },
        { label: 'Venues', to: '/organizer/venues', icon: 'map' },
        { label: 'Bookings', to: '/admin/bookings', icon: 'shopping-bag' },
        { label: 'Payouts', to: '/admin/payouts', icon: 'dollar-sign' },
        { label: 'Reports', to: '/admin/reports', icon: 'bar-chart-2' },
      ]}
    >
      <Guard roles={['ADMIN']}><Slot /></Guard>
    </DashboardShell>
  );
}
