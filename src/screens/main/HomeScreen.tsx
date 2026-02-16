import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator, ImageBackground, RefreshControl, Pressable } from 'react-native';

const BACKGROUND_IMAGE = require('../../../Iron Background.png');
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { MainStackParamList } from '../../navigation/types';
import type { ProfilePublic } from '../../types/database';
import { useAuth } from '../../hooks/useAuth';
import { useAcceptedConnections } from '../../hooks/useConnections';
import { useHomeFeedInfinite, type FeedPrayerRequest } from '../../hooks/usePrayerRequests';
import { supabase } from '../../lib/supabase';
import { log as diag } from '../../lib/diagnostics';
import { useCreatePrayerEvent } from '../../hooks/usePrayerEvents';
import { EmptyState, CardSkeleton, Button, StatusPill, DebugPanel, AnimatedListItem, PressableScale } from '../../components';
import { useToast } from '../../context/ToastContext';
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

export function HomeScreen() {
  const navigation = useNavigation<Nav>();
  const { userId } = useAuth();
  const {
    data: connections = [],
    isLoading: loadingConn,
    isError: errorConn,
    error: connectionsError,
    refetch: refetchConn,
  } = useAcceptedConnections(userId);
  const connectionOwnerIds = (connections ?? []).map((c) => c.other.id);
  const {
    data,
    isLoading: loadingFeed,
    isError: errorFeed,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch: refetchFeed,
    isRefetching,
  } = useHomeFeedInfinite(connectionOwnerIds);

  const feedItems = (data?.pages ?? []).flat();
  const loading = loadingConn || loadingFeed;
  const error = errorConn || errorFeed;
  const count = feedItems.length;
  const [showDebug, setShowDebug] = useState(false);
  const debugTapCount = useRef(0);
  const reachabilityChecked = useRef(false);

  useEffect(() => {
    if (!userId || reachabilityChecked.current) return;
    reachabilityChecked.current = true;
    const start = Date.now();
    const REACH_MS = 20000;
    Promise.race([
      supabase.from('profiles').select('id').eq('id', userId).limit(1).maybeSingle(),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), REACH_MS)),
    ])
      .then((result: any) => {
        const elapsed = Date.now() - start;
        if (result?.error) {
          diag('Reachability', 'Supabase request failed', 'error', { elapsed, code: result.error.code, message: result.error.message });
        } else {
          diag('Reachability', 'Supabase reachable', 'info', { elapsed });
        }
      })
      .catch((e) => {
        diag('Reachability', 'Supabase unreachable or timed out', 'error', { elapsed: Date.now() - start, err: String(e?.message || e) });
      });
  }, [userId]);

  const isFirstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (isFirstFocus.current) {
        isFirstFocus.current = false;
        return;
      }
      refetchFeed();
    }, [refetchFeed])
  );

  const onRefresh = useCallback(() => {
    refetchFeed();
  }, [refetchFeed]);

  const openAddSomeone = () => {
    navigation.getParent()?.navigate('AddPeople');
  };

  const openCreateRequest = () => {
    navigation.getParent()?.navigate('MainTabs', { screen: 'Create' });
  };

  const handleDebugTap = useCallback(() => {
    debugTapCount.current += 1;
    if (debugTapCount.current >= 5) {
      debugTapCount.current = 0;
      setShowDebug(true);
    }
  }, []);

  const handleRetry = useCallback(() => {
    if (errorConn) refetchConn();
    if (errorFeed) refetchFeed();
  }, [errorConn, errorFeed, refetchConn, refetchFeed]);

  if (loading) {
    return (
      <View style={styles.bgWrap}>
        <ImageBackground source={BACKGROUND_IMAGE} style={styles.background} resizeMode="cover" imageStyle={styles.bgImage}>
          <DebugPanel
            visible={showDebug}
            onClose={() => setShowDebug(false)}
            extra={{
              userId,
              loadingConn,
              loadingFeed,
              errorConn,
              errorFeed,
              connectionsCount: connections?.length ?? 0,
              feedItemCount: feedItems.length,
            }}
          />
          <Pressable onPress={handleDebugTap} style={styles.container}>
            <Text style={styles.subheader}>People are counting on your prayers today.</Text>
            <View style={styles.list}>
              <CardSkeleton />
              <CardSkeleton />
              <CardSkeleton />
            </View>
          </Pressable>
        </ImageBackground>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.bgWrap}>
        <ImageBackground source={BACKGROUND_IMAGE} style={styles.background} resizeMode="cover" imageStyle={styles.bgImage}>
          <DebugPanel
            visible={showDebug}
            onClose={() => setShowDebug(false)}
            extra={{
              userId,
              loadingConn,
              loadingFeed,
              errorConn,
              errorFeed,
              connectionsCount: connections?.length ?? 0,
              feedItemCount: feedItems.length,
            }}
          />
          <View style={[styles.container, styles.containerTopPadding]}>
            <EmptyState
              title="Couldn't load"
              message={
                (connectionsError?.message ?? '').toLowerCase().includes('timeout')
                  ? 'Requests are timing out. Check your internet (try Wi‑Fi and cellular). Open Debug for details, then tap Retry.'
                  : 'Check your connection and try again. Tap Debug below for details.'
              }
              actionLabel="Retry"
              onAction={handleRetry}
            />
            <Pressable onPress={handleDebugTap} style={styles.debugTrigger}>
              <Text style={styles.debugHint}>Debug (tap 5x)</Text>
            </Pressable>
          </View>
        </ImageBackground>
      </View>
    );
  }

  if (!connections?.length) {
    return (
      <View style={styles.bgWrap}>
        <ImageBackground source={BACKGROUND_IMAGE} style={styles.background} resizeMode="cover" imageStyle={styles.bgImage}>
          <View style={[styles.container, styles.containerTopPadding]}>
            <EmptyState
              title="No connections yet"
              message="Add someone to pray for and to pray for you."
              actionLabel="Add someone"
              onAction={openAddSomeone}
            />
          </View>
        </ImageBackground>
      </View>
    );
  }

  if (feedItems.length === 0) {
    return (
      <View style={styles.bgWrap}>
        <ImageBackground source={BACKGROUND_IMAGE} style={styles.background} resizeMode="cover" imageStyle={styles.bgImage}>
          <View style={styles.container}>
            <Text style={styles.subheader}>0 people are counting on your prayers today.</Text>
            <EmptyState
              title="No active requests"
              message="Ask for prayer or create a request for someone you're connected with."
              actionLabel="Create request"
              onAction={openCreateRequest}
            />
          </View>
        </ImageBackground>
      </View>
    );
  }

  return (
    <View style={styles.bgWrap}>
      <ImageBackground source={BACKGROUND_IMAGE} style={styles.background} resizeMode="cover" imageStyle={styles.bgImage}>
        <View style={styles.container}>
          <Text style={styles.subheader}>
            {count} {count === 1 ? 'person is' : 'people are'} counting on your prayers today.
          </Text>
          <FlatList
            data={feedItems}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            renderItem={({ item, index }) => (
              <AnimatedListItem index={index}>
                <PrayerCard item={item} userId={userId!} navigation={navigation} />
              </AnimatedListItem>
            )}
            onEndReached={() => {
              if (hasNextPage && !isFetchingNextPage) fetchNextPage();
            }}
            onEndReachedThreshold={0.5}
            refreshControl={
              <RefreshControl
                refreshing={isRefetching}
                onRefresh={onRefresh}
                tintColor={colors.primary}
              />
            }
            ListFooterComponent={
              isFetchingNextPage ? (
                <View style={styles.footerLoader}>
                  <ActivityIndicator size="small" color={colors.primary} />
                </View>
              ) : null
            }
          />
        </View>
      </ImageBackground>
    </View>
  );
}

