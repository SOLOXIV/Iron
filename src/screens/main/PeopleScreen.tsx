import React from 'react';
import { View, Text, StyleSheet, ScrollView, ImageBackground, Alert } from 'react-native';
import * as Clipboard from 'expo-clipboard';

const BACKGROUND_IMAGE = require('../../../Iron Background.png');
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { MainStackParamList } from '../../navigation/types';
import { useAuth } from '../../hooks/useAuth';
import { useConnections } from '../../hooks/useConnections';
import { useActivePrayerRequestsForOwners } from '../../hooks/usePrayerRequests';
import { useRespondToConnectionRequest, useRemoveConnection } from '../../hooks/useConnections';
import { useMyFlocks } from '../../hooks/useFlocks';
import { Card, EmptyState, Button, AnimatedListItem, PressableScale } from '../../components';
import { useToast } from '../../context/ToastContext';
import { colors, typography, spacing, radii, shadows } from '../../theme';
import type { ConnectionWithProfile, FlockWithMeta } from '../../types/database';

type Nav = NativeStackNavigationProp<MainStackParamList, 'MainTabs'>;

export function PeopleScreen() {
  const navigation = useNavigation<Nav>();
  const { userId } = useAuth();
  const { data: connections = [], isLoading } = useConnections(userId);
  const respond = useRespondToConnectionRequest();
  const removeConnection = useRemoveConnection();
  const { show } = useToast();
  const { data: flocks = [] } = useMyFlocks(userId);

  const accepted = connections.filter((c) => c.status === 'accepted');
  const pendingIncoming = connections.filter((c) => c.status === 'pending' && c.recipient_id === userId);
  const pendingOutgoing = connections.filter((c) => c.status === 'pending' && c.requester_id === userId);
  const ownerIds = accepted.map((c) => c.other.id);
  const { data: requestsByOwners = [] } = useActivePrayerRequestsForOwners(ownerIds);
  const countByOwner: Record<string, number> = {};
  requestsByOwners.forEach((r) => { countByOwner[r.owner_id] = (countByOwner[r.owner_id] ?? 0) + 1; });

  const activeFlocks = flocks.filter((f) => f.my_status === 'active');
  const pendingFlocks = flocks.filter((f) => f.my_status === 'pending');

  const openPerson = (person: ConnectionWithProfile['other']) => {
    navigation.getParent()?.navigate('PersonPray', { person });
  };

  const openFlock = (flock: FlockWithMeta) => {
    navigation.getParent()?.navigate('FlockDetail', { flockId: flock.id });
  };

  const handleMoreMenu = (item: ConnectionWithProfile) => {
    const fullName = `${item.other.first_name} ${item.other.last_name}`;
    const username = item.other.username;
    Alert.alert(
      fullName,
      undefined,
      [
        {
          text: `Copy username (@${username})`,
          onPress: async () => {
            await Clipboard.setStringAsync(username);
            show('Username copied', 'success');
          },
        },
        {
          text: 'Remove connection',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              'Remove connection',
              `Remove ${fullName} from your community?`,
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Remove',
                  style: 'destructive',
                  onPress: () => removeConnection.mutate(item.id),
                },
              ]
            );
          },
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  if (isLoading) {
    return (
      <View style={styles.bgWrap}>
        <ImageBackground source={BACKGROUND_IMAGE} style={styles.background} resizeMode="cover" imageStyle={styles.bgImage}>
          <View style={styles.container}>
            <EmptyState title="Loading..." message="" />
          </View>
        </ImageBackground>
      </View>
    );
  }

  return (
    <View style={styles.bgWrap}>
      <ImageBackground source={BACKGROUND_IMAGE} style={styles.background} resizeMode="cover" imageStyle={styles.bgImage}>
        <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent}>
          {/* ── Flocks ── */}
          <Text style={styles.sectionTitle}>Flocks</Text>
          <View style={styles.flockActions}>
            <Button
              title="Create Flock"
              onPress={() => navigation.getParent()?.navigate('CreateFlock')}
              style={styles.flockActionBtn}
            />
            <Button
              title="Join Flock"
              variant="secondary"
              onPress={() => navigation.getParent()?.navigate('JoinFlock')}
              style={styles.flockActionBtn}
            />
          </View>

          {pendingFlocks.length > 0 && (
            <>
              {pendingFlocks.map((f, i) => (
                <AnimatedListItem key={f.id} index={i}>
                  <Card style={styles.flockCard}>
                    <View style={styles.flockRow}>
                      <View style={styles.flockIcon}>
                        <Text style={styles.flockIconText}>F</Text>
                      </View>
                      <View style={styles.rowText}>
                        <Text style={styles.name}>{f.name}</Text>
                        <Text style={styles.flockMeta}>Pending approval</Text>
                      </View>
                    </View>
                  </Card>
                </AnimatedListItem>
              ))}
            </>
          )}

          {activeFlocks.length === 0 ? (
            <View style={styles.emptyFlocks}>
              <Text style={styles.emptyFlocksText}>No flocks yet. Create one or join with a code.</Text>
            </View>
          ) : (
            activeFlocks.map((f, i) => (
              <AnimatedListItem key={f.id} index={i}>
                <PressableScale onPress={() => openFlock(f)}>
                  <Card style={styles.flockCard}>
                    <View style={styles.flockRow}>
                      <View style={styles.flockIcon}>
                        <Text style={styles.flockIconText}>F</Text>
                      </View>
                      <View style={styles.rowText}>
                        <Text style={styles.name}>{f.name}</Text>
                        <Text style={styles.flockMeta}>
                          {f.member_count} member{f.member_count !== 1 ? 's' : ''}
                          {f.my_role === 'admin' ? ' · Admin' : ''}
                        </Text>
                      </View>
                      <View style={styles.chevron}>
                        <Text style={styles.chevronText}>›</Text>
                      </View>
                    </View>
                  </Card>
                </PressableScale>
              </AnimatedListItem>
            ))
          )}

          {/* ── Pending connection requests ── */}
          {pendingIncoming.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>Pending requests</Text>
              {pendingIncoming.map((c, index) => (
                <AnimatedListItem key={c.id} index={index}>
                  <Card style={styles.pendingCard}>
                    <View style={styles.pendingRow}>
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>
                          {c.other.first_name.charAt(0)}{c.other.last_name.charAt(0)}
                        </Text>
                      </View>
                      <View style={styles.rowText}>
                        <Text style={styles.name}>{c.other.first_name} {c.other.last_name}</Text>
                        <Text style={styles.username}>@{c.other.username}</Text>
                      </View>
                    </View>
                    <View style={styles.actions}>
                      <Button title="Accept" onPress={() => respond.mutateAsync({ connectionId: c.id, status: 'accepted' })} style={styles.smallBtn} />
                      <Button title="Decline" variant="secondary" onPress={() => respond.mutateAsync({ connectionId: c.id, status: 'declined' })} style={styles.smallBtn} />
                    </View>
                  </Card>
                </AnimatedListItem>
              ))}
            </>
          )}

          {pendingOutgoing.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>Sent</Text>
              {pendingOutgoing.map((c, index) => (
                <AnimatedListItem key={c.id} index={index}>
                  <Card style={styles.pendingCard}>
                    <View style={styles.pendingRow}>
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>
                          {c.other.first_name.charAt(0)}{c.other.last_name.charAt(0)}
                        </Text>
                      </View>
                      <View style={styles.rowText}>
                        <Text style={styles.name}>{c.other.first_name} {c.other.last_name}</Text>
                        <Text style={styles.username}>@{c.other.username} · Pending</Text>
                      </View>
                    </View>
                  </Card>
                </AnimatedListItem>
              ))}
            </>
          )}

          {/* ── Connections ── */}
          <Text style={styles.sectionTitle}>Connections</Text>
          {accepted.length === 0 ? (
            <EmptyState title="No connections yet" message="Tap + to add someone." actionLabel="Add someone" onAction={() => navigation.getParent()?.navigate('AddPeople')} />
          ) : (
            accepted.map((item, index) => {
              const count = countByOwner[item.other.id] ?? 0;
              return (
                <AnimatedListItem key={item.id} index={index}>
                  <Card style={styles.connectionCard}>
                    <PressableScale onPress={() => openPerson(item.other)} pressableStyle={styles.connectionTapOuter} style={styles.connectionTap}>
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>
                          {item.other.first_name.charAt(0)}{item.other.last_name.charAt(0)}
                        </Text>
                      </View>
                      <View style={styles.rowText}>
                        <Text style={styles.name}>{item.other.first_name} {item.other.last_name}</Text>
                        <Text style={styles.username}>@{item.other.username}</Text>
                        <Text style={styles.meta}>{count} active request{count !== 1 ? 's' : ''}</Text>
                      </View>
                    </PressableScale>
                    <PressableScale
                      onPress={() => handleMoreMenu(item)}
                      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                      activeScale={0.88}
                    >
                      <View style={styles.moreBtn}>
                        <Text style={styles.moreBtnText}>···</Text>
                      </View>
                    </PressableScale>
                  </Card>
                </AnimatedListItem>
              );
            })
          )}
        </ScrollView>
      </ImageBackground>
    </View>
  );
}

