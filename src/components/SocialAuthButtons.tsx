import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import { signInWithApple, signInWithGoogle, isAppleSignInAvailable } from '../lib/socialAuth';
import { colors, typography } from '../theme';

type Props = {
  onError?: (message: string) => void;
  onSuccess?: () => void;
};

export function SocialAuthButtons({ onError, onSuccess }: Props) {
  const [loading, setLoading] = useState<'apple' | 'google' | null>(null);
  const showApple = isAppleSignInAvailable();

  const handleApple = async () => {
    setLoading('apple');
    const result = await signInWithApple();
    setLoading(null);
    if (!result.ok) {
      if (result.error !== 'Canceled') onError?.(result.error ?? 'Apple Sign In failed');
      return;
    }
    onSuccess?.();
  };

  const handleGoogle = async () => {
    setLoading('google');
    const result = await signInWithGoogle();
    setLoading(null);
    if (!result.ok) {
      if (result.error !== 'Canceled') onError?.(result.error ?? 'Google Sign In failed');
      return;
    }
    onSuccess?.();
  };

  return (
    <View style={styles.container}>
      {showApple && (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          style={styles.appleBtn}
          onPress={handleApple}
          disabled={!!loading}
        />
      )}
      <TouchableOpacity
        onPress={handleGoogle}
        style={[styles.googleBtn, loading && styles.btnDisabled]}
        disabled={!!loading}
        activeOpacity={0.8}
      >
        <Text style={styles.googleBtnText}>
          {loading === 'google' ? 'Signing in…' : 'Sign in with Google'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  appleBtn: { height: 48, marginBottom: 0 },
  googleBtn: {
    height: 48,
    borderRadius: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleBtnText: {
    fontSize: typography.sizes.base,
    fontWeight: typography.weights.medium,
    color: colors.text,
  },
  btnDisabled: { opacity: 0.6 },
});