function PrayerCard({
  item,
  userId,
  navigation,
}: {
  item: FeedPrayerRequest;
  userId: string;
  navigation: Nav;
}) {
  const { show } = useToast();
  const { profile } = useAuth();
  const createPrayerEvent = useCreatePrayerEvent(profile?.first_name ?? 'Someone', item.title);
  const addedByLine = item.owner_id !== item.created_by_id
    ? `Added by ${item.created_by_name}`
    : null;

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
    <View style={styles.prayerCardBox}>
      <View style={styles.prayerCardInner}>
        <View style={styles.prayerCardCenter}>
          <View style={styles.titleRow}>
            <Text style={styles.prayerTitle}>{item.title}</Text>
            <StatusPill status={item.status} />
          </View>
          {item.description ? (
            <Text style={styles.prayerDescription} numberOfLines={4}>{item.description}</Text>
          ) : null}
          <Text style={styles.captionText}>
            For {item.owner_name}
            {addedByLine ? ` · ${addedByLine}` : ''}
            {' · '}{formatFeedDate(item.created_at)}
          </Text>
        </View>
        <View style={styles.cardActions}>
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
    </View>
  );
}

const styles = StyleSheet.create({
  bgWrap: { flex: 1, backgroundColor: colors.background },
  background: { flex: 1 },
  bgImage: { opacity: 0.18 },
  container: { flex: 1 },
  subheader: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl - 4,
    paddingBottom: spacing.md,
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
    fontWeight: typography.weights.medium,
  },
  containerTopPadding: {
    paddingTop: spacing.lg,
  },
  list: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xxl },
  footerLoader: { paddingVertical: spacing.md, alignItems: 'center' },
  prayerCardBox: {
    marginBottom: spacing.md,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
    borderWidth: 1,
    borderColor: colors.prayerCardBorderGlass,
    borderRadius: radii.lg,
    minHeight: 280,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    ...shadows.md,
  },
  prayerCardInner: {
    width: '100%',
    flex: 1,
    minHeight: 230,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  prayerCardCenter: {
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
  prayerTitle: {
    fontSize: typography.sizes.xl,
    fontWeight: typography.weights.bold,
    color: colors.text,
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  prayerDescription: {
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
    marginTop: spacing.sm,
    lineHeight: 22,
    textAlign: 'center',
  },
  captionText: {
    fontSize: typography.sizes.xs,
    color: colors.textMuted,
    marginTop: spacing.sm + 4,
    textAlign: 'center',
    letterSpacing: 0.2,
  },
  cardActions: { width: '100%', marginTop: spacing.md },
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
  debugTrigger: { padding: spacing.md, alignItems: 'center' },
  debugHint: { fontSize: typography.sizes.sm, color: colors.textMuted },
});
