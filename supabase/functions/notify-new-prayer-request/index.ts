// Notify all of a user's connections when they create a prayer request for themselves
// POST body: { creatorUserId, creatorFirstName }

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface Payload {
  creatorUserId: string;
  creatorFirstName: string;
  /** When provided, only notify these user IDs; otherwise notify all connections. */
  recipientUserIds?: string[];
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const body: Payload = await req.json();
    const { creatorUserId, creatorFirstName, recipientUserIds } = body;

    if (!creatorUserId || !creatorFirstName) {
      return new Response(
        JSON.stringify({ error: 'Missing creatorUserId or creatorFirstName' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    let connectionUserIds: Set<string>;

    if (recipientUserIds && recipientUserIds.length > 0) {
      connectionUserIds = new Set(recipientUserIds);
    } else {
      const { data: connections, error: connError } = await supabase
        .from('connections')
        .select('requester_id, recipient_id')
        .eq('status', 'accepted')
        .or(`requester_id.eq.${creatorUserId},recipient_id.eq.${creatorUserId}`);

      if (connError) {
        return new Response(
          JSON.stringify({ error: connError.message }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      connectionUserIds = new Set<string>();
      (connections ?? []).forEach((c: { requester_id: string; recipient_id: string }) => {
        const otherId = c.requester_id === creatorUserId ? c.recipient_id : c.requester_id;
        connectionUserIds.add(otherId);
      });
    }

    if (connectionUserIds.size === 0) {
      return new Response(
        JSON.stringify({ sent: 0, message: 'No connections to notify' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { data: tokens } = await supabase
      .from('notification_tokens')
      .select('expo_push_token')
      .in('user_id', [...connectionUserIds]);

    if (!tokens?.length) {
      return new Response(
        JSON.stringify({ sent: 0, message: 'No push tokens for connections' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const message = `${creatorFirstName} requested a new prayer!`;
    const expoPushMessages = (tokens as { expo_push_token: string }[]).map((t) => ({
      to: t.expo_push_token,
      title: 'Iron',
      body: message,
      sound: 'default',
      priority: 'high',
      channelId: 'prayer',
    }));

    const response = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(expoPushMessages),
    });

    const result = await response.json();
    const sent = Array.isArray(result.data) ? result.data.filter((d: { status?: string }) => d.status === 'ok').length : 0;

    return new Response(
      JSON.stringify({ sent, total: tokens.length, result }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (e) {
    return new Response(
      JSON.stringify({ error: String(e) }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
