import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator, ImageBackground, RefreshControl, Pressable, Modal, TouchableOpacity, TouchableWithoutFeedback } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const BACKGROUND_IMAGE = require('../../../Iron Background.png');
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { MainStackParamList } from '../../navigation/types';
import { useAuth } from '../../hooks/useAuth';
import { useAcceptedConnections } from '../../hooks/useConnections';
import { useHomeFeedInfinite } from '../../hooks/usePrayerRequests';
import { useFlockMemberIdsForFeed, useMyFlocks } from '../../hooks/useFlocks';
import { supabase } from '../../lib/supabase';
import { log as diag } from '../../lib/diagnostics';
import { EmptyState, CardSkeleton, DebugPanel, AnimatedListItem, SegmentedControl } from '../../components';
import { useToast } from '../../context/ToastContext';
import { colors, typography, spacing, radii, shadows } from '../../theme';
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

  const [selectedFlockId, setSelectedFlockId] = useState<string | null>(null);
  const [flockPickerOpen, setFlockPickerOpen] = useState(false);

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
  const { data: myFlocks = [] } = useMyFlocks(userId);
  const activeFlocks = useMemo(() => myFlocks.filter((f) => f.my_status === 'active'), [myFlocks]);

  // Auto-select first flock when switching to flocks scope or when flocks load
  useEffect(() => {
    if (scope === 'flocks' && activeFlocks.length > 0 && !selectedFlockId) {
      setSelectedFlockId(activeFlocks[0].id);
    }
  }, [scope, activeFlocks, selectedFlockId]);

  const selectedFlock = useMemo(
    () => activeFlocks.find((f) => f.id === selectedFlockId) ?? null,
    [activeFlocks, selectedFlockId]
  );

  const {
    data: flockMemberIds = [],
    isLoading: loadingFlockIds,
    refetch: refetchFlockIds,
  } = useFlockMemberIdsForFeed(userId, selectedFlockId);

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

  const handleFlockSelect = useCallback((flockId: string) => {
    setSelectedFlockId(flockId);
    setFlockPickerOpen(false);
  }, []);

  /* ── Scope toggle bar + flock picker ── */
  const ScopeToggle = (
    <View style={styles.scopeBar}>
      <SegmentedControl
        options={['Connections', 'Flocks']}
        selectedIndex={scopeIndex}
        onChange={handleScopeChange}
      />
      {scope === 'flocks' && activeFlocks.length > 1 && (
        <Pressable
          style={styles.flockPicker}
          onPress={() => setFlockPickerOpen(true)}
        >
          <Text style={styles.flockPickerText} numberOfLines={1}>
            {selectedFlock?.name ?? 'Select Flock'}
          </Text>
          <Text style={styles.flockPickerChevron}>▾</Text>
        </Pressable>
      )}
      {scope === 'flocks' && activeFlocks.length === 1 && selectedFlock && (
        <View style={styles.flockLabel}>
          <Text style={styles.flockLabelText} numberOfLines={1}>{selectedFlock.name}</Text>
        </View>
      )}
    </View>
  );

  const FlockPickerModal = (
    <Modal
      visible={flockPickerOpen}
      transparent
      animationType="fade"
      onRequestClose={() => setFlockPickerOpen(false)}
    >
      <TouchableWithoutFeedback onPress={() => setFlockPickerOpen(false)}>
        <View style={styles.modalOverlay}>
          <TouchableWithoutFeedback>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Select Flock</Text>
              {activeFlocks.map((f) => (
                <TouchableOpacity
                  key={f.id}
                  style={[
                    styles.modalOption,
                    f.id === selectedFlockId && styles.modalOptionSelected,
                  ]}
                  onPress={() => handleFlockSelect(f.id)}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.modalOptionText,
                      f.id === selectedFlockId && styles.modalOptionTextSelected,
                    ]}
                    numberOfLines={1}
                  >
                    {f.name}
                  </Text>
                  <Text style={styles.modalOptionMeta}>
                    {f.member_count} member{f.member_count !== 1 ? 's' : ''}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );

  if (loading) {
    return (
      <View style={styles.bgWrap}>
        <ImageBackground source={BACKGROUND_IMAGE} style={styles.background} resizeMode="cover" imageStyle={styles.bgImage}>
          {FlockPickerModal}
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
          {FlockPickerModal}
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

  const noConnections = scope === 'connections' && !connections?.length;
  const noFlocks = scope === 'flocks' && activeFlocks.length === 0;

  if (noConnections || noFlocks) {
    return (
      <View style={styles.bgWrap}>
        <ImageBackground source={BACKGROUND_IMAGE} style={styles.background} resizeMode="cover" imageStyle={styles.bgImage}>
          {FlockPickerModal}
          <View style={[styles.container, styles.containerTopPadding]}>
            {ScopeToggle}
            <EmptyState
              title={noConnections ? 'No connections yet' : 'No flocks yet'}
              message={
                noConnections
                  ? 'Add someone to pray for and to pray for you.'
                  : 'Join or create a flock in the Community tab to see prayer requests here.'
              }
              actionLabel={noConnections ? 'Add someone' : undefined}
              onAction={noConnections ? openAddSomeone : undefined}
            />
          </View>
        </ImageBackground>
      </View>
    );
  }

  if (feedItems.length === 0) {
    const isFlocks = scope === 'flocks';
    return (
      <View style={styles.bgWrap}>
        <ImageBackground source={BACKGROUND_IMAGE} style={styles.background} resizeMode="cover" imageStyle={styles.bgImage}>
          {FlockPickerModal}
          <View style={styles.container}>
            {ScopeToggle}
            <Text style={styles.subheader}>
              {isFlocks
                ? `No prayer requests in ${selectedFlock?.name ?? 'this flock'} yet.`
                : '0 people are counting on your prayers today.'}
            </Text>
            <EmptyState
              title={isFlocks ? 'No active requests' : 'No active requests'}
              message={
                isFlocks
                  ? 'When flock members create prayer requests visible to this flock, they\'ll appear here.'
                  : 'Ask for prayer or create a request for someone you\'re connected with.'
              }
              actionLabel={isFlocks ? undefined : 'Create request'}
              onAction={isFlocks ? undefined : openCreateRequest}
            />
          </View>
        </ImageBackground>
      </View>
    );
  }

  return (
    <View style={styles.bgWrap}>
      <ImageBackground source={BACKGROUND_IMAGE} style={styles.background} resizeMode="cover" imageStyle={styles.bgImage}>
        {FlockPickerModal}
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
  /* ── Flock picker ── */
  flockPicker: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm + 4,
    paddingVertical: spacing.sm + 4,
    paddingHorizontal: spacing.md,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  flockPickerText: {
    fontSize: typography.sizes.base,
    fontWeight: typography.weights.semibold,
    color: colors.text,
    flex: 1,
  },
  flockPickerChevron: {
    fontSize: typography.sizes.base,
    color: colors.textMuted,
    marginLeft: spacing.sm,
  },
  flockLabel: {
    marginTop: spacing.sm + 4,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: 'rgba(255, 255, 255, 0.65)',
    borderRadius: radii.md,
  },
  flockLabelText: {
    fontSize: typography.sizes.base,
    fontWeight: typography.weights.semibold,
    color: colors.text,
  },
  /* ── Flock picker modal ── */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  modalContent: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: colors.background,
    borderRadius: radii.lg,
    padding: spacing.lg,
    ...shadows.lg,
  },
  modalTitle: {
    fontSize: typography.sizes.lg,
    fontWeight: typography.weights.bold,
    color: colors.text,
    marginBottom: spacing.md,
  },
  modalOption: {
    paddingVertical: spacing.sm + 4,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    marginBottom: spacing.xs,
  },
  modalOptionSelected: {
    backgroundColor: colors.surfaceSubtle,
  },
  modalOptionText: {
    fontSize: typography.sizes.base,
    fontWeight: typography.weights.medium,
    color: colors.text,
  },
  modalOptionTextSelected: {
    fontWeight: typography.weights.bold,
    color: colors.primary,
  },
  modalOptionMeta: {
    fontSize: typography.sizes.xs,
    color: colors.textMuted,
    marginTop: 2,
  },
});
