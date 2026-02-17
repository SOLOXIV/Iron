import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import type {
  Flock,
  FlockMember,
  FlockMemberWithProfile,
  FlockWithMeta,
  ProfilePublic,
} from '../types/database';

/* ------------------------------------------------------------------ */
/*  Queries                                                           */
/* ------------------------------------------------------------------ */

/** All flocks where the current user is an active member. */
export function useMyFlocks(userId: string | undefined) {
  return useQuery({
    queryKey: ['my-flocks', userId],
    queryFn: async (): Promise<FlockWithMeta[]> => {
      if (!userId) return [];
      const { data: memberships, error: mErr } = await supabase
        .from('flock_members')
        .select('flock_id, role, status')
        .eq('user_id', userId)
        .in('status', ['active', 'pending']);
      if (mErr) throw mErr;
      if (!memberships || memberships.length === 0) return [];

      const flockIds = memberships.map((m) => m.flock_id);
      const { data: flocks, error: fErr } = await supabase
        .from('flocks')
        .select('*')
        .in('id', flockIds);
      if (fErr) throw fErr;

      const membershipMap = new Map(memberships.map((m) => [m.flock_id, m]));

      const countPromises = (flocks ?? []).map(async (f) => {
        const { count } = await supabase
          .from('flock_members')
          .select('*', { count: 'exact', head: true })
          .eq('flock_id', f.id)
          .eq('status', 'active');
        const mem = membershipMap.get(f.id);
        return {
          ...f,
          member_count: count ?? 0,
          my_role: mem?.role as FlockWithMeta['my_role'],
          my_status: mem?.status as FlockWithMeta['my_status'],
        };
      });

      return Promise.all(countPromises);
    },
    enabled: !!userId,
  });
}

/** Detail for a single flock. */
export function useFlockDetail(flockId: string | undefined) {
  return useQuery({
    queryKey: ['flock-detail', flockId],
    queryFn: async (): Promise<Flock | null> => {
      if (!flockId) return null;
      const { data, error } = await supabase
        .from('flocks')
        .select('*')
        .eq('id', flockId)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!flockId,
  });
}

/** Active members of a flock (with profile info). */
export function useFlockMembers(flockId: string | undefined) {
  return useQuery({
    queryKey: ['flock-members', flockId],
    queryFn: async (): Promise<FlockMemberWithProfile[]> => {
      if (!flockId) return [];
      const { data, error } = await supabase
        .from('flock_members')
        .select(`
          *,
          profile:profiles!user_id(id, first_name, last_name, username, avatar_url)
        `)
        .eq('flock_id', flockId)
        .eq('status', 'active')
        .order('created_at', { ascending: true });
      if (error) throw error;
      return (data ?? []).map((row: any) => ({
        ...row,
        profile: row.profile as ProfilePublic,
      }));
    },
    enabled: !!flockId,
  });
}

/** Pending join requests for a flock (admin only). */
export function useFlockPendingRequests(flockId: string | undefined) {
  return useQuery({
    queryKey: ['flock-pending', flockId],
    queryFn: async (): Promise<FlockMemberWithProfile[]> => {
      if (!flockId) return [];
      const { data, error } = await supabase
        .from('flock_members')
        .select(`
          *,
          profile:profiles!user_id(id, first_name, last_name, username, avatar_url)
        `)
        .eq('flock_id', flockId)
        .eq('status', 'pending')
        .order('created_at', { ascending: true });
      if (error) throw error;
      return (data ?? []).map((row: any) => ({
        ...row,
        profile: row.profile as ProfilePublic,
      }));
    },
    enabled: !!flockId,
  });
}

/**
 * Get active member user IDs for the home feed.
 * If `flockId` is provided, only returns members of that flock.
 * Otherwise returns members across all of the user's active flocks.
 */
export function useFlockMemberIdsForFeed(userId: string | undefined, flockId?: string | null) {
  return useQuery({
    queryKey: ['flock-feed-member-ids', userId, flockId ?? 'all'],
    queryFn: async (): Promise<string[]> => {
      if (!userId) return [];

      let flockIds: string[];

      if (flockId) {
        flockIds = [flockId];
      } else {
        const { data: myFlocks, error: e1 } = await supabase
          .from('flock_members')
          .select('flock_id')
          .eq('user_id', userId)
          .eq('status', 'active');
        if (e1) throw e1;
        if (!myFlocks || myFlocks.length === 0) return [];
        flockIds = myFlocks.map((f) => f.flock_id);
      }

      const { data: members, error: e2 } = await supabase
        .from('flock_members')
        .select('user_id')
        .in('flock_id', flockIds)
        .eq('status', 'active');
      if (e2) throw e2;

      const ids = new Set((members ?? []).map((m) => m.user_id));
      ids.delete(userId);
      return [...ids];
    },
    enabled: !!userId,
  });
}

/* ------------------------------------------------------------------ */
/*  Mutations                                                         */
/* ------------------------------------------------------------------ */

function generateJoinCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

/** Create a new flock. Inserts flock + creator as admin. */
export function useCreateFlock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      name,
      description,
      userId,
    }: {
      name: string;
      description?: string;
      userId: string;
    }): Promise<Flock> => {
      const join_code = generateJoinCode();
      const { data: flock, error: fErr } = await supabase
        .from('flocks')
        .insert({ name, description: description || null, join_code, created_by: userId })
        .select()
        .single();
      if (fErr) throw fErr;

      const { error: mErr } = await supabase.from('flock_members').insert({
        flock_id: flock.id,
        user_id: userId,
        role: 'admin',
        status: 'active',
      });
      if (mErr) throw mErr;

      return flock;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-flocks'] });
    },
  });
}

