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
    let done = false;
    const timeout = setTimeout(() => {
      if (!done) {
        done = true;
        setFaceIdEnabled(false);
      }
    }, 5000);
    getFaceIdEnabled()
      .then((v) => { if (!done) { done = true; clearTimeout(timeout); setFaceIdEnabled(v); } })
      .catch(() => { if (!done) { done = true; clearTimeout(timeout); setFaceIdEnabled(false); } });
    return () => { clearTimeout(timeout); };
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
