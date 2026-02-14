import React from 'react';
import { useAuth } from '../hooks/useAuth';
import { InboxProvider } from '../context/InboxContext';
import { SplashScreen } from '../screens/SplashScreen';
import { AuthNavigator } from './AuthNavigator';
import { MainStackNavigator } from './MainStackNavigator';

export function RootNavigator() {
  const { session, loading } = useAuth();

  if (loading) {
    return <SplashScreen />;
  }
  if (!session) {
    return <AuthNavigator />;
  }
  return (
    <InboxProvider>
      <MainStackNavigator />
    </InboxProvider>
  );
}
