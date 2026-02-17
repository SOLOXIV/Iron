import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { MainStackParamList } from '../navigation/types';
import { useAuth } from '../hooks/useAuth';
import { useCreateFlock } from '../hooks/useFlocks';
import { useToast } from '../context/ToastContext';
import { Button, Input } from '../components';
import { colors, typography, spacing, radii } from '../theme';

type Nav = NativeStackNavigationProp<MainStackParamList>;

export function CreateFlockScreen() {
  const navigation = useNavigation<Nav>();
  const { userId } = useAuth();
  const { show } = useToast();
  const createFlock = useCreateFlock();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [createdCode, setCreatedCode] = useState<string | null>(null);

  const handleCreate = async () => {
    if (!name.trim()) {
      show('Enter a name for your flock', 'error');
      return;
    }
    if (!userId) return;
    try {
      const flock = await createFlock.mutateAsync({
        name: name.trim(),
        description: description.trim() || undefined,
        userId,
      });
      setCreatedCode(flock.join_code);
    } catch (e: any) {
      show(e.message || 'Failed to create flock', 'error');
    }
  };

  const handleCopyCode = async () => {
    if (createdCode) {
      await Clipboard.setStringAsync(createdCode);
      show('Join code copied!', 'success');
    }
  };

  if (createdCode) {
    return (
      <View style={styles.container}>
        <View style={styles.successCard}>
          <Text style={styles.successTitle}>Flock Created!</Text>
          <Text style={styles.successMessage}>
            Share this join code with others so they can request to join your flock.
          </Text>
          <View style={styles.codeContainer}>
            <Text style={styles.codeText}>{createdCode}</Text>
          </View>
          <Button title="Copy Join Code" onPress={handleCopyCode} style={styles.copyBtn} />
          <Button
            title="Go to Flock"
            variant="secondary"
            onPress={() => navigation.goBack()}
            style={styles.doneBtn}
          />
        </View>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.heading}>Create a Flock</Text>
      <Text style={styles.subheading}>
        Flocks let groups of people see and pray for each other's requests without needing individual connections.
      </Text>

      <Input
        label="Flock Name"
        value={name}
        onChangeText={setName}
        placeholder="e.g., Small Group, Bible Study"
        maxLength={60}
      />
      <View style={styles.spacer} />
      <Input
        label="Description (optional)"
        value={description}
        onChangeText={setDescription}
        placeholder="A brief description of this group"
        multiline
        maxLength={200}
      />
      <View style={styles.spacerLg} />
      <Button
        title="Create Flock"
        onPress={handleCreate}
        loading={createFlock.isPending}
        disabled={!name.trim()}
        style={styles.createBtn}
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
  spacer: { height: spacing.md },
  spacerLg: { height: spacing.xl },
  createBtn: { minHeight: 52 },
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
  codeContainer: {
    backgroundColor: colors.surfaceSubtle,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.xl,
    borderRadius: radii.lg,
    marginBottom: spacing.lg,
  },
  codeText: {
    fontSize: 32,
    fontWeight: typography.weights.bold,
    color: colors.primary,
    letterSpacing: 4,
    textAlign: 'center',
  },
  copyBtn: { minHeight: 52, width: '100%', marginBottom: spacing.sm },
  doneBtn: { minHeight: 44, width: '100%' },
});
