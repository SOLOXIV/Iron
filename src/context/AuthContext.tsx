import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { log as diag } from '../lib/diagnostics';
import type { Profile } from '../types/database';

type AuthContextValue = {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  userId: string | undefined;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).single();
  if (error) return null;
  return data as Profile;
}

async function ensureProfile(user: User): Promise<void> {
  const meta = user.user_metadata ?? {};
  const email = user.email ?? '';
  const first = (meta.first_name ?? meta.name ?? 'User').toString().trim() || 'User';
  const last = (meta.last_name ?? '').toString().trim() || '';
  let username = (meta.username ?? '').toString().trim().toLowerCase();
  if (!username) {
    const local = email.split('@')[0] ?? 'user';
    username = local.replace(/[^a-z0-9_]/gi, '').toLowerCase().slice(0, 16) || 'user';
    username = username + '_' + user.id.replace(/-/g, '').slice(0, 8);
  }
  await supabase.from('profiles').upsert(
    {
      id: user.id,
      email: email || user.id + '@temp.local',
      first_name: first,
      last_name: last,
      username,
    },
    { onConflict: 'id' }
  );
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfileForUser = useCallback(async (userId: string, user: User) => {
    diag('Auth', 'loadProfileForUser start', 'info', { userId });
    try {
      let p = await fetchProfile(userId);
      if (!p) {
        diag('Auth', 'fetchProfile empty, ensureProfile', 'info');
        await ensureProfile(user);
        p = await fetchProfile(userId);
      }
      setProfile(p);
      diag('Auth', 'loadProfileForUser done', 'info', { hasProfile: !!p });
    } catch (e) {
      diag('Auth', 'loadProfileForUser error', 'error', { err: String(e) });
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    diag('Auth', 'init start');
    const url = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim();
    let supabaseHost: string | null = null;
    try {
      if (url) supabaseHost = new URL(url).hostname;
    } catch {
      // ignore invalid URL
    }
    diag('Auth', 'init', 'info', {
      supabaseConfigured: isSupabaseConfigured(),
      hasSupabaseUrl: !!url,
      supabaseHost,
    });

    // Use getSession() to read the stored session immediately and show the app.
    // Do NOT call refreshSession() here — it holds an internal auth lock that blocks
    // ALL REST queries (connections, profiles, etc.) until it fully completes (including
    // persisting the new session via storage.setItem). The Supabase client's built-in
    // autoRefreshToken: true handles token refresh automatically in the background.
    diag('Auth', 'getSession...');
    supabase.auth.getSession().then(({ data: { session: stored } }) => {
      diag('Auth', 'getSession done', 'info', { hasUser: !!stored?.user });
      setSession(stored);
      if (stored?.user?.id) {
        setTimeout(() => loadProfileForUser(stored.user!.id, stored.user!), 0);
      } else {
        setProfile(null);
      }
      setLoading(false);
    }).catch((e) => {
      diag('Auth', 'getSession error', 'error', { err: String(e) });
      setSession(null);
      setProfile(null);
      setLoading(false);
    });

    // Listen for auth state changes (sign-in, sign-out, token refresh).
    // Do NOT await or call Supabase REST inside this handler — the auth client may
    // hold a lock while notifying, causing deadlock. Defer profile loading via setTimeout.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, s) => {
      diag('Auth', `onAuthStateChange: ${event}`, 'info', { hasUser: !!s?.user });
      setSession(s);
      setLoading(false);

      if (s?.user?.id) {
        const userId = s.user.id;
        const user = s.user;
        setTimeout(() => loadProfileForUser(userId, user), 0);
      } else {
        setProfile(null);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [loadProfileForUser]);

  const signOut = useCallback(async () => {
    try {
      await Promise.race([
        supabase.auth.signOut({ scope: 'local' }),
        new Promise<void>((resolve) => setTimeout(resolve, 3000)),
      ]);
    } finally {
      setSession(null);
      setProfile(null);
    }
  }, []);

  const value: AuthContextValue = {
    session,
    profile,
    loading,
    userId: session?.user?.id,
    signOut,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
