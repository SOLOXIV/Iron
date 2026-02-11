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

export function useCreatePrayerEvent(recipientName: string, requestTitle: string) {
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
          senderRealName: recipientName,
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
    },
  });
}
