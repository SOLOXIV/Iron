import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { MainStackParamList } from './types';
import { MainTabNavigator } from './MainTabNavigator';
import { InboxScreen } from '../screens/main/InboxScreen';
import { PersonPrayScreen } from '../screens/PersonPrayScreen';
import { VoicePrayerScreen } from '../screens/VoicePrayerScreen';
import { AddPeopleScreen } from '../screens/AddPeopleScreen';
import { PrayerRequestDetailScreen } from '../screens/PrayerRequestDetailScreen';
import { applyDailyReminderSettings } from '../lib/dailyReminder';
import { colors, typography } from '../theme';

const headerElevation = Platform.select({
  ios: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
  },
  android: { elevation: 4 },
});

const Stack = createNativeStackNavigator<MainStackParamList>();

export function MainStackNavigator() {
  useEffect(() => {
    applyDailyReminderSettings();
  }, []);

  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface, ...headerElevation },
        headerTitleStyle: { fontSize: typography.sizes.lg, fontWeight: typography.weights.semibold, color: colors.text },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="MainTabs" component={MainTabNavigator} options={{ headerShown: false }} />
      <Stack.Screen name="Inbox" component={InboxScreen} options={{ title: 'Inbox' }} />
      <Stack.Screen name="PersonPray" component={PersonPrayScreen} options={({ route }) => ({ title: route.params.person ? `${route.params.person.first_name} ${route.params.person.last_name}` : 'Pray' })} />
      <Stack.Screen name="VoicePrayer" component={VoicePrayerScreen} options={{ title: 'Voice prayer' }} />
      <Stack.Screen name="AddPeople" component={AddPeopleScreen} options={{ title: 'Add someone' }} />
      <Stack.Screen name="PrayerRequestDetail" component={PrayerRequestDetailScreen} options={{ title: 'Request' }} />
    </Stack.Navigator>
  );
}
