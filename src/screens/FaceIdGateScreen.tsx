import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { authenticateWithFaceId } from '../lib/faceId';
import { colors, typography } from '../theme';

type Props = {
  onSuccess: () => void;
};

export function FaceIdGateScreen({ onSuccess }: Props) {
  const [authenticating, setAuthenticating] = useState(false);

  const attemptUnlock = async () => {
    setAuthenticating(true);
    try {
      const success = await authenticateWithFaceId('Unlock Iron');
      if (success) onSuccess();
    } finally {
      setAuthenticating(false);
    }
  };

  useEffect(() => {
    attemptUnlock();
  }, [onSuccess]);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Unlock with Face ID</Text>
      <Text style={styles.subtitle}>Use Face ID to open the app</Text>
      <TouchableOpacity
        onPress={attemptUnlock}
        style={styles.button}
        disabled={authenticating}
      >
        <Text style={styles.buttonText}>{authenticating ? 'Unlocking…' : 'Try again'}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center', padding: 24 },
  title: { fontSize: typography.sizes.xl, fontWeight: typography.weights.semibold, color: colors.text },
  subtitle: { fontSize: typography.sizes.base, color: colors.textSecondary, marginTop: 8, textAlign: 'center' },
  button: {
    marginTop: 32,
    paddingVertical: 14,
    paddingHorizontal: 28,
    backgroundColor: colors.primary,
    borderRadius: 10,
  },
  buttonText: { fontSize: typography.sizes.base, fontWeight: typography.weights.semibold, color: colors.background },
});
