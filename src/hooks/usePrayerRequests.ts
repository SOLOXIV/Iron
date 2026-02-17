import { useQuery, useMutation, useQueryClient, useInfiniteQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { withTimeout } from '../lib/queryTimeout';
import { log as diag } from '../lib/diagnostics';
import type { PrayerRequest, PrayerRequestStatus } from '../types/database';

const QUERY_TIMEOUT_MS = 15_000;

const MY_REQUESTS_PAGE_SIZE = 20;

export function usePrayerRequestsForOwner(ownerId: string | undefined, options?: { archived?: boolean }) {
  const archived = options?.archived ?? false;
  return useQuery({
    queryKey: ['prayer-requests', ownerId, archived],
    queryFn: async (): Promise<PrayerRequest[]> => {
      if (!ownerId) return [];
      const q = supabase
        .from('prayer_requests')
        .select('*')
        .eq('owner_id', ownerId)
        .eq('is_archived', archived)
        .order('created_at', { ascending: false });
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!ownerId,
  });
}

export function useMyPrayerRequestsInfinite(ownerId: string | undefined) {
  return useInfiniteQuery({
    queryKey: ['prayer-requests-mine', ownerId],
    queryFn: async ({ pageParam = 0 }): Promise<PrayerRequest[]> => {
      if (!ownerId) return [];
      const from = pageParam * MY_REQUESTS_PAGE_SIZE;
      const to = from + MY_REQUESTS_PAGE_SIZE - 1;
      const { data, error } = await supabase
        .from('prayer_requests')
        .select('*')
        .eq('owner_id', ownerId)
        .eq('is_archived', false)
        .order('created_at', { ascending: false })
        .range(from, to);
      if (error) throw error;
      return data ?? [];
    },
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length < MY_REQUESTS_PAGE_SIZE ? undefined : allPages.length,
    initialPageParam: 0,
    enabled: !!ownerId,
  });
}

export function useActivePrayerRequestsForOwner(ownerId: string | undefined) {
  const q = usePrayerRequestsForOwner(ownerId, { archived: false });
  const active = (q.data ?? []).filter(
    (r) =>
      !r.is_archived &&
      (r.status === 'active' || r.status === 'still_waiting' || r.status === 'changed' || r.status === 'answered') &&
      (!r.end_date || new Date(r.end_date) >= new Date())
  );
  return { ...q, data: active };
}

export function usePrayerRequestsForPerson(ownerId: string | undefined) {
  return usePrayerRequestsForOwner(ownerId, { archived: false });
}

export function useCreatePrayerRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      owner_id: string;
      created_by_id: string;
      title: string;
      description?: string | null;
      start_date: string;
      end_date?: string | null;
      status?: PrayerRequestStatus;
      visibility_type?: 'all' | 'selected' | 'flock';
      visible_to_user_ids?: string[];
      visible_to_flock_ids?: string[];
    }) => {
      const {
        owner_id,
        created_by_id,
        title,
        description = null,
        start_date,
        end_date = null,
        status = 'active',
        visibility_type = 'all',
        visible_to_user_ids = [],
        visible_to_flock_ids = [],
      } = payload;
      const { data, error } = await supabase.rpc('create_prayer_request', {
        p_owner_id: owner_id,
        p_created_by_id: created_by_id,
        p_title: title,
        p_description: description,
        p_start_date: start_date,
        p_end_date: end_date,
        p_status: status,
        p_visibility_type: visibility_type,
        p_visible_to_user_ids: visibility_type === 'selected' && visible_to_user_ids.length > 0 ? visible_to_user_ids : [],
        p_visible_to_flock_ids: visibility_type === 'flock' && visible_to_flock_ids.length > 0 ? visible_to_flock_ids : [],
      });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      if (!row) throw new Error('No row returned');
      return row as PrayerRequest;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['prayer-requests'] });
      qc.invalidateQueries({ queryKey: ['prayer-requests-mine'] });
      qc.invalidateQueries({ queryKey: ['home-feed'] });
    },
  });
}