const styles = StyleSheet.create({
  bgWrap: { flex: 1, backgroundColor: colors.background },
  background: { flex: 1 },
  bgImage: { opacity: 0.12 },
  container: { flex: 1 },
  scrollContent: { paddingBottom: spacing.xxl },
  sectionTitle: {
    fontSize: typography.sizes.xs,
    fontWeight: typography.weights.bold,
    color: colors.textMuted,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  /* ── Flocks ── */
  flockActions: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  flockActionBtn: {
    flex: 1,
    minHeight: 44,
  },
  flockCard: {
    marginBottom: spacing.sm + 4,
    marginHorizontal: spacing.lg,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
    borderColor: colors.prayerCardBorderGlass,
    ...shadows.sm,
  },
  flockRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  flockIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.primary,
    marginRight: spacing.sm + 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flockIconText: {
    fontSize: typography.sizes.lg,
    fontWeight: typography.weights.bold,
    color: '#FFFFFF',
  },
  flockMeta: {
    fontSize: typography.sizes.xs,
    color: colors.textMuted,
    marginTop: 1,
  },
  chevron: {
    marginLeft: spacing.sm,
  },
  chevronText: {
    fontSize: 24,
    color: colors.textMuted,
    fontWeight: typography.weights.light,
  },
  emptyFlocks: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  emptyFlocksText: {
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  /* ── Connections ── */
  connectionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm + 4,
    marginHorizontal: spacing.lg,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
    borderColor: colors.prayerCardBorderGlass,
    ...shadows.sm,
  },
  connectionTapOuter: {
    flex: 1,
  },
  connectionTap: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  pendingCard: {
    marginBottom: spacing.sm + 4,
    marginHorizontal: spacing.lg,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
    borderColor: colors.prayerCardBorderGlass,
  },
  pendingRow: {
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
  rowText: { flex: 1 },
  name: {
    fontSize: typography.sizes.base,
    fontWeight: typography.weights.semibold,
    color: colors.text,
  },
  username: {
    fontSize: typography.sizes.xs,
    color: colors.textMuted,
    marginTop: 1,
  },
  meta: {
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    marginTop: 2,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm + 4,
  },
  smallBtn: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm + 4,
    flex: 1,
  },
  moreBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceSubtle,
  },
  moreBtnText: {
    fontSize: typography.sizes.lg,
    color: colors.textSecondary,
    fontWeight: typography.weights.bold,
    lineHeight: 20,
    letterSpacing: 1,
  },
});
