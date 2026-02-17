import React from 'react';
import { View, Text, StyleSheet, FlatList, Alert, SectionList } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { MainStackParamList } from '../navigation/types';
import { useAuth } from '../hooks/useAuth';
import {
  useFlockDetail,
  useFlockMembers,
  useFlockPendingRequests,
  useApproveMember,
  useDenyMember,
  useRemoveMember,
  useLeaveFlock,
  useDeleteFlock,
} from '../hooks/useFlocks';
import { useToast } from '../context/ToastContext';
import { useNavigation } from '@react-navigation/native';
import { Button, Card, AnimatedListItem, PressableScale } from '../components';
import { colors, typography, spacing, radii, shadows } from '../theme';
import type { FlockMemberWithProfile } from '../types/database';

export function FlockDetailScreen() {
  const route = useRoute<RouteProp<MainStackParamList, 'FlockDetail'>>();
  const navigation = useNavigation();
  const { flockId } = route.params;
  const { userId } = useAuth();
  const { show } = useToast();

  const { data: flock, isLoading: loadingFlock } = useFlockDetail(flockId);
  const { data: members = [], isLoading: loadingMembers } = useFlockMembers(flockId);
  const { data: pending = [] } = useFlockPendingRequests(flockId);
  const approveMember = useApproveMember();
  const denyMember = useDenyMember();
  const removeMember = useRemoveMember();
  const leaveFlock = useLeaveFlock();
  const deleteFlock = useDeleteFlock();

  const isAdmin = members.some((m) => m.user_id === userId && m.role === 'admin');

  const handleCopyCode = async () => {
    if (flock?.join_code) {
      await Clipboard.setStringAsync(flock.join_code);
      show('Join code copied!', 'success');
    }
  };

  const handleApprove = (member: FlockMemberWithProfile) => {
    approveMember.mutate(
      { flockId, userId: member.user_id },
      { onSuccess: () => show(`${member.profile.first_name} approved`, 'success') }
    );
  };

  const handleDeny = (member: FlockMemberWithProfile) => {
    denyMember.mutate(
      { flockId, userId: member.user_id },
      { onSuccess: () => show('Request denied', 'success') }
    );
  };

  const handleRemove = (member: FlockMemberWithProfile) => {
    const name = `${member.profile.first_name} ${member.profile.last_name}`;
    Alert.alert('Remove member', `Remove ${name} from this flock?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () =>
          removeMember.mutate(
            { flockId, userId: member.user_id },
            { onSuccess: () => show(`${member.profile.first_name} removed`, 'success') }
          ),
      },
    ]);
  };

  const handleLeave = () => {
    if (!userId) return;
    Alert.alert('Leave flock', 'Are you sure you want to leave this flock?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: () =>
          leaveFlock.mutate({ flockId, userId }, {
            onSuccess: () => {
              show('You left the flock', 'success');
              navigation.goBack();
            },
          }),
      },
    ]);
  };

  const handleDeleteFlock = () => {
    Alert.alert(
      'Delete flock',
      'This will permanently delete the flock and remove all members. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () =>
            deleteFlock.mutate({ flockId }, {
              onSuccess: () => {
                show('Flock deleted', 'success');
                navigation.goBack();
              },
              onError: () => show('Failed to delete flock', 'error'),
            }),
        },
      ]
    );
  };

  if (loadingFlock || loadingMembers) {
    return (
      <View style={styles.centered}>
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  if (!flock) {
    return (
      <View style={styles.centered}>
        <Text style={styles.loadingText}>Flock not found</Text>
      </View>
    );
  }

  const sections: { title: string; data: FlockMemberWithProfile[] }[] = [];
  if (isAdmin && pending.length > 0) {
    sections.push({ title: 'Pending Requests', data: pending });
  }
  sections.push({ title: `Members (${members.length})`, data: members });

  return (
    <View style={styles.container}>
      {/* Header card */}
      <View style={styles.headerCard}>
        <Text style={styles.flockName}>{flock.name}</Text>
        {flock.description ? (
          <Text style={styles.flockDesc}>{flock.description}</Text>
        ) : null}
        <View style={styles.codeRow}>
          <Text style={styles.codeLabel}>Join code:</Text>
          <PressableScale onPress={handleCopyCode}>
            <View style={styles.codeBadge}>
              <Text style={styles.codeText}>{flock.join_code}</Text>
            </View>
          </PressableScale>
        </View>
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(item) => item.user_id}
        contentContainerStyle={styles.list}
        renderSectionHeader={({ section: { title } }) => (
          <Text style={styles.sectionTitle}>{title}</Text>
        )}
        renderItem={({ item: member, index, section }) => {
          const isPending = section.title.startsWith('Pending');
          const isSelf = member.user_id === userId;
          const name = `${member.profile.first_name} ${member.profile.last_name}`;
          const initials = `${member.profile.first_name.charAt(0)}${member.profile.last_name.charAt(0)}`;

          return (
            <AnimatedListItem index={index}>
              <Card style={styles.memberCard}>
                <View style={styles.memberRow}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{initials}</Text>
                  </View>
                  <View style={styles.memberInfo}>
                    <Text style={styles.memberName}>
                      {name}
                      {isSelf ? ' (You)' : ''}
                      {member.role === 'admin' ? ' · Admin' : ''}
                    </Text>
                    <Text style={styles.memberUsername}>@{member.profile.username}</Text>
                  </View>
                </View>

                {isPending && isAdmin && (
                  <View style={styles.pendingActions}>
                    <Button
                      title="Approve"
                      onPress={() => handleApprove(member)}
                      style={styles.actionBtn}
                    />
                    <Button
                      title="Deny"
                      variant="secondary"
                      onPress={() => handleDeny(member)}
                      style={styles.actionBtn}
                    />
                  </View>
                )}

                {!isPending && isAdmin && !isSelf && (
                  <View style={styles.removeRow}>
                    <PressableScale onPress={() => handleRemove(member)}>
                      <Text style={styles.removeText}>Remove</Text>
                    </PressableScale>
                  </View>
                )}
              </Card>
            </AnimatedListItem>
          );
        }}
        ListFooterComponent={
          <View>
            {!isAdmin && (
              <Button
                title="Leave Flock"
                variant="secondary"
                onPress={handleLeave}
                style={styles.leaveBtn}
                textStyle={styles.leaveBtnText}
              />
            )}
            {isAdmin && (
              <Button
                title="Delete Flock"
                variant="secondary"
                onPress={handleDeleteFlock}
                style={styles.deleteBtn}
                textStyle={styles.deleteBtnText}
              />
            )}
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { fontSize: typography.sizes.base, color: colors.textSecondary },
  headerCard: {
    backgroundColor: colors.surface,
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  flockName: {
    fontSize: typography.sizes.xxl,
    fontWeight: typography.weights.bold,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  flockDesc: {
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
    marginBottom: spacing.md,
    lineHeight: 22,
  },
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  codeLabel: {
    fontSize: typography.sizes.sm,
    color: colors.textMuted,
    marginRight: spacing.sm,
  },
  codeBadge: {
    backgroundColor: colors.surfaceSubtle,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm + 4,
    borderRadius: radii.md,
  },
  codeText: {
    fontSize: typography.sizes.base,
    fontWeight: typography.weights.bold,
    color: colors.primary,
    letterSpacing: 2,
  },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
  sectionTitle: {
    fontSize: typography.sizes.xs,
    fontWeight: typography.weights.bold,
    color: colors.textMuted,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  memberCard: {
    marginBottom: spacing.sm,
    backgroundColor: 'rgba(255,255,255,0.55)',
    borderColor: colors.border,
    ...shadows.sm,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.border,
    marginRight: spacing.sm + 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: typography.sizes.sm,
    fontWeight: typography.weights.semibold,
    color: colors.textSecondary,
  },
  memberInfo: { flex: 1 },
  memberName: {
    fontSize: typography.sizes.base,
    fontWeight: typography.weights.semibold,
    color: colors.text,
  },
  memberUsername: {
    fontSize: typography.sizes.xs,
    color: colors.textMuted,
    marginTop: 1,
  },
  pendingActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  actionBtn: {
    flex: 1,
    paddingVertical: spacing.sm,
    minHeight: 40,
  },
  removeRow: {
    marginTop: spacing.sm,
    alignItems: 'flex-end',
  },
  removeText: {
    fontSize: typography.sizes.sm,
    color: colors.error,
    fontWeight: typography.weights.medium,
  },
  leaveBtn: {
    marginTop: spacing.lg,
    minHeight: 44,
  },
  leaveBtnText: {
    color: colors.error,
  },
  deleteBtn: {
    marginTop: spacing.lg,
    minHeight: 44,
    borderColor: colors.error,
  },
  deleteBtnText: {
    color: colors.error,
  },
});
