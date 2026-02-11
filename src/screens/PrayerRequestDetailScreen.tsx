import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useRoute } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MainStackParamList } from '../navigation/types';
import { useAuth } from '../hooks/useAuth';
import { useSinglePrayerRequest } from '../hooks/usePrayerRequests';
import { usePrayerEventsForRequest } from '../hooks/usePrayerEvents';
import { useUpdatePrayerRequest } from '../hooks/usePrayerRequests';
import { Card, StatusPill, Button } from '../components';
import { useToast } from '../context/ToastContext';
import { colors, typography } from '../theme';
import type { PrayerRequestStatus } from '../types/database';

type Props = NativeStackScreenProps<MainStackParamList, 'PrayerRequestDetail'>;

const STATUS_OPTIONS: PrayerRequestStatus[] = ['active', 'answered', 'still_waiting', 'changed'];

const STATUS_LABELS: Record<PrayerRequestStatus, string> = {
  active: 'Active',
  answered: 'Answered',
  still_waiting: 'Still Waiting',
  changed: 'Changed',
};

export function PrayerRequestDetailScreen() {
  const { params } = useRoute<Props['route']>();
  const { requestId, ownerId } = params;
  const { userId } = useAuth();
  const { show } = useToast();
  const { data: request, isLoading } = useSinglePrayerRequest(requestId);
  const { data: myEvents = [] } = usePrayerEventsForRequest(requestId, userId);
  const updateRequest = useUpdatePrayerRequest();

  const [displayStatus, setDisplayStatus] = useState<PrayerRequestStatus | null>(null);
  useEffect(() => {
    if (request?.status) setDisplayStatus(request.status);
  }, [request?.status]);

  const canEdit = request && (request.owner_id === userId || request.created_by_id === userId);

  const setStatus = async (status: PrayerRequestStatus) => {
    if (!requestId) return;
    setDisplayStatus(status);
    try {
      await updateRequest.mutateAsync({ id: requestId, updates: { status } });
      show('Updated', 'success');
    } catch {
      setDisplayStatus(request?.status ?? null);
      show('Update failed', 'error');
    }
  };

  const archive = async () => {
    if (!requestId) return;
    try {
      await updateRequest.mutateAsync({ id: requestId, updates: { is_archived: true } });
      show('Archived', 'success');
    } catch {
      show('Failed', 'error');
    }
  };

  if (isLoading || !request) {
    return (
      <View style={styles.container}>
        <Text style={styles.muted}>Loading…</Text>
      </View>
    );
  }

  const timeframe = request.end_date ? new Date(request.end_date).toLocaleDateString() : 'Ongoing';

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Card>
        <Text style={styles.title}>{request.title}</Text>
        {request.description ? <Text style={styles.desc}>{request.description}</Text> : null}
        <Text style={styles.meta}>Added by {request.owner_id === userId ? 'you' : 'connection'} · {timeframe}</Text>
        <StatusPill status={displayStatus ?? request.status} />
      </Card>

      {canEdit && (
        <>
          <Text style={styles.sectionTitle}>Update status</Text>
          <View style={styles.statusRow}>
            {STATUS_OPTIONS.map((s) => (
              <Button
                key={s}
                title={STATUS_LABELS[s]}
                variant={(displayStatus ?? request.status) === s ? 'primary' : 'secondary'}
                onPress={() => setStatus(s)}
                style={styles.statusBtn}
              />
            ))}
          </View>
          <Button title="Archive request" variant="secondary" onPress={archive} style={styles.archiveBtn} />
        </>
      )}

      <Text style={styles.sectionTitle}>Recent prayers from you</Text>
      {myEvents.length === 0 ? (
        <Text style={styles.muted}>None yet</Text>
      ) : (
        myEvents.slice(0, 10).map((e) => (
          <Text key={e.id} style={styles.eventItem}>
            {new Date(e.created_at).toLocaleString()} — {e.type === 'voice' ? 'Voice' : 'Prayed'}
          </Text>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 24 },
  title: { fontSize: typography.sizes.xl, fontWeight: typography.weights.semibold, color: colors.text },
  desc: { fontSize: typography.sizes.base, color: colors.textSecondary, marginTop: 8 },
  meta: { fontSize: typography.sizes.sm, color: colors.textMuted, marginTop: 8 },
  sectionTitle: { fontSize: typography.sizes.base, fontWeight: typography.weights.semibold, color: colors.text, marginTop: 24, marginBottom: 12 },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statusBtn: { marginBottom: 8 },
  archiveBtn: { marginTop: 8 },
  eventItem: { fontSize: typography.sizes.sm, color: colors.textSecondary, marginBottom: 4 },
  muted: { fontSize: typography.sizes.base, color: colors.textMuted },
});
