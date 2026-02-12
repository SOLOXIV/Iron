import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as Notifications from 'expo-notifications';

const KEY_ON = 'dailyReminderOn';
const KEY_TIME = 'dailyReminderTime';
const REMINDER_ID = 'daily-prayer-reminder';

export async function getDailyReminderSettings(): Promise<{ on: boolean; time: string }> {
  const [onVal, timeVal] = await Promise.all([
    SecureStore.getItemAsync(KEY_ON),
    SecureStore.getItemAsync(KEY_TIME),
  ]);
  return {
    on: onVal !== 'false',
    time: timeVal ?? '09:00',
  };
}

export async function setDailyReminderOn(on: boolean): Promise<void> {
  await SecureStore.setItemAsync(KEY_ON, on ? 'true' : 'false');
  if (!on) await cancelDailyReminder();
}

export async function setDailyReminderTime(time: string): Promise<void> {
  await SecureStore.setItemAsync(KEY_TIME, time);
}

export async function cancelDailyReminder(): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(REMINDER_ID);
  } catch {
    // ignore
  }
}

export async function scheduleDailyReminder(hhmm: string): Promise<void> {
  await cancelDailyReminder();
  const [hour, minute] = hhmm.split(':').map(Number);
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('prayer', {
      name: 'Prayer reminders',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      vibrationPattern: [0, 250, 250, 250],
    });
  }
  await Notifications.scheduleNotificationAsync({
    identifier: REMINDER_ID,
    content: {
      title: 'Iron',
      body: "People are counting on your prayers today.",
      sound: 'default',
      ...(Platform.OS === 'android' && { channelId: 'prayer' }),
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
      ...(Platform.OS === 'android' && { channelId: 'prayer' }),
    },
  });
}

/** Apply saved reminder settings: if on, schedule at saved time; if off, cancel. */
export async function applyDailyReminderSettings(): Promise<void> {
  const { on, time } = await getDailyReminderSettings();
  if (on) await scheduleDailyReminder(time);
  else await cancelDailyReminder();
}
