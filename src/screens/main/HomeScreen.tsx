import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator, ImageBackground, RefreshControl, Pressable } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const BACKGROUND_IMAGE = require('../../../Iron Background.png');
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { MainStackParamList } from '../../navigation/types';
import { useAuth } from '../../hooks/useAuth';
import { useAcceptedConnections } from '../../hooks/useConnections';
import { useHomeFeedInfinite } from '../../hooks/usePrayerRequests';
import { useFlockMemberIdsForFeed } from '../../hooks/useFlocks';
import { supabase } from '../../lib/supabase';
import { log as diag } from '../../lib/diagnostics';
import { EmptyState, CardSkeleton, DebugPanel, AnimatedListItem, SegmentedControl } from '../../components';
import { useToast } from '../../context/ToastContext';
import { colors, typography, spacing } from '../../theme';
import { groupPrayerRequests, type RecipientGroup } from '../../utils/groupPrayerRequests';
import { PrayerStack } from '../../components/home/PrayerStack';

type Nav = NativeStackNavigationProp<MainStackParamList, 'MainTabs'>;
type FeedScope = 'connections' | 'flocks';

const SCOPE_STORAGE_KEY = 'home_feed_scope';

export function HomeScreen() {
  const navigation = useNavigation<Nav>();
  const { userId } = useAuth();
  const [scope, setScope] = useState<FeedScope>('connections');
  const [scopeLoaded, setScopeLoaded] = useState(false);

  // Restore persisted scope
  useEffect(() => {
    AsyncStorage.getItem(SCOPE_STORAGE_KEY).then((val) => {
      if (val === 'flocks') setScope('flocks');
      setScopeLoaded(true);
    });
  }, []);

  const handleScopeChange = useCallback((index: number) => {
    const next: FeedScope = index === 0 ? 'connections' : 'flocks';
    setScope(next);
    AsyncStorage.setItem(SCOPE_STORAGE_KEY, next);
  }, []);

  /* ── Connections scope data ── */
  const {
    data: connections = [],
    isLoading: loadingConn,
    isError: errorConn,
    error: connectionsError,
    refetch: refetchConn,
  } = useAcceptedConnections(userId);
  const connectionOwnerIds = useMemo(
    () => (connections ?? []).map((c) => c.other.id),
    [connections]
  );

  /* ── Flocks scope data ── */
  const {
    data: flockMemberIds = [],
    isLoading: loadingFlockIds,
    refetch: refetchFlockIds,
  } = useFlockMemberIdsForFeed(userId);

  /* ── Choose which owner IDs to feed ── */
  const ownerIds = scope === 'connections' ? connectionOwnerIds : flockMemberIds;

  const {
    data,
    isLoading: loadingFeed,
    isError: errorFeed,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch: refetchFeed,
    isRefetching,
  } = useHomeFeedInfinite(ownerIds);

  const feedItems = (data?.pages ?? []).flat();
  const groups = useMemo(() => groupPrayerRequests(feedItems), [feedItems]);

  const loading =
    !scopeLoaded ||
    (scope === 'connections' ? loadingConn || loadingFeed : loadingFlockIds || loadingFeed);
  const error = scope === 'connections' ? errorConn || errorFeed : errorFeed;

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
    if (scope === 'flocks') refetchFlockIds();
    if (scope === 'connections') refetchConn();
    refetchFeed();
  }, [scope, refetchFeed, refetchFlockIds, refetchConn]);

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

  const peopleCount = groups.length;
  const scopeIndex = scope === 'connections' ? 0 : 1;

  /* ── Scope toggle bar ── */
  const ScopeToggle = (
    <View style={styles.scopeBar}>
      <SegmentedControl
        options={['Connections', 'Flocks']}
        selectedIndex={scopeIndex}
        onChange={handleScopeChange}
      />
    </View>
  );

  if (loading) {
    return (
      <View style={styles.bgWrap}>
        <ImageBackground source={BACKGROUND_IMAGE} style={styles.background} resizeMode="cover" imageStyle={styles.bgImage}>
          <DebugPanel
            visible={showDebug}
            onClose={() => setShowDebug(false)}
            extra={{ userId, loadingConn, loadingFeed, errorConn, errorFeed, connectionsCount: connections?.length ?? 0, feedItemCount: feedItems.length }}
          />
          <Pressable onPress={handleDebugTap} style={styles.container}>
            {ScopeToggle}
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
            extra={{ userId, loadingConn, loadingFeed, errorConn, errorFeed, connectionsCount: connections?.length ?? 0, feedItemCount: feedItems.length }}
          />
          <View style={[styles.container, styles.containerTopPadding]}>
            {ScopeToggle}
            <EmptyState
              title="Couldn't load"
              message={
                (connectionsError?.message ?? '').toLowerCase().includes('timeout')
                  ? 'Requests are timing out. Check your internet (try Wi\u2011Fi and cellular). Open Debug for details, then tap Retry.'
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

  const isEmpty =
    (scope === 'connections' && !connections?.length) ||
    (scope === 'flocks' && flockMemberIds.length === 0);

  if (isEmpty) {
    return (
      <View style={styles.bgWrap}>
        <ImageBackground source={BACKGROUND_IMAGE} style={styles.background} resizeMode="cover" imageStyle={styles.bgImage}>
          <View style={[styles.container, styles.containerTopPadding]}>
            {ScopeToggle}
            <EmptyState
              title={scope === 'connections' ? 'No connections yet' : 'No flocks yet'}
              message={
                scope === 'connections'
                  ? 'Add someone to pray for and to pray for you.'
                  : 'Join or create a flock in the Community tab to see prayer requests here.'
              }
              actionLabel={scope === 'connections' ? 'Add someone' : undefined}
              onAction={scope === 'connections' ? openAddSomeone : undefined}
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
            {ScopeToggle}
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
          {ScopeToggle}
          <Text style={styles.subheader}>
            {peopleCount} {peopleCount === 1 ? 'person is' : 'people are'} counting on your prayers today.
          </Text>
          <FlatList
            data={groups}
            keyExtractor={(g) => g.recipientId}
            contentContainerStyle={styles.list}
            renderItem={({ item: group, index }) => (
              <AnimatedListItem index={index}>
                <PrayerStack
                  group={group}
                  userId={userId!}
                  navigation={navigation}
                />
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

const styles = StyleSheet.create({
  bgWrap: { flex: 1, backgroundColor: colors.background },
  background: { flex: 1 },
  bgImage: { opacity: 0.18 },
  container: { flex: 1 },
  scopeBar: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  subheader: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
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
  debugTrigger: { padding: spacing.md, alignItems: 'center' },
  debugHint: { fontSize: typography.sizes.sm, color: colors.textMuted },
});
