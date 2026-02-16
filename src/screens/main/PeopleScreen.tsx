import React from 'react';
import { View, Text, StyleSheet, FlatList, ImageBackground, Alert } from 'react-native';

const BACKGROUND_IMAGE = require('../../../Iron Background.png');
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { MainStackParamList } from '../../navigation/types';
import { useAuth } from '../../hooks/useAuth';
import { useConnections } from '../../hooks/useConnections';
import { useActivePrayerRequestsForOwners } from '../../hooks/usePrayerRequests';
import { useRespondToConnectionRequest, useRemoveConnection } from '../../hooks/useConnections';
import { Card, EmptyState, Button, AnimatedListItem, PressableScale } from '../../components';
import { colors, typography, spacing, radii, shadows } from '../../theme';
import type { ConnectionWithProfile } from '../../types/database';

type Nav = NativeStackNavigationProp<MainStackParamList, 'MainTabs'>;

export function PeopleScreen() {
  const navigation = useNavigation<Nav>();
  const { userId } = useAuth();
  const { data: connections = [], isLoading } = useConnections(userId);
  const respond = useRespondToConnectionRequest();
  const removeConnection = useRemoveConnection();

  const accepted = connections.filter((c) => c.status === 'accepted');
  const pendingIncoming = connections.filter((c) => c.status === 'pending' && c.recipient_id === userId);
  const pendingOutgoing = connections.filter((c) => c.status === 'pending' && c.requester_id === userId);
  const ownerIds = accepted.map((c) => c.other.id);
  const { data: requestsByOwners = [] } = useActivePrayerRequestsForOwners(ownerIds);
  const countByOwner: Record<string, number> = {};
  requestsByOwners.forEach((r) => { countByOwner[r.owner_id] = (countByOwner[r.owner_id] ?? 0) + 1; });

  const openPerson = (person: ConnectionWithProfile['other']) => {
    navigation.getParent()?.navigate('PersonPray', { person });
  };

  const handleRemoveConnection = (item: ConnectionWithProfile) => {
    Alert.alert(
      'Remove connection',
      `Remove ${item.other.first_name} ${item.other.last_name} from your community?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => removeConnection.mutate(item.id),
        },
      ]
    );
  };

  const renderConnection = (item: ConnectionWithProfile, index: number) => {
    const count = countByOwner[item.other.id] ?? 0;
    return (
      <AnimatedListItem index={index}>
        <Card style={styles.connectionCard}>
          <PressableScale onPress={() => openPerson(item.other)} style={styles.connectionTap}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {item.other.first_name.charAt(0)}{item.other.last_name.charAt(0)}
              </Text>
            </View>
            <View style={styles.rowText}>
              <Text style={styles.name}>{item.other.first_name} {item.other.last_name}</Text>
              <Text style={styles.meta}>{count} active request{count !== 1 ? 's' : ''}</Text>
            </View>
          </PressableScale>
          <PressableScale
            onPress={() => handleRemoveConnection(item)}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            activeScale={0.92}
          >
            <View style={styles.removeBtn}>
              <Text style={styles.removeBtnText}>Remove</Text>
            </View>
          </PressableScale>
        </Card>
      </AnimatedListItem>
    );
  };

  if (isLoading) {
    return (
      <View style={styles.bgWrap}>
        <ImageBackground source={BACKGROUND_IMAGE} style={styles.background} resizeMode="cover" imageStyle={styles.bgImage}>
          <View style={styles.container}>
            <EmptyState title="Loading…" message="" />
          </View>
        </ImageBackground>
      </View>
    );
  }

  return (
    <View style={styles.bgWrap}>
      <ImageBackground source={BACKGROUND_IMAGE} style={styles.background} resizeMode="cover" imageStyle={styles.bgImage}>
        <View style={styles.container}>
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
                        <Text style={styles.meta}>@{c.other.username}</Text>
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
                        <Text style={styles.meta}>Pending</Text>
                      </View>
                    </View>
                  </Card>
                </AnimatedListItem>
              ))}
            </>
          )}

          <Text style={styles.sectionTitle}>Connections</Text>
          {accepted.length === 0 ? (
            <EmptyState title="No connections yet" message="Tap + to add someone." actionLabel="Add someone" onAction={() => navigation.getParent()?.navigate('AddPeople')} />
          ) : (
            <FlatList
              data={accepted}
              keyExtractor={(item) => item.id}
              renderItem={({ item, index }) => renderConnection(item, index)}
              contentContainerStyle={styles.list}
              ListEmptyComponent={null}
            />
          )}
        </View>
      </ImageBackground>
    </View>
  );
}

const styles = StyleSheet.create({
  bgWrap: { flex: 1, backgroundColor: colors.background },
  background: { flex: 1 },
  bgImage: { opacity: 0.12 },
  container: { flex: 1 },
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
  list: { paddingHorizontal: spacing.lg, paddingTop: 0, paddingBottom: spacing.xxl },
  connectionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm + 4,
    ...shadows.sm,
  },
  connectionTap: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  pendingCard: {
    marginBottom: spacing.sm + 4,
    marginHorizontal: spacing.lg,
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
  removeBtn: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm + 4,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  removeBtnText: {
    fontSize: typography.sizes.xs,
    color: colors.textSecondary,
    fontWeight: typography.weights.medium,
  },
});
