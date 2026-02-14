import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import { useInboxContext } from '../context/InboxContext';
import { supabase } from '../lib/supabase';

export type InboxItem =
  | { type: 'prayed'; id: string; name: string; request_title: string; created_at: string }
  | {
      type: 'voice';
      id: string;
      request_title: string;
      created_at: string;
      audio_path: string;
      role: 'sent' | 'received';
      other_name: string;
    }
  | { type: 'connection_request'; id: string; connection_id: string; name: string; created_at: string }
  | { type: 'comment'; id: string; name: string; request_title: string; body: string; prayer_request_id: string; owner_id: string; created_at: string };

async function fetchInboxItems(userId: string): Promise<InboxItem[]> {
  const [eventsRes, voiceRes, connectionsRes, commentsRes] = await Promise.all([
    supabase
      .from('prayer_events')
      .select('id, created_at, prayed_by_user_id, prayer_request_id, prayer_requests(title)')
      .eq('prayed_for_user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50),
    supabase
      .from('voice_prayers')
      .select('id, created_at, sender_id, recipient_id, prayer_request_id, audio_path, prayer_requests(title)')
      .or(`recipient_id.eq.${userId},sender_id.eq.${userId}`)
      .order('created_at', { ascending: false })
      .limit(50),
    supabase
      .from('connections')
      .select('id, created_at, requester_id')
      .eq('recipient_id', userId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
      .limit(50),
    supabase
      .from('prayer_request_comments')
      .select('id, created_at, user_id, body, prayer_request_id, prayer_requests(title, owner_id)')
      .order('created_at', { ascending: false })
      .limit(50),
  ]);

  const byId = new Map<string, string>();
  const allIds = new Set<string>();
  (eventsRes.data ?? []).forEach((e: any) => allIds.add(e.prayed_by_user_id));
  (voiceRes.data ?? []).forEach((d: any) => { allIds.add(d.sender_id); allIds.add(d.recipient_id); });
  (connectionsRes.data ?? []).forEach((c: any) => allIds.add(c.requester_id));
  (commentsRes.data ?? []).forEach((c: any) => allIds.add(c.user_id));
  if (allIds.size > 0) {
    const { data: profiles } = await supabase.from('profiles').select('id, first_name, last_name').in('id', [...allIds]);
    (profiles ?? []).forEach((p: any) => byId.set(p.id, `${p.first_name} ${p.last_name}`));
  }

  const prayed: InboxItem[] = (eventsRes.data ?? []).map((e: any) => ({
    type: 'prayed',
    id: e.id,
    name: byId.get(e.prayed_by_user_id) ?? 'Someone',
    request_title: e.prayer_requests?.title ?? 'Request',
    created_at: e.created_at,
  }));
  const voice: InboxItem[] = (voiceRes.data ?? []).map((d: any) => {
    const isSent = d.sender_id === userId;
    const otherId = isSent ? d.recipient_id : d.sender_id;
    return {
      type: 'voice' as const,
      id: d.id,
      request_title: d.prayer_requests?.title ?? 'Request',
      created_at: d.created_at,
      audio_path: d.audio_path,
      role: isSent ? ('sent' as const) : ('received' as const),
      other_name: byId.get(otherId) ?? 'Someone',
    };
  });
  const connectionRequests: InboxItem[] = (connectionsRes.data ?? []).map((c: any) => ({
    type: 'connection_request',
    id: `conn-${c.id}`,
    connection_id: c.id,
    name: byId.get(c.requester_id) ?? 'Someone',
    created_at: c.created_at,
  }));

  const pr = (c: any) => c.prayer_requests;
  const comments: InboxItem[] = (commentsRes.data ?? [])
    .filter((c: any) => pr(c)?.owner_id === userId && c.user_id !== userId)
    .map((c: any) => ({
      type: 'comment' as const,
      id: c.id,
      name: byId.get(c.user_id) ?? 'Someone',
      request_title: pr(c)?.title ?? 'Request',
      body: c.body,
      prayer_request_id: c.prayer_request_id,
      owner_id: pr(c)?.owner_id ?? '',
      created_at: c.created_at,
    }));

  const merged = [...prayed, ...voice, ...connectionRequests, ...comments].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
  return merged.slice(0, 80);
}

export function useInboxQuery() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ['inbox-all', userId],
    queryFn: () => (userId ? fetchInboxItems(userId) : Promise.resolve([])),
    enabled: !!userId,
  });
}

export function useInboxUnread() {
  const { userId } = useAuth();
  const { data: items = [] } = useInboxQuery();
  const { lastSeenAt, markAsRead } = useInboxContext();

  const unreadCount = useMemo(() => {
    if (!lastSeenAt) return items.length;
    return items.filter((i) => new Date(i.created_at) > new Date(lastSeenAt)).length;
  }, [items, lastSeenAt]);

  return { unreadCount, markAsRead, items, lastSeenAt };
}
