// Notify flock admin(s) when someone requests to join their flock
// POST body: { flockId, requesterName }

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface Payload {
  flockId: string;
  requesterName: string;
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
    const { flockId, requesterName } = body;

    if (!flockId || !requesterName) {
      return new Response(
        JSON.stringify({ error: 'Missing flockId or requesterName' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get flock name
    const { data: flock } = await supabase
      .from('flocks')
      .select('name')
      .eq('id', flockId)
      .single();

    const flockName = flock?.name ?? 'your flock';

    // Get admin user IDs for this flock
    const { data: admins } = await supabase
      .from('flock_members')
      .select('user_id')
      .eq('flock_id', flockId)
      .eq('role', 'admin')
      .eq('status', 'active');

    if (!admins?.length) {
      return new Response(
        JSON.stringify({ sent: 0, message: 'No active admins found' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const adminIds = admins.map((a: { user_id: string }) => a.user_id);

    // Get push tokens for all admins
    const { data: tokens } = await supabase
      .from('notification_tokens')
      .select('expo_push_token')
      .in('user_id', adminIds);

    if (!tokens?.length) {
      return new Response(
        JSON.stringify({ sent: 0, message: 'No push tokens for admins' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const message = `${requesterName} wants to join ${flockName}.`;
    const expoPushMessages = tokens.map((t: { expo_push_token: string }) => ({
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
    const sent = Array.isArray(result.data)
      ? result.data.filter((d: { status?: string }) => d.status === 'ok').length
      : 0;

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
