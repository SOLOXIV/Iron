import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { withTimeout } from '../lib/queryTimeout';
import { log as diag } from '../lib/diagnostics';
import type { Connection, ProfilePublic, ConnectionWithProfile } from '../types/database';

const QUERY_TIMEOUT_MS = 90_000; // 90s — some networks / cold Supabase need much longer

export function useConnections(userId: string | undefined) {
  const q = useQuery({
    queryKey: ['connections', userId],
    retry: 1, // one retry so we give two full windows (90s each)
    queryFn: async (): Promise<ConnectionWithProfile[]> => {
      if (!userId) return [];
      diag('Connections', 'query start', 'info', { userId });
      try {
        const { data, error } = await withTimeout(
        supabase
        .from('connections')
        .select(`
          *,
          requester:profiles!requester_id(id, first_name, last_name, username, avatar_url),
          recipient:profiles!recipient_id(id, first_name, last_name, username, avatar_url)
        `)
        .or(`requester_id.eq.${userId},recipient_id.eq.${userId}`),
        QUERY_TIMEOUT_MS,
        'Connections request timed out'
      );
        if (error) throw error;
        const result = (data ?? []).map((row: any) => {
          const other = row.requester_id === userId ? row.recipient : row.requester;
          return { ...row, other: other as ProfilePublic };
        });
        diag('Connections', 'query success', 'info', { count: result.length });
        return result;
      } catch (e) {
        diag('Connections', 'query error', 'error', { err: String(e) });
        throw e;
      }
    },
    enabled: !!userId,
  });
  return q;
}

export function useAcceptedConnections(userId: string | undefined) {
  const { data: connections, ...rest } = useConnections(userId);
  const accepted = (connections ?? []).filter((c) => c.status === 'accepted');
  return { data: accepted, ...rest };
}

export function useSendConnectionRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ recipientId, requesterId }: { recipientId: string; requesterId: string }) => {
      const { data, error } = await supabase.from('connections').insert({
        requester_id: requesterId,
        recipient_id: recipientId,
        status: 'pending',
      }).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['connections'] });
    },
  });
}

export function useRespondToConnectionRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ connectionId, status }: { connectionId: string; status: 'accepted' | 'declined' }) => {
      const { data, error } = await supabase.from('connections').update({ status }).eq('id', connectionId).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['connections'] });
      qc.invalidateQueries({ queryKey: ['inbox-all'] });
    },
  });
}

export function useRemoveConnection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (connectionId: string) => {
      const { error } = await supabase.from('connections').delete().eq('id', connectionId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['connections'] });
      qc.invalidateQueries({ queryKey: ['prayer-requests'] });
      qc.invalidateQueries({ queryKey: ['home-feed'] });
      qc.invalidateQueries({ queryKey: ['home-feed-infinite'] });
    },
  });
}
