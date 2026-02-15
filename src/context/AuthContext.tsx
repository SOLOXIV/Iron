import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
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
    let done = false;
    diag('Auth', 'init start');
    const timeout = setTimeout(() => {
      if (done) return;
      diag('Auth', '8s timeout fired (fail-safe)', 'warn');
      done = true;
      setSession(null);
      setProfile(null);
      setLoading(false);
    }, 8000);

    (async () => {
      try {
        diag('Auth', 'getSession...');
        const { data: { session: stored } } = await supabase.auth.getSession();
        diag('Auth', 'getSession done', 'info', { hasUser: !!stored?.user });
        if (done) return;
        if (!stored?.user) {
          done = true;
          clearTimeout(timeout);
          setSession(null);
          setProfile(null);
          setLoading(false);
          return;
        }
        diag('Auth', 'refreshSession...');
        const { data: { session: s }, error } = await supabase.auth.refreshSession();
        diag('Auth', 'refreshSession done', 'info', { ok: !error && !!s?.user, err: error?.message });
        if (done) return;
        if (error || !s?.user) {
          await supabase.auth.signOut({ scope: 'local' });
          done = true;
          clearTimeout(timeout);
          setSession(null);
          setProfile(null);
          setLoading(false);
          return;
        }
        setSession(s);
        if (s?.user?.id) {
          loadProfileForUser(s.user.id, s.user); // fire-and-forget; don't block loading
        } else {
          setProfile(null);
        }
        done = true;
        clearTimeout(timeout);
        setLoading(false);
      } catch (e) {
        diag('Auth', 'init catch', 'error', { err: String(e) });
        if (!done) {
          done = true;
          clearTimeout(timeout);
          setSession(null);
          setProfile(null);
          setLoading(false);
        }
      }
      if (!done) {
        done = true;
        clearTimeout(timeout);
        setLoading(false);
      }
    })().catch(() => {
      if (!done) {
        done = true;
        clearTimeout(timeout);
        setSession(null);
        setProfile(null);
        setLoading(false);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, s) => {
      diag('Auth', `onAuthStateChange: ${event}`, 'info', { hasUser: !!s?.user });
      setSession(s);
      if (s?.user?.id) {
        try {
          let p = await fetchProfile(s.user.id);
          if (!p) {
            await ensureProfile(s.user);
            p = await fetchProfile(s.user.id);
          }
          setProfile(p);
        } catch {
          setProfile(null);
        }
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => {
      subscription.unsubscribe();
      clearTimeout(timeout);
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
