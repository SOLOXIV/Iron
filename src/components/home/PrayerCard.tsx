import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { MainStackParamList } from '../../navigation/types';
import type { ProfilePublic } from '../../types/database';
import type { FeedPrayerRequest } from '../../hooks/usePrayerRequests';
import { useAuth } from '../../hooks/useAuth';
import { useCreatePrayerEvent } from '../../hooks/usePrayerEvents';
import { useToast } from '../../context/ToastContext';
import { Button, StatusPill } from '../../components';
import { colors, typography, spacing, radii, shadows } from '../../theme';

type Nav = NativeStackNavigationProp<MainStackParamList, 'MainTabs'>;

function formatFeedDate(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  if (diff < 86400000) return 'Today';
  if (diff < 172800000) return 'Yesterday';
  if (diff < 604800000) return d.toLocaleDateString(undefined, { weekday: 'long' });
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

interface PrayerCardProps {
  item: FeedPrayerRequest;
  userId: string;
  navigation: Nav;
  /** Total number of requests in this person's stack */
  totalCount?: number;
  /** When true, disable button pointer events (during swipe) */
  buttonsDisabled?: boolean;
}

export function PrayerCard({ item, userId, navigation, totalCount, buttonsDisabled }: PrayerCardProps) {
  const { show } = useToast();
  const { profile } = useAuth();
  const createPrayerEvent = useCreatePrayerEvent(profile?.first_name ?? 'Someone', item.title);

  const ownerAsProfile: ProfilePublic = {
    id: item.owner_id,
    first_name: item.owner_first_name,
    last_name: item.owner_last_name,
    username: '',
    avatar_url: null,
  };

  const handlePrayingForYou = async () => {
    try {
      await createPrayerEvent.mutateAsync({
        prayer_request_id: item.id,
        prayed_for_user_id: item.owner_id,
        prayed_by_user_id: userId,
        type: 'tap',
      });
      show('Prayer sent. They\'ve been notified.', 'success');
    } catch {
      show('Something went wrong', 'error');
    }
  };

  const handleVoicePrayer = () => {
    createPrayerEvent
      .mutateAsync({
        prayer_request_id: item.id,
        prayed_for_user_id: item.owner_id,
        prayed_by_user_id: userId,
        type: 'voice',
      })
      .then((event: { id: string }) => {
        navigation.navigate('VoicePrayer', {
          person: ownerAsProfile,
          request: item,
          prayerEventId: event.id,
        });
      })
      .catch(() => show('Could not start voice prayer', 'error'));
  };

  return (
    <View style={styles.card}>
      {/* Top-left: name + count badge top-right */}
      <View style={styles.header}>
        <Text style={styles.recipientName}>{item.owner_name}</Text>
        {totalCount != null && totalCount > 1 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{totalCount} Active Requests</Text>
          </View>
        )}
      </View>

      {/* Center content */}
      <View style={styles.center}>
        <View style={styles.titleRow}>
          <Text style={styles.title}>{item.title}</Text>
          <StatusPill status={item.status} />
        </View>
        <Text style={styles.dateLine}>{formatFeedDate(item.created_at)}</Text>
        {item.description ? (
          <Text style={styles.description} numberOfLines={3}>{item.description}</Text>
        ) : null}
      </View>

      {/* Actions */}
      <View style={styles.actions} pointerEvents={buttonsDisabled ? 'none' : 'auto'}>
        <Button
          title="Praying for You"
          onPress={handlePrayingForYou}
          loading={createPrayerEvent.isPending}
          style={styles.primaryAction}
        />
        <View style={styles.secondaryActions}>
          <Button
            title="Send a Voice Prayer"
            onPress={handleVoicePrayer}
            variant="secondary"
            style={styles.secondaryBtn}
            textStyle={styles.secondaryBtnText}
          />
          <Button
            title="Comments"
            variant="secondary"
            onPress={() => (navigation.getParent() as any)?.navigate('PrayerRequestDetail', { requestId: item.id, ownerId: item.owner_id })}
            style={styles.commentsBtn}
            textStyle={styles.secondaryBtnText}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderWidth: 1,
    borderColor: colors.prayerCardBorderGlass,
    borderRadius: radii.lg,
    minHeight: 280,
    padding: spacing.lg,
    overflow: 'hidden',
    ...shadows.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: spacing.md,
  },
  recipientName: {
    fontSize: typography.sizes.xxl,
    fontWeight: typography.weights.bold,
    color: colors.text,
    letterSpacing: -0.3,
    flex: 1,
  },
  badge: {
    backgroundColor: colors.surfaceSubtle,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radii.full,
    marginLeft: spacing.sm,
  },
  badgeText: {
    fontSize: typography.sizes.xs,
    color: colors.textSecondary,
    fontWeight: typography.weights.semibold,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    width: '100%',
  },
  title: {
    fontSize: typography.sizes.lg,
    fontWeight: typography.weights.semibold,
    color: colors.text,
    textAlign: 'center',
  },
  dateLine: {
    fontSize: typography.sizes.xs,
    color: colors.textMuted,
    marginTop: spacing.xs,
    textAlign: 'center',
    letterSpacing: 0.2,
  },
  description: {
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
    marginTop: spacing.sm,
    lineHeight: 22,
    textAlign: 'center',
  },
  actions: { width: '100%', marginTop: spacing.md },
  primaryAction: {
    marginBottom: spacing.sm,
    minHeight: 52,
  },
  secondaryActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  secondaryBtn: {
    flex: 1,
    minHeight: 40,
    paddingVertical: spacing.sm,
    marginRight: spacing.sm,
    shadowOpacity: 0,
    elevation: 0,
  },
  commentsBtn: {
    minHeight: 40,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    shadowOpacity: 0,
    elevation: 0,
  },
  secondaryBtnText: {
    fontSize: typography.sizes.sm,
    fontWeight: typography.weights.medium,
  },
});
