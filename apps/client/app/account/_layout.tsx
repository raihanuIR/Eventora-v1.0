import React from 'react';
import { Slot, Stack } from 'expo-router';
import { getMode } from '../../lib/mode';
import { DashboardShell } from '../../components/Dashboard';
import { Guard } from '../../components/Guard';
import { useAuth } from '../../lib/auth';

export default function AccountLayout() {
  const { user } = useAuth();
  if (getMode() === 'mobile') return <Guard><Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} /></Guard>;
  const isAdmin = user?.role === 'ADMIN';
  return (
    <DashboardShell
      title={isAdmin ? 'Account' : 'My account'}
      subtitle={user?.email}
      items={
        isAdmin
          ? [
              { label: 'Profile & security', to: '/account/profile', icon: 'user' },
              { label: 'Admin dashboard', to: '/admin', icon: 'bar-chart-2', exact: true },
            ]
          : [
              { label: 'Overview', to: '/account', icon: 'home', exact: true },
              { label: 'My tickets', to: '/account/tickets', icon: 'tag' },
              { label: 'Orders', to: '/account/orders', icon: 'shopping-bag' },
              { label: 'Roles & invitations', to: '/account/roles', icon: 'user-check' },
              { label: 'Profile & security', to: '/account/profile', icon: 'user' },
            ]
      }
    >
      <Guard><Slot /></Guard>
    </DashboardShell>
  );
}
