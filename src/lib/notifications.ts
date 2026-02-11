import { supabase } from './supabase';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';

export async function sendPrayerNotification(params: {
  recipientUserId: string;
  senderRealName: string;
  prayerRequestTitle: string;
}) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) return { error: 'Not authenticated' };

  const res = await fetch(`${SUPABASE_URL}/functions/v1/send-prayer-notification`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify(params),
  });
  const json = await res.json();
  if (!res.ok) return { error: json.error ?? 'Failed to send' };
  return { data: json };
}

export async function sendRequestCreatedNotification(params: {
  recipientUserId: string;
  creatorName: string;
  requestTitle: string;
}) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) return { error: 'Not authenticated' };

  const res = await fetch(`${SUPABASE_URL}/functions/v1/notify-request-created`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify(params),
  });
  const json = await res.json();
  if (!res.ok) return { error: json.error ?? 'Failed to send' };
  return { data: json };
}

export async function sendConnectionRequestNotification(params: {
  recipientUserId: string;
  requesterName: string;
}) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) return { error: 'Not authenticated' };

  const res = await fetch(`${SUPABASE_URL}/functions/v1/notify-connection-request`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify(params),
  });
  const json = await res.json();
  if (!res.ok) return { error: json.error ?? 'Failed to send' };
  return { data: json };
}
