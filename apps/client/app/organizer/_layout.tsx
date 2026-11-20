import React from 'react';
import { Slot } from 'expo-router';
import { DashboardShell } from '../../components/Dashboard';
import { Guard } from '../../components/Guard';
import { useAuth } from '../../lib/auth';

export default function OrganizerLayout() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  return (
    <DashboardShell
      title={isAdmin ? 'Admin' : 'Organizer'}
      subtitle={isAdmin ? 'Platform management' : 'Manage your events'}
      items={
        isAdmin
          ? [
              { label: 'Overview', to: '/admin', icon: 'home', exact: true },
              { label: 'Users', to: '/admin/users', icon: 'users' },
              { label: 'Role requests', to: '/admin/requests', icon: 'user-check' },
              { label: 'Events', to: '/admin/events', icon: 'calendar' },
              { label: 'Venues', to: '/organizer/venues', icon: 'map' },
              { label: 'Bookings', to: '/admin/bookings', icon: 'shopping-bag' },
              { label: 'Payouts', to: '/admin/payouts', icon: 'dollar-sign' },
              { label: 'Reports', to: '/admin/reports', icon: 'bar-chart-2' },
            ]
          : [
              { label: 'Overview', to: '/organizer', icon: 'home', exact: true },
              { label: 'Events', to: '/organizer/events', icon: 'calendar' },
              { label: 'Venues', to: '/organizer/venues', icon: 'map-pin' },
              { label: 'Staff team', to: '/organizer/staff', icon: 'users' },
              { label: 'Payouts', to: '/organizer/payouts', icon: 'dollar-sign' },
              { label: 'Box office', to: '/staff/box-office', icon: 'monitor' },
            ]
      }
    >
      <Guard roles={['ORGANIZER', 'ADMIN']}><Slot /></Guard>
    </DashboardShell>
  );
}
