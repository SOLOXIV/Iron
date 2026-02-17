import { supabase } from './supabase';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';

export async function sendPrayerNotification(params: {
  recipientUserId: string;
  senderFirstName: string;
  prayerRequestTitle: string;
  isVoicePrayer?: boolean;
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

/** Notify connections when creator requested a new prayer (for themselves). If recipientUserIds provided, only notify those; else notify all. */
export async function sendNewPrayerRequestToConnections(params: {
  creatorUserId: string;
  creatorFirstName: string;
  recipientUserIds?: string[];
}) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) return { error: 'Not authenticated' };

  const res = await fetch(`${SUPABASE_URL}/functions/v1/notify-new-prayer-request`, {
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

export async function sendCommentNotification(params: {
  recipientUserId: string;
  commenterFirstName: string;
  prayerRequestTitle: string;
}) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) return { error: 'Not authenticated' };

  const res = await fetch(`${SUPABASE_URL}/functions/v1/notify-comment`, {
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

export async function sendFlockJoinRequestNotification(params: {
  flockId: string;
  requesterName: string;
}) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) return { error: 'Not authenticated' };

  const res = await fetch(`${SUPABASE_URL}/functions/v1/notify-flock-join-request`, {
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
