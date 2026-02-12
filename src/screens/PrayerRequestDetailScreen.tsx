import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useRoute } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MainStackParamList } from '../navigation/types';
import { useAuth } from '../hooks/useAuth';
import { useSinglePrayerRequest } from '../hooks/usePrayerRequests';
import { usePrayerEventsForRequest, useVoicePrayersForRequest, type VoicePrayerForRequest } from '../hooks/usePrayerEvents';
import { useUpdatePrayerRequest } from '../hooks/usePrayerRequests';
import { Card, StatusPill, Button } from '../components';
import { useToast } from '../context/ToastContext';
import { supabase } from '../lib/supabase';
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
  const { data: voicePrayers = [] } = useVoicePrayersForRequest(requestId, userId);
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

      <Text style={styles.sectionTitle}>Voice prayers</Text>
      {voicePrayers.length === 0 ? (
        <Text style={styles.muted}>None yet</Text>
      ) : (
        voicePrayers.map((vp) => (
          <VoicePrayerDetailItem key={vp.id} item={vp} userId={userId!} />
        ))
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

function VoicePrayerDetailItem({ item, userId }: { item: VoicePrayerForRequest; userId: string }) {
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [sound, setSound] = useState<any>(null);
  const isReceived = item.recipient_id === userId;
  const label = isReceived ? `${item.sender_name} sent you a voice prayer` : `You sent to ${item.recipient_name}`;

  const loadAndPlay = async () => {
    setLoading(true);
    try {
      const { Audio } = await import('expo-av');
      const { data: url } = await supabase.storage.from('voice-prayers').createSignedUrl(item.audio_path, 3600);
      if (!url?.signedUrl) return;
      const { sound: s } = await Audio.Sound.createAsync({ uri: url.signedUrl });
      setSound(s);
      s.setOnPlaybackStatusUpdate((status) => {
        if (status?.isLoaded && status.didJustFinish) setPlaying(false);
      });
      await s.playAsync();
      setPlaying(true);
    } finally {
      setLoading(false);
    }
  };

  const toggle = () => {
    if (sound) {
      if (playing) sound.pauseAsync();
      else sound.playAsync();
      setPlaying(!playing);
    } else loadAndPlay();
  };

  useEffect(() => () => { sound?.unloadAsync(); }, [sound]);

  return (
    <Card style={styles.voiceCard}>
      <Text style={styles.voiceLabel}>{label}</Text>
      <Text style={styles.muted}>{new Date(item.created_at).toLocaleString()}</Text>
      <TouchableOpacity onPress={loading ? undefined : toggle} style={styles.playBtn} disabled={loading}>
        {loading ? <ActivityIndicator size="small" color={colors.primary} /> : <Text style={styles.playBtnText}>{playing ? 'Pause' : 'Play'}</Text>}
      </TouchableOpacity>
    </Card>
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
  voiceCard: { marginBottom: 12 },
  voiceLabel: { fontSize: typography.sizes.base, color: colors.text },
  playBtn: { marginTop: 8, paddingVertical: 8, alignItems: 'center' },
  playBtnText: { fontSize: typography.sizes.sm, color: colors.primary, fontWeight: typography.weights.medium },
  muted: { fontSize: typography.sizes.base, color: colors.textMuted },
});
