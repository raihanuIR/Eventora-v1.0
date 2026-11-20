import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { User } from '@eventora/shared';
import { api, setAuthToken } from './api';
import { getItem, removeItem, setItem } from './storage';

interface AuthState {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signInWithGoogle: (payload: { access_token?: string; id_token?: string }) => Promise<void>;
  signUp: (data: { name: string; email: string; password: string; phone?: string }) => Promise<void>;
  signOut: () => Promise<void>;
  /** Replace the stored user after the profile is edited. */
  refresh: (u: User) => Promise<void>;
  /** Use a fresh session (for example after accepting a staff invitation). */
  adopt: (u: User, token: string) => Promise<void>;
  /** Re-read the account from the server (role changes apply straight away). */
  syncMe: () => Promise<void>;
}

const AuthContext = createContext<AuthState>(null as unknown as AuthState);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [token, saved] = await Promise.all([getItem('token'), getItem('user')]);
      if (token && saved) {
        setAuthToken(token);
        setUser(JSON.parse(saved));
        // the role may have changed since the last visit; a removed account signs out
        api.me().then(async (u) => { setUser(u); await setItem('user', JSON.stringify(u)); })
          .catch(async (e) => {
            if (e?.status === 401) { setAuthToken(null); setUser(null); await Promise.all([removeItem('token'), removeItem('user')]); }
          });
      }
      setLoading(false);
    })();
  }, []);

  const persist = useCallback(async (u: User, token: string) => {
    setAuthToken(token);
    setUser(u);
    await Promise.all([setItem('token', token), setItem('user', JSON.stringify(u))]);
  }, []);

  const value = useMemo<AuthState>(() => ({
    user,
    loading,
    signIn: async (email, password) => {
      const r = await api.login(email, password);
      await persist(r.user, r.token);
    },
    signInWithGoogle: async (payload) => {
      const r = await api.googleAuth(payload);
      await persist(r.user, r.token);
    },
    signUp: async (data) => {
      const r = await api.register(data);
      await persist(r.user, r.token);
    },
    refresh: async (u) => { setUser(u); await setItem('user', JSON.stringify(u)); },
    adopt: persist,
    syncMe: async () => { try { const u = await api.me(); setUser(u); await setItem('user', JSON.stringify(u)); } catch { /* offline: keep what we have */ } },
    signOut: async () => {
      setAuthToken(null);
      setUser(null);
      await Promise.all([removeItem('token'), removeItem('user')]);
    },
  }), [user, loading, persist]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
