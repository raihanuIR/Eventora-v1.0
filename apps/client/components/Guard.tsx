import React, { useEffect } from 'react';
import { View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import type { Role } from '@eventora/shared';
import { useAuth } from '../lib/auth';
import { Button, EmptyState, Skeleton } from './ui';

/** Redirects to login when signed out, and blocks roles that are not allowed. */
export function Guard({ roles, children }: { roles?: Role[]; children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    if (!loading && !user) router.replace({ pathname: '/login', params: { next: path } });
  }, [loading, user, path]);

  if (loading || !user) {
    return <View style={{ padding: 24, gap: 12 }}><Skeleton height={28} width="30%" /><Skeleton height={180} /></View>;
  }
  if (roles && !roles.includes(user.role)) {
    return (
      <EmptyState
        icon="shield-off"
        title="You don't have access to this page"
        text={`This area is for ${roles.map((r) => r.toLowerCase()).join(' or ')} accounts.`}
        action={<Button title="Go home" onPress={() => router.replace('/')} />}
      />
    );
  }
  return <>{children}</>;
}
