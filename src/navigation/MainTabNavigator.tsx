import React from 'react';
import { View, Text, TouchableOpacity, Platform } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import type { MainTabParamList } from './types';
import { HomeScreen } from '../screens/main/HomeScreen';
import { PeopleScreen } from '../screens/main/PeopleScreen';
import { CreateScreen } from '../screens/main/CreateScreen';
import { SettingsScreen } from '../screens/main/SettingsScreen';
import { BrandHeader } from '../components/BrandHeader';
import { useInboxUnread } from '../hooks/useInbox';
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

const tabBarElevation = Platform.select({
  ios: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
  },
  android: { elevation: 4 },
});

const Tab = createBottomTabNavigator<MainTabParamList>();

function InboxHeaderButton() {
  const navigation = useNavigation();
  const { unreadCount } = useInboxUnread();
  return (
    <TouchableOpacity
      onPress={() => (navigation.getParent() as any)?.navigate('Inbox')}
      style={{ marginRight: 16, position: 'relative' }}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
    >
      <Ionicons name="mail-outline" size={24} color={colors.primary} />
      {unreadCount > 0 && (
        <View style={inboxBadgeStyles.badge}>
          <Text style={inboxBadgeStyles.badgeText} numberOfLines={1}>
            {unreadCount > 99 ? '99+' : unreadCount}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const inboxBadgeStyles = {
  badge: {
    position: 'absolute' as const,
    top: -6,
    right: -8,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.error,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    paddingHorizontal: 4,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '600' as const,
    color: '#fff',
  },
};

function AddPeopleHeaderButton() {
  const navigation = useNavigation();
  return (
    <TouchableOpacity
      onPress={() => (navigation.getParent() as any)?.navigate('AddPeople')}
      style={{ marginRight: 16 }}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
    >
      <Ionicons name="add" size={28} color={colors.primary} />
    </TouchableOpacity>
  );
}

export function MainTabNavigator() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface, ...headerElevation },
        headerTitleStyle: { fontSize: typography.sizes.lg, fontWeight: typography.weights.semibold, color: colors.text },
        headerShadowVisible: false,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, ...tabBarElevation },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontSize: typography.sizes.xs },
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          headerTitle: () => <BrandHeader title="Iron" size="banner" />,
          tabBarLabel: 'Home',
          headerRight: InboxHeaderButton,
        }}
      />
      <Tab.Screen
        name="People"
        component={PeopleScreen}
        options={{
          headerTitle: () => <BrandHeader title="Community" size="banner" />,
          tabBarLabel: 'Community',
          headerRight: AddPeopleHeaderButton,
        }}
      />
      <Tab.Screen
        name="Create"
        component={CreateScreen}
        options={{ title: 'Create request', tabBarLabel: 'Prayers' }}
      />
      <Tab.Screen name="Settings" component={SettingsScreen} options={{ title: 'Settings', tabBarLabel: 'Settings' }} />
    </Tab.Navigator>
  );
}
