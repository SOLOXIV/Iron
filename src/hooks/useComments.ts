import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import type { PrayerRequestComment } from '../types/database';

export interface CommentWithAuthor extends PrayerRequestComment {
  author_name: string;
}

async function fetchCommentsForRequest(requestId: string): Promise<CommentWithAuthor[]> {
  const { data: rows, error } = await supabase
    .from('prayer_request_comments')
    .select('id, prayer_request_id, user_id, body, created_at')
    .eq('prayer_request_id', requestId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  if (!rows?.length) return [];

  const userIds = [...new Set((rows as any[]).map((r) => r.user_id))];
  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, first_name, last_name')
    .in('id', userIds);

  const byId = new Map<string, string>();
  (profiles ?? []).forEach((p: any) => byId.set(p.id, `${p.first_name} ${p.last_name}`));

  return (rows as PrayerRequestComment[]).map((r) => ({
    ...r,
    author_name: byId.get(r.user_id) ?? 'Someone',
  }));
}

export function useCommentsForRequest(requestId: string | undefined) {
  return useQuery({
    queryKey: ['prayer-request-comments', requestId],
    queryFn: () => fetchCommentsForRequest(requestId!),
    enabled: !!requestId,
  });
}

export function useAddComment() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async ({
      prayer_request_id,
      user_id,
      body,
    }: {
      prayer_request_id: string;
      user_id: string;
      body: string;
    }) => {
      const { data, error } = await supabase
        .from('prayer_request_comments')
        .insert({ prayer_request_id, user_id, body })
        .select()
        .single();
      if (error) throw error;
      return data as PrayerRequestComment;
    },
    onSuccess: (_, v) => {
      qc.invalidateQueries({ queryKey: ['prayer-request-comments', v.prayer_request_id] });
      qc.invalidateQueries({ queryKey: ['inbox-all'] });
      qc.invalidateQueries({ queryKey: ['home-feed-infinite'] });
      qc.invalidateQueries({ queryKey: ['home-feed'] });
    },
  });
}