export function useUpdatePrayerRequestVisibility() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      requestId: string;
      visibility_type: 'all' | 'selected' | 'flock';
      visible_to_user_ids?: string[];
      visible_to_flock_ids?: string[];
    }) => {
      const { requestId, visibility_type, visible_to_user_ids = [], visible_to_flock_ids = [] } = payload;
      const { error } = await supabase.rpc('update_prayer_request_visibility', {
        p_request_id: requestId,
        p_visibility_type: visibility_type,
        p_visible_to_user_ids: visibility_type === 'selected' ? visible_to_user_ids : [],
        p_visible_to_flock_ids: visibility_type === 'flock' ? visible_to_flock_ids : [],
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['prayer-requests'] });
      qc.invalidateQueries({ queryKey: ['prayer-requests-mine'] });
      qc.invalidateQueries({ queryKey: ['prayer-request'] });
      qc.invalidateQueries({ queryKey: ['home-feed'] });
      qc.invalidateQueries({ queryKey: ['home-feed-infinite'] });
    },
  });
}

export function useUpdatePrayerRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, updates }: { id: string; updates: Partial<PrayerRequest> }) => {
      const { data, error } = await supabase.from('prayer_requests').update(updates).eq('id', id).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['prayer-requests'] });
      qc.invalidateQueries({ queryKey: ['prayer-requests-mine'] });
      qc.invalidateQueries({ queryKey: ['home-feed'] });
      qc.invalidateQueries({ queryKey: ['home-feed-infinite'] });
      qc.invalidateQueries({ queryKey: ['prayer-requests-owners'] });
    },
  });
}

export function useSinglePrayerRequest(requestId: string | undefined) {
  return useQuery({
    queryKey: ['prayer-request', requestId],
    queryFn: async () => {
      if (!requestId) return null;
      const { data, error } = await supabase.from('prayer_requests').select('*').eq('id', requestId).single();
      if (error) throw error;
      return data as PrayerRequest;
    },
    enabled: !!requestId,
  });
}

export function useActivePrayerRequestsForOwners(ownerIds: string[]) {
  return useQuery({
    queryKey: ['prayer-requests-owners', ownerIds.sort().join(',')],
    queryFn: async (): Promise<PrayerRequest[]> => {
      if (ownerIds.length === 0) return [];
      const { data, error } = await supabase
        .from('prayer_requests')
        .select('*')
        .in('owner_id', ownerIds)
        .eq('is_archived', false)
        .in('status', ['active', 'still_waiting', 'changed', 'answered'])
        .order('created_at', { ascending: false });
      if (error) throw error;
      const now = new Date();
      return (data ?? []).filter((r) => !r.end_date || new Date(r.end_date) >= now);
    },
    enabled: ownerIds.length > 0,
  });
}

export interface FeedPrayerRequest extends PrayerRequest {
  owner_name: string;
  owner_first_name: string;
  owner_last_name: string;
  created_by_name: string;
}

const HOME_FEED_PAGE_SIZE = 15;

