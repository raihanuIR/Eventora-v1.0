import type { Role } from '@eventora/shared';
import type { IconName } from '../Icon';

export interface DeskNavItem { label: string; to: string; icon: IconName; exact?: boolean; hint?: string }
export interface DeskNavSection { title: string; items: DeskNavItem[] }

/** Sidebar structure for the Windows software. Depends on who is signed in. */
export function navFor(role: Role | null): DeskNavSection[] {
  const sections: DeskNavSection[] = [
    {
      title: 'Browse',
      items: [
        { label: 'Home', to: '/', icon: 'home', exact: true, hint: 'Start hub and overview' },
        { label: 'Events', to: '/events', icon: 'calendar', hint: 'Find events and book seats' },
        { label: 'Venues', to: '/venues', icon: 'map-pin' },
        { label: 'Eventora AI', to: '/ai', icon: 'zap', hint: 'Ask AI to find events & seats' },
      ],
    },
  ];
  if (role && role !== 'ADMIN') {
    sections.push({
      title: 'My account',
      items: [
        { label: 'My tickets', to: '/account/tickets', icon: 'tag' },
        { label: 'Orders', to: '/account/orders', icon: 'shopping-bag' },
        { label: 'Roles & invitations', to: '/account/roles', icon: 'user-check' },
      ],
    });
  }
  if (role === 'ORGANIZER') {
    sections.push({
      title: 'Organize',
      items: [
        { label: 'Dashboard', to: '/organizer', icon: 'home', exact: true },
        { label: 'My events', to: '/organizer/events', icon: 'layers' },
        { label: 'Manage venues', to: '/organizer/venues', icon: 'map' },
        { label: 'Staff team', to: '/organizer/staff', icon: 'users' },
        { label: 'Payouts', to: '/organizer/payouts', icon: 'dollar-sign' },
      ],
    });
  }
  if (role === 'ADMIN') {
    sections.push({
      title: 'Administration',
      items: [
        { label: 'Overview', to: '/admin', icon: 'bar-chart-2', exact: true },
        { label: 'Users', to: '/admin/users', icon: 'users' },
        { label: 'Role requests', to: '/admin/requests', icon: 'user-check' },
        { label: 'All events', to: '/admin/events', icon: 'calendar' },
        { label: 'Manage venues', to: '/organizer/venues', icon: 'map' },
        { label: 'Bookings', to: '/admin/bookings', icon: 'shopping-bag' },
        { label: 'Payouts', to: '/admin/payouts', icon: 'dollar-sign' },
        { label: 'Sales report', to: '/admin/reports', icon: 'trending-up' },
      ],
    });
  }
  if (role === 'STAFF' || role === 'ORGANIZER' || role === 'ADMIN') {
    sections.push({
      title: role === 'ADMIN' ? 'Support & gate' : 'Entry gate',
      items: [
        { label: 'Box office', to: '/staff/box-office', icon: 'monitor', hint: 'Counter sales, lookup & reprint' },
        ...(role === 'STAFF' || role === 'ADMIN'
          ? [{ label: 'Scan tickets', to: '/staff', icon: 'camera' as const, hint: 'Validate QR codes at the door' }]
          : []),
      ],
    });
  }
  return sections;
}

/** Extra pages reachable from the command palette. */
export const EXTRA_PAGES: DeskNavItem[] = [
  { label: 'Profile & security', to: '/account/profile', icon: 'user' },
  { label: 'How it works', to: '/how-it-works', icon: 'help-circle' },
  { label: 'FAQ', to: '/faq', icon: 'message-circle' },
  { label: 'Contact us', to: '/contact', icon: 'mail' },
  { label: 'About Eventora', to: '/about', icon: 'info' },
];