/** Request to join a flock by join code. */
export function useJoinFlockByCode() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      joinCode,
      userId,
    }: {
      joinCode: string;
      userId: string;
    }): Promise<{ flock: { id: string; name: string } }> => {
      // Lookup flock via SECURITY DEFINER function
      const { data: rows, error: lErr } = await supabase.rpc('lookup_flock_by_code', {
        p_join_code: joinCode.toUpperCase().trim(),
      });
      if (lErr) throw lErr;
      const flock = Array.isArray(rows) ? rows[0] : rows;
      if (!flock) throw new Error('No flock found with that code');

      // Insert pending membership
      const { error: mErr } = await supabase.from('flock_members').insert({
        flock_id: flock.id,
        user_id: userId,
        role: 'member',
        status: 'pending',
      });
      if (mErr) {
        if (mErr.code === '23505') throw new Error('You have already requested to join this flock');
        throw mErr;
      }

      return { flock: { id: flock.id, name: flock.name } };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-flocks'] });
    },
  });
}

/** Admin: approve a pending member. */
export function useApproveMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ flockId, userId }: { flockId: string; userId: string }) => {
      const { error } = await supabase
        .from('flock_members')
        .update({ status: 'active' })
        .eq('flock_id', flockId)
        .eq('user_id', userId);
      if (error) throw error;
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['flock-members', vars.flockId] });
      qc.invalidateQueries({ queryKey: ['flock-pending', vars.flockId] });
      qc.invalidateQueries({ queryKey: ['flock-feed-member-ids'] });
    },
  });
}

/** Admin: deny a pending member. */
export function useDenyMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ flockId, userId }: { flockId: string; userId: string }) => {
      const { error } = await supabase
        .from('flock_members')
        .update({ status: 'rejected' })
        .eq('flock_id', flockId)
        .eq('user_id', userId);
      if (error) throw error;
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['flock-pending', vars.flockId] });
    },
  });
}

/** Admin: remove an active member. */
export function useRemoveMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ flockId, userId }: { flockId: string; userId: string }) => {
      const { error } = await supabase
        .from('flock_members')
        .update({ status: 'removed' })
        .eq('flock_id', flockId)
        .eq('user_id', userId);
      if (error) throw error;
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['flock-members', vars.flockId] });
      qc.invalidateQueries({ queryKey: ['flock-feed-member-ids'] });
    },
  });
}

/** Leave a flock (set own status to 'removed'). */
export function useLeaveFlock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ flockId, userId }: { flockId: string; userId: string }) => {
      const { error } = await supabase
        .from('flock_members')
        .update({ status: 'removed' })
        .eq('flock_id', flockId)
        .eq('user_id', userId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-flocks'] });
      qc.invalidateQueries({ queryKey: ['flock-feed-member-ids'] });
    },
  });
}

/** Admin: delete an entire flock. CASCADE removes all members. */
export function useDeleteFlock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ flockId }: { flockId: string }) => {
      const { error } = await supabase
        .from('flocks')
        .delete()
        .eq('id', flockId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-flocks'] });
      qc.invalidateQueries({ queryKey: ['flock-feed-member-ids'] });
    },
  });
}