export function useHomeFeed(connectionOwnerIds: string[]) {
  return useQuery({
    queryKey: ['home-feed', connectionOwnerIds.sort().join(',')],
    queryFn: async (): Promise<FeedPrayerRequest[]> => {
      if (connectionOwnerIds.length === 0) return [];
      const { data: requests, error } = await supabase
        .from('prayer_requests')
        .select('*')
        .in('owner_id', connectionOwnerIds)
        .eq('is_archived', false)
        .in('status', ['active', 'still_waiting', 'changed', 'answered'])
        .order('created_at', { ascending: false });
      if (error) throw error;
      const now = new Date();
      const filtered = (requests ?? []).filter((r) => !r.end_date || new Date(r.end_date) >= now);
      const profileIds = new Set<string>();
      filtered.forEach((r) => {
        profileIds.add(r.owner_id);
        profileIds.add(r.created_by_id);
      });
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, first_name, last_name')
        .in('id', [...profileIds]);
      const nameBy = new Map<string, string>();
      const ownerNamesBy = new Map<string, { first_name: string; last_name: string }>();
      (profiles ?? []).forEach((p: any) => {
        nameBy.set(p.id, `${p.first_name} ${p.last_name}`);
        ownerNamesBy.set(p.id, { first_name: p.first_name, last_name: p.last_name });
      });
      return filtered.map((r) => {
        const owner = ownerNamesBy.get(r.owner_id);
        return {
          ...r,
          owner_name: nameBy.get(r.owner_id) ?? 'Someone',
          owner_first_name: owner?.first_name ?? '',
          owner_last_name: owner?.last_name ?? '',
          created_by_name: nameBy.get(r.created_by_id) ?? 'Someone',
        };
      });
    },
    enabled: connectionOwnerIds.length > 0,
  });
}

export function useHomeFeedInfinite(connectionOwnerIds: string[]) {
  return useInfiniteQuery({
    queryKey: ['home-feed-infinite', connectionOwnerIds.sort().join(',')],
    queryFn: async ({ pageParam = 0 }): Promise<FeedPrayerRequest[]> => {
      if (connectionOwnerIds.length === 0) return [];
      diag('Feed', 'query start', 'info', { pageParam, ownerCount: connectionOwnerIds.length });
      try {
        const from = pageParam * HOME_FEED_PAGE_SIZE;
        const to = from + HOME_FEED_PAGE_SIZE - 1;
        diag('Feed', 'fetching prayer_requests', 'info');
        const { data: requests, error } = await supabase
          .from('prayer_requests')
          .select('*')
          .in('owner_id', connectionOwnerIds)
          .eq('is_archived', false)
          .in('status', ['active', 'still_waiting', 'changed', 'answered'])
          .order('created_at', { ascending: false })
          .range(from, to);
        if (error) throw error;
        diag('Feed', 'prayer_requests done', 'info', { count: requests?.length ?? 0 });
        const now = new Date();
        const filtered = (requests ?? []).filter((r) => !r.end_date || new Date(r.end_date) >= now);
        const profileIds = new Set<string>();
        filtered.forEach((r) => {
          profileIds.add(r.owner_id);
          profileIds.add(r.created_by_id);
        });
        if (profileIds.size === 0) {
          return filtered.map((r) => ({
            ...r,
            owner_name: 'Someone',
            owner_first_name: '',
            owner_last_name: '',
            created_by_name: 'Someone',
          }));
        }
        diag('Feed', 'fetching profiles', 'info', { profileCount: profileIds.size });
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, first_name, last_name')
          .in('id', [...profileIds]);
        diag('Feed', 'profiles done', 'info', { count: profiles?.length ?? 0 });
        const nameBy = new Map<string, string>();
        const ownerNamesBy = new Map<string, { first_name: string; last_name: string }>();
        (profiles ?? []).forEach((p: any) => {
          nameBy.set(p.id, `${p.first_name} ${p.last_name}`);
          ownerNamesBy.set(p.id, { first_name: p.first_name, last_name: p.last_name });
        });
        const result = filtered.map((r) => {
          const owner = ownerNamesBy.get(r.owner_id);
          return {
            ...r,
            owner_name: nameBy.get(r.owner_id) ?? 'Someone',
            owner_first_name: owner?.first_name ?? '',
            owner_last_name: owner?.last_name ?? '',
            created_by_name: nameBy.get(r.created_by_id) ?? 'Someone',
          };
        });
        diag('Feed', 'query success', 'info', { count: result.length });
        return result;
      } catch (e) {
        diag('Feed', 'query error', 'error', { err: String(e) });
        throw e;
      }
    },
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length < HOME_FEED_PAGE_SIZE ? undefined : allPages.length,
    initialPageParam: 0,
    enabled: connectionOwnerIds.length > 0,
  });
}
