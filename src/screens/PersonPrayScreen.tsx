import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useRoute, useNavigation } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MainStackParamList } from '../navigation/types';
import { useAuth } from '../hooks/useAuth';
import { usePrayerRequestsForPerson } from '../hooks/usePrayerRequests';
import { usePrayerEventsForRequest } from '../hooks/usePrayerEvents';
import { useCreatePrayerEvent } from '../hooks/usePrayerEvents';
import { Card, Button, StatusPill } from '../components';
import { useToast } from '../context/ToastContext';
import { colors, typography } from '../theme';

type Props = NativeStackScreenProps<MainStackParamList, 'PersonPray'>;

export function PersonPrayScreen() {
  const { params } = useRoute<Props['route']>();
  const navigation = useNavigation<Props['navigation']>();
  const { userId } = useAuth();
  const { show } = useToast();
  const person = params.person;

  const { data: requests = [], isLoading } = usePrayerRequestsForPerson(person.id);
  const visibleRequests = requests.filter(
    (r) =>
      (r.status === 'active' || r.status === 'still_waiting' || r.status === 'changed' || r.status === 'answered') &&
      (!r.end_date || new Date(r.end_date) >= new Date())
  );

  const openRequestDetail = (requestId: string) => {
    navigation.navigate('PrayerRequestDetail', { requestId, ownerId: person.id });
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.subheader}>Prayer requests</Text>
      {isLoading ? (
        <Text style={styles.muted}>Loading…</Text>
      ) : visibleRequests.length === 0 ? (
        <Text style={styles.muted}>No prayer requests.</Text>
      ) : (
        visibleRequests.map((req) => (
          <RequestCard
            key={req.id}
            request={req}
            person={person}
            userId={userId!}
            onOpenDetail={() => openRequestDetail(req.id)}
            onVoicePrayer={(eventId) => navigation.navigate('VoicePrayer', { person, request: req, prayerEventId: eventId })}
          />
        ))
      )}
    </ScrollView>
  );
}

function RequestCard({
  request,
  person,
  userId,
  onOpenDetail,
  onVoicePrayer,
}: {
  request: any;
  person: { first_name: string; last_name: string };
  userId: string;
  onOpenDetail: () => void;
  onVoicePrayer: (eventId: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const personName = `${person.first_name} ${person.last_name}`;
  const { profile } = useAuth();
  const { data: recentEvents = [] } = usePrayerEventsForRequest(request.id, userId);
  const createEvent = useCreatePrayerEvent(profile?.first_name ?? 'Someone', request.title);
  const { show } = useToast();

  const handleTapPrayed = async () => {
    try {
      await createEvent.mutateAsync({
        prayer_request_id: request.id,
        prayed_for_user_id: request.owner_id,
        prayed_by_user_id: userId,
        type: 'tap',
      });
      show('Prayer recorded', 'success');
    } catch (e) {
      show('Something went wrong', 'error');
    }
  };

  const handleVoicePrayer = () => {
    createEvent
      .mutateAsync({
        prayer_request_id: request.id,
        prayed_for_user_id: request.owner_id,
        prayed_by_user_id: userId,
        type: 'voice',
      })
      .then((event: { id: string }) => onVoicePrayer(event.id))
      .catch(() => show('Could not start voice prayer', 'error'));
  };

  const timeframe = request.end_date
    ? new Date(request.end_date).toLocaleDateString()
    : 'Ongoing';

  return (
    <Card style={styles.card}>
      <TouchableOpacity onPress={onOpenDetail} activeOpacity={0.8}>
        <Text style={styles.title}>{request.title}</Text>
        {request.description ? (
          <>
            <Text style={styles.desc} numberOfLines={expanded ? undefined : 2}>{request.description}</Text>
            <TouchableOpacity onPress={() => setExpanded(!expanded)}>
              <Text style={styles.more}>{expanded ? 'Less' : 'More'}</Text>
            </TouchableOpacity>
          </>
        ) : null}
        <View style={styles.metaRow}>
          <Text style={styles.meta}>Added by {personName} · {timeframe}</Text>
        </View>
        <StatusPill status={request.status} />
      </TouchableOpacity>
      <View style={styles.actions}>
        <Button title="I prayed" onPress={handleTapPrayed} loading={createEvent.isPending} style={styles.btn} />
        <Button title="Voice prayer" variant="secondary" onPress={handleVoicePrayer} style={styles.btn} />
      </View>
      {recentEvents.length > 0 && (
        <View style={styles.recent}>
          <Text style={styles.recentTitle}>Recent</Text>
          {recentEvents.slice(0, 3).map((e) => (
            <Text key={e.id} style={styles.recentItem}>{formatTime(e.created_at)} — {e.type === 'voice' ? 'Voice' : 'Prayed'}</Text>
          ))}
        </View>
      )}
    </Card>
  );
}

function formatTime(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  if (diff < 86400000) return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return d.toLocaleDateString();
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 24 },
  subheader: { fontSize: typography.sizes.base, color: colors.textSecondary, marginBottom: 16 },
  muted: { fontSize: typography.sizes.base, color: colors.textMuted, marginBottom: 16 },
  card: { marginBottom: 16 },
  title: { fontSize: typography.sizes.lg, fontWeight: typography.weights.semibold, color: colors.text },
  desc: { fontSize: typography.sizes.sm, color: colors.textSecondary, marginTop: 6 },
  more: { fontSize: typography.sizes.sm, color: colors.primary, marginTop: 4 },
  metaRow: { flexDirection: 'row', marginTop: 8 },
  meta: { fontSize: typography.sizes.xs, color: colors.textMuted },
  actions: { flexDirection: 'row', gap: 12, marginTop: 12 },
  btn: { flex: 1 },
  recent: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
  recentTitle: { fontSize: typography.sizes.xs, color: colors.textMuted, marginBottom: 4 },
  recentItem: { fontSize: typography.sizes.xs, color: colors.textSecondary },
});
