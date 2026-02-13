import React, { useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ImageBackground, Alert } from 'react-native';

const BACKGROUND_IMAGE = require('../../../Iron Background.png');
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { MainStackParamList } from '../../navigation/types';
import { useAuth } from '../../hooks/useAuth';
import { useConnections } from '../../hooks/useConnections';
import { useActivePrayerRequestsForOwners } from '../../hooks/usePrayerRequests';
import { useRespondToConnectionRequest, useRemoveConnection } from '../../hooks/useConnections';
import { Card, EmptyState, Button } from '../../components';
import { colors, typography } from '../../theme';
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

  const renderConnection = (item: ConnectionWithProfile) => {
    const count = countByOwner[item.other.id] ?? 0;
    return (
      <View style={styles.connectionRow}>
        <TouchableOpacity onPress={() => openPerson(item.other)} activeOpacity={0.8} style={styles.connectionTap}>
          <View style={styles.avatar} />
          <View style={styles.rowText}>
            <Text style={styles.name}>{item.other.first_name} {item.other.last_name}</Text>
            <Text style={styles.meta}>{count} active request{count !== 1 ? 's' : ''}</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => handleRemoveConnection(item)}
          style={styles.removeBtn}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Text style={styles.removeBtnText}>Remove</Text>
        </TouchableOpacity>
      </View>
    );
  };

  if (isLoading) {
    return (
      <ImageBackground source={BACKGROUND_IMAGE} style={styles.background} resizeMode="cover">
        <View style={styles.container}>
          <EmptyState title="Loading…" message="" />
        </View>
      </ImageBackground>
    );
  }

  return (
    <ImageBackground source={BACKGROUND_IMAGE} style={styles.background} resizeMode="cover">
      <View style={styles.container}>
        {pendingIncoming.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>Pending requests</Text>
          {pendingIncoming.map((c) => (
            <Card key={c.id} style={styles.row}>
              <View style={styles.avatar} />
              <View style={styles.rowText}>
                <Text style={styles.name}>{c.other.first_name} {c.other.last_name}</Text>
                <Text style={styles.meta}>@{c.other.username}</Text>
              </View>
              <View style={styles.actions}>
                <Button title="Accept" onPress={() => respond.mutateAsync({ connectionId: c.id, status: 'accepted' })} style={styles.smallBtn} />
                <Button title="Decline" variant="secondary" onPress={() => respond.mutateAsync({ connectionId: c.id, status: 'declined' })} style={styles.smallBtn} />
              </View>
            </Card>
          ))}
        </>
      )}

      {pendingOutgoing.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>Sent</Text>
          {pendingOutgoing.map((c) => (
            <Card key={c.id} style={styles.row}>
              <View style={styles.avatar} />
              <View style={styles.rowText}>
                <Text style={styles.name}>{c.other.first_name} {c.other.last_name}</Text>
                <Text style={styles.meta}>Pending</Text>
              </View>
            </Card>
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
          renderItem={({ item }) => (
            <Card style={styles.row}>
              {renderConnection(item)}
            </Card>
          )}
          contentContainerStyle={styles.list}
          ListEmptyComponent={null}
        />
      )}
      </View>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  background: { flex: 1 },
  container: { flex: 1 },
  sectionTitle: { fontSize: typography.sizes.sm, fontWeight: typography.weights.semibold, color: colors.textSecondary, paddingHorizontal: 24, marginTop: 16, marginBottom: 8 },
  list: { padding: 24, paddingTop: 0 },
  connectionRow: { flexDirection: 'row', alignItems: 'center' },
  connectionTap: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  removeBtn: { paddingVertical: 8, paddingHorizontal: 12 },
  removeBtnText: { fontSize: typography.sizes.sm, color: colors.error },
  row: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.border, marginRight: 12 },
  rowText: { flex: 1 },
  name: { fontSize: typography.sizes.base, fontWeight: typography.weights.semibold, color: colors.text },
  meta: { fontSize: typography.sizes.sm, color: colors.textSecondary, marginTop: 2 },
  actions: { flexDirection: 'row', gap: 8 },
  smallBtn: { paddingVertical: 8, paddingHorizontal: 12 },
});
