import { useEffect, useState } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { Profile } from '../types/database';

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let done = false;
    const timeout = setTimeout(() => {
      if (done) return;
      done = true;
      setSession(null);
      setProfile(null);
      setLoading(false);
    }, 20000);

    (async () => {
      try {
        const { data: { session: stored } } = await supabase.auth.getSession();
        if (done) return;
        if (!stored?.user) {
          done = true;
          clearTimeout(timeout);
          setSession(null);
          setProfile(null);
          setLoading(false);
          return;
        }
        const { data: { session: s }, error } = await supabase.auth.refreshSession();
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
      } catch {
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
    })();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (_event, s) => {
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
      }
    );

    return () => {
      subscription.unsubscribe();
      clearTimeout(timeout);
    };
  }, []);

  return { session, profile, loading, userId: session?.user?.id };
}

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();
  if (error) return null;
  return data as Profile;
}

/** Create profile row if missing (fixes owner_id FK when user was created without a profile). */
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
