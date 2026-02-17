import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../hooks/useAuth';
import { useJoinFlockByCode } from '../hooks/useFlocks';
import { sendFlockJoinRequestNotification } from '../lib/notifications';
import { useToast } from '../context/ToastContext';
import { Button, Input } from '../components';
import { colors, typography, spacing, radii } from '../theme';

export function JoinFlockScreen() {
  const navigation = useNavigation();
  const { userId, profile } = useAuth();
  const { show } = useToast();
  const joinFlock = useJoinFlockByCode();

  const [code, setCode] = useState('');
  const [joined, setJoined] = useState<{ name: string } | null>(null);

  const handleJoin = async () => {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) {
      show('Enter a join code', 'error');
      return;
    }
    if (!userId) return;
    try {
      const result = await joinFlock.mutateAsync({ joinCode: trimmed, userId });
      setJoined({ name: result.flock.name });

      const requesterName = profile ? `${profile.first_name} ${profile.last_name}` : 'Someone';
      sendFlockJoinRequestNotification({
        flockId: result.flock.id,
        requesterName,
      });
    } catch (e: any) {
      show(e.message || 'Failed to join flock', 'error');
    }
  };

  if (joined) {
    return (
      <View style={styles.container}>
        <View style={styles.successCard}>
          <Text style={styles.successTitle}>Request Sent!</Text>
          <Text style={styles.successMessage}>
            Your request to join {joined.name} has been sent. The flock admin will review it.
          </Text>
          <Button
            title="Done"
            onPress={() => navigation.goBack()}
            style={styles.doneBtn}
          />
        </View>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.heading}>Join a Flock</Text>
      <Text style={styles.subheading}>
        Enter the 6-character join code shared by the flock creator.
      </Text>

      <Input
        label="Join Code"
        value={code}
        onChangeText={(t) => setCode(t.toUpperCase())}
        placeholder="e.g., ABC123"
        autoCapitalize="characters"
        maxLength={6}
      />
      <View style={styles.spacerLg} />
      <Button
        title="Request to Join"
        onPress={handleJoin}
        loading={joinFlock.isPending}
        disabled={code.trim().length < 4}
        style={styles.joinBtn}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingTop: spacing.xl },
  heading: {
    fontSize: typography.sizes.xxl,
    fontWeight: typography.weights.bold,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  subheading: {
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
    marginBottom: spacing.xl,
    lineHeight: 22,
  },
  spacerLg: { height: spacing.xl },
  joinBtn: { minHeight: 52 },
  successCard: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  successTitle: {
    fontSize: typography.sizes.xxl,
    fontWeight: typography.weights.bold,
    color: colors.text,
    marginBottom: spacing.sm,
  },
  successMessage: {
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.xl,
    lineHeight: 22,
  },
  doneBtn: { minHeight: 52, width: '100%' },
});
