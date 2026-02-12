import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';

const INBOX_LAST_SEEN_KEY = 'inboxLastSeenAt';

type InboxContextValue = {
  lastSeenAt: string | null;
  markAsRead: () => Promise<void>;
};

const InboxContext = createContext<InboxContextValue | null>(null);

export function InboxProvider({ children }: { children: React.ReactNode }) {
  const [lastSeenAt, setLastSeenAt] = useState<string | null>(null);

  useEffect(() => {
    SecureStore.getItemAsync(INBOX_LAST_SEEN_KEY).then(setLastSeenAt);
  }, []);

  const markAsRead = useCallback(async () => {
    const now = new Date().toISOString();
    await SecureStore.setItemAsync(INBOX_LAST_SEEN_KEY, now);
    setLastSeenAt(now);
  }, []);

  return (
    <InboxContext.Provider value={{ lastSeenAt, markAsRead }}>
      {children}
    </InboxContext.Provider>
  );
}

export function useInboxContext() {
  const ctx = useContext(InboxContext);
  if (!ctx) throw new Error('useInboxContext must be used within InboxProvider');
  return ctx;
}
