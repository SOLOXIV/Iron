import 'react-native-url-polyfill/auto';
import React, { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from './src/context/ToastContext';
import { RootNavigator } from './src/navigation/RootNavigator';
import { registerPushToken } from './src/lib/api';
import { useAuth } from './src/hooks/useAuth';
import { subscribeToOAuthDeepLinks, createSessionFromUrl } from './src/lib/socialAuth';
import { AppErrorBoundary } from './src/components/AppErrorBoundary';
import { ConfigGuard } from './src/components/ConfigGuard';
import * as Notifications from 'expo-notifications';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const queryClient = new QueryClient();

function OAuthDeepLinkHandler() {
  useEffect(() => {
    return subscribeToOAuthDeepLinks((url) => {
      if (url.includes('access_token') || url.includes('code=')) {
        createSessionFromUrl(url).catch(() => {});
      }
    });
  }, []);
  return null;
}

function PushRegistration() {
  const { userId } = useAuth();
  useEffect(() => {
    if (!userId) return;
    (async () => {
      const { status } = await Notifications.requestPermissionsAsync();
      if (status !== 'granted') return;
      const token = (await Notifications.getExpoPushTokenAsync()).data;
      await registerPushToken(userId, token);
    })();
  }, [userId]);
  return null;
}

export default function App() {
  return (
    <AppErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <ConfigGuard>
            <NavigationContainer>
              <OAuthDeepLinkHandler />
              <PushRegistration />
              <RootNavigator />
            </NavigationContainer>
          </ConfigGuard>
        </ToastProvider>
      </QueryClientProvider>
      <StatusBar style="dark" />
    </AppErrorBoundary>
  );
}
