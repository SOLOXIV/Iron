import { supabase } from './supabase';
import { sendPrayerNotification } from './notifications';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/** Upload voice prayer file via Edge Function (avoids client Storage 400). */
export async function uploadVoicePrayerFile(path: string, arrayBuffer: ArrayBuffer) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) return { error: 'Not authenticated' };

  const contentBase64 = arrayBufferToBase64(arrayBuffer);
  const res = await fetch(`${SUPABASE_URL}/functions/v1/upload-voice-prayer`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({ path, contentBase64 }),
  });
  const json = await res.json();
  if (!res.ok) return { error: json.error ?? 'Upload failed' };
  return { data: json };
}

export async function notifyRecipientPrayed(params: {
  recipientUserId: string;
  senderFirstName: string;
  prayerRequestTitle: string;
  isVoicePrayer?: boolean;
}) {
  return sendPrayerNotification(params);
}

export async function registerPushToken(userId: string, expoPushToken: string, deviceInfo?: Record<string, unknown>) {
  const { error } = await supabase.from('notification_tokens').upsert(
    { user_id: userId, expo_push_token: expoPushToken, device_info: deviceInfo ?? null, updated_at: new Date().toISOString() },
    { onConflict: 'user_id,expo_push_token' }
  );
  return { error };
}
