import 'react-native-url-polyfill/auto';
import React, { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ToastProvider } from './src/context/ToastContext';
import { RootNavigator } from './src/navigation/RootNavigator';
import { registerPushToken } from './src/lib/api';
import { AuthProvider } from './src/context/AuthContext';
import { useAuth } from './src/hooks/useAuth';
import { AppErrorBoundary } from './src/components/AppErrorBoundary';
import { ConfigGuard } from './src/components/ConfigGuard';
import { supabase } from './src/lib/supabase';
import * as Notifications from 'expo-notifications';

/** Invalidate queries when user signs in so we fetch fresh data (avoids stale cache from previous session). */
function SignInQueryInvalidate() {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const hadSession = useRef(false);

  useEffect(() => {
    if (session && !hadSession.current) {
      queryClient.invalidateQueries();
    }
    hadSession.current = !!session;
  }, [session, queryClient]);

  return null;
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
    },
  },
});

/** Refresh session when app returns from background, then refetch data to fix stale/empty connections/prayers. */
function AppStateRefetch() {
  const queryClient = useQueryClient();
  const appState = useRef<AppStateStatus>(AppState.currentState);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (appState.current.match(/inactive|background/) && nextState === 'active') {
        // Don't call refreshSession() — it holds the auth lock and blocks all REST queries.
        // Just invalidate queries; the Supabase client will use the stored session, and
        // autoRefreshToken handles token refresh when needed.
        queryClient.invalidateQueries();
      }
      appState.current = nextState;
    });
    return () => sub.remove();
  }, [queryClient]);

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
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AppErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <ToastProvider>
            <ConfigGuard>
              <AuthProvider>
                <NavigationContainer>
                  <AppStateRefetch />
                  <SignInQueryInvalidate />
                  <PushRegistration />
                  <RootNavigator />
                </NavigationContainer>
              </AuthProvider>
            </ConfigGuard>
          </ToastProvider>
        </QueryClientProvider>
        <StatusBar style="dark" />
      </AppErrorBoundary>
    </GestureHandlerRootView>
  );
}
