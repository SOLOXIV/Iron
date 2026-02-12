import React, { useEffect, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { getFaceIdEnabled } from '../lib/faceId';
import { InboxProvider } from '../context/InboxContext';
import { SplashScreen } from '../screens/SplashScreen';
import { FaceIdGateScreen } from '../screens/FaceIdGateScreen';
import { AuthNavigator } from './AuthNavigator';
import { MainStackNavigator } from './MainStackNavigator';

export function RootNavigator() {
  const { session, loading } = useAuth();
  const [faceIdEnabled, setFaceIdEnabled] = useState<boolean | null>(null);
  const [faceIdUnlocked, setFaceIdUnlocked] = useState(false);

  useEffect(() => {
    if (!session) {
      setFaceIdEnabled(null);
      setFaceIdUnlocked(false);
      return;
    }
    getFaceIdEnabled().then(setFaceIdEnabled).catch(() => setFaceIdEnabled(false));
  }, [session]);

  if (loading) {
    return <SplashScreen />;
  }
  if (!session) {
    return <AuthNavigator />;
  }
  if (faceIdEnabled === null) {
    return <SplashScreen />;
  }
  if (faceIdEnabled && !faceIdUnlocked) {
    return <FaceIdGateScreen onSuccess={() => setFaceIdUnlocked(true)} />;
  }
  return (
    <InboxProvider>
      <MainStackNavigator />
    </InboxProvider>
  );
}
