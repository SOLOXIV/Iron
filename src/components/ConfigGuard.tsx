import React, { type ReactNode } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { isSupabaseConfigured } from '../lib/supabase';

type Props = { children: ReactNode };

export function ConfigGuard({ children }: Props) {
  if (!isSupabaseConfigured()) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>App not configured</Text>
        <Text style={styles.message}>
          Supabase URL and key are missing. In EAS Build, set environment variables EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.
        </Text>
      </View>
    );
  }
  return <>{children}</>;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAFAF9',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  title: { fontSize: 18, fontWeight: '600', color: '#1C1917', marginBottom: 12, textAlign: 'center' },
  message: { fontSize: 14, color: '#78716C', textAlign: 'center', lineHeight: 22 },
});
