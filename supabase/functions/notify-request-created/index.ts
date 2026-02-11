// Notify a user when someone creates a prayer request for them
// POST body: { recipientUserId, creatorName, requestTitle }

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface Payload {
  recipientUserId: string;
  creatorName: string;
  requestTitle: string;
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
    const { recipientUserId, creatorName, requestTitle } = body;

    if (!recipientUserId || !creatorName || !requestTitle) {
      return new Response(
        JSON.stringify({ error: 'Missing recipientUserId, creatorName, or requestTitle' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { data: tokens } = await supabase
      .from('notification_tokens')
      .select('expo_push_token')
      .eq('user_id', recipientUserId);

    if (!tokens?.length) {
      return new Response(
        JSON.stringify({ sent: 0, message: 'No push tokens for recipient' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const message = `${creatorName} created a prayer request for you: '${requestTitle}'.`;
    const expoPushMessages = tokens.map((t: { expo_push_token: string }) => ({
      to: t.expo_push_token,
      title: 'Prayer request',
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
