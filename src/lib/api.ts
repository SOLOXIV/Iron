import { supabase } from './supabase';
import { sendPrayerNotification } from './notifications';

export async function notifyRecipientPrayed(params: {
  recipientUserId: string;
  senderFirstName: string;
  prayerRequestTitle: string;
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
