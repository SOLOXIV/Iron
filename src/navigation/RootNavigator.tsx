import React, { useCallback, useRef, useState } from 'react';
import { Pressable } from 'react-native';
import { useAuth } from '../hooks/useAuth';
import { InboxProvider } from '../context/InboxContext';
import { SplashScreen } from '../screens/SplashScreen';
import { AuthNavigator } from './AuthNavigator';
import { MainStackNavigator } from './MainStackNavigator';
import { DebugPanel } from '../components';

export function RootNavigator() {
  const { session, loading } = useAuth();
  const [showDebug, setShowDebug] = useState(false);
  const tapCount = useRef(0);
  const handleDebugTap = useCallback(() => {
    tapCount.current += 1;
    if (tapCount.current >= 5) {
      tapCount.current = 0;
      setShowDebug(true);
    }
  }, []);

  if (loading) {
    return (
      <Pressable style={{ flex: 1 }} onPress={handleDebugTap}>
        <DebugPanel
          visible={showDebug}
          onClose={() => setShowDebug(false)}
          extra={{ authLoading: loading, hasSession: !!session, userId: session?.user?.id }}
        />
        <SplashScreen />
      </Pressable>
    );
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
