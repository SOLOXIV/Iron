import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { notifyRecipientPrayed } from '../lib/api';
import type { PrayerEventType } from '../types/database';

export function usePrayerEventsForRequest(requestId: string | undefined, prayedByUserId: string | undefined) {
  return useQuery({
    queryKey: ['prayer-events', requestId, prayedByUserId],
    queryFn: async () => {
      if (!requestId || !prayedByUserId) return [];
      const { data, error } = await supabase
        .from('prayer_events')
        .select('*')
        .eq('prayer_request_id', requestId)
        .eq('prayed_by_user_id', prayedByUserId)
        .order('created_at', { ascending: false })
        .limit(10);
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!requestId && !!prayedByUserId,
  });
}

export function useCreatePrayerEvent(senderFirstName: string, requestTitle: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: {
      prayer_request_id: string;
      prayed_for_user_id: string;
      prayed_by_user_id: string;
      type: PrayerEventType;
    }) => {
      const { data, error } = await supabase.from('prayer_events').insert(params).select().single();
      if (error) throw error;
      if (params.type === 'tap') {
        await notifyRecipientPrayed({
          recipientUserId: params.prayed_for_user_id,
          senderFirstName,
          prayerRequestTitle: requestTitle,
        });
      }
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['prayer-events'] });
      qc.invalidateQueries({ queryKey: ['inbox-prayed'] });
      qc.invalidateQueries({ queryKey: ['inbox-all'] });
      qc.invalidateQueries({ queryKey: ['home-feed'] });
      qc.invalidateQueries({ queryKey: ['voice-prayers-for-request'] });
    },
  });
}

export interface VoicePrayerForRequest {
  id: string;
  created_at: string;
  audio_path: string;
  sender_id: string;
  recipient_id: string;
  sender_name: string;
  recipient_name: string;
}

export function useVoicePrayersForRequest(requestId: string | undefined, userId: string | undefined) {
  return useQuery({
    queryKey: ['voice-prayers-for-request', requestId, userId],
    queryFn: async (): Promise<VoicePrayerForRequest[]> => {
      if (!requestId || !userId) return [];
      const { data, error } = await supabase
        .from('voice_prayers')
        .select('id, created_at, audio_path, sender_id, recipient_id')
        .eq('prayer_request_id', requestId)
        .or(`sender_id.eq.${userId},recipient_id.eq.${userId}`)
        .order('created_at', { ascending: false });
      if (error) throw error;
      const rows = data ?? [];
      const ids = new Set<string>();
      rows.forEach((r: any) => { ids.add(r.sender_id); ids.add(r.recipient_id); });
      if (ids.size === 0) return rows.map((r: any) => ({ ...r, sender_name: 'Someone', recipient_name: 'Someone' }));
      const { data: profiles } = await supabase.from('profiles').select('id, first_name, last_name').in('id', [...ids]);
      const byId = new Map<string, string>();
      (profiles ?? []).forEach((p: any) => byId.set(p.id, `${p.first_name} ${p.last_name}`));
      return rows.map((r: any) => ({
        ...r,
        sender_name: byId.get(r.sender_id) ?? 'Someone',
        recipient_name: byId.get(r.recipient_id) ?? 'Someone',
      }));
    },
    enabled: !!requestId && !!userId,
  });
}
