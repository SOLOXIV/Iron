import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, TextInput, KeyboardAvoidingView, Platform } from 'react-native';
import { useRoute } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MainStackParamList } from '../navigation/types';
import { useAuth } from '../hooks/useAuth';
import { useSinglePrayerRequest, useUpdatePrayerRequestVisibility } from '../hooks/usePrayerRequests';
import { usePrayerEventsForRequest, useVoicePrayersForRequest, type VoicePrayerForRequest } from '../hooks/usePrayerEvents';
import { useUpdatePrayerRequest } from '../hooks/usePrayerRequests';
import { useCommentsForRequest, useAddComment } from '../hooks/useComments';
import { useAcceptedConnections } from '../hooks/useConnections';
import { useMyFlocks } from '../hooks/useFlocks';
import { Card, StatusPill, Button, Chip, PressableScale } from '../components';
import { useToast } from '../context/ToastContext';
import { supabase } from '../lib/supabase';
import { sendCommentNotification } from '../lib/notifications';
import { colors, typography, spacing, radii } from '../theme';
import type { PrayerRequestStatus, PrayerRequestVisibility } from '../types/database';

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
  const { userId, profile } = useAuth();
  const { show } = useToast();
  const { data: request, isLoading } = useSinglePrayerRequest(requestId);
  const { data: myEvents = [] } = usePrayerEventsForRequest(requestId, userId);
  const { data: voicePrayers = [] } = useVoicePrayersForRequest(requestId, userId);
  const { data: comments = [], isLoading: commentsLoading } = useCommentsForRequest(requestId);
  const addComment = useAddComment();
  const updateRequest = useUpdatePrayerRequest();
  const [commentDraft, setCommentDraft] = useState('');

  const [displayStatus, setDisplayStatus] = useState<PrayerRequestStatus | null>(null);
  useEffect(() => {
    if (request?.status) setDisplayStatus(request.status);
  }, [request?.status]);

  const canEdit = request && (request.owner_id === userId || request.created_by_id === userId);

  /* ── Visibility editor ── */
  const { data: connections = [] } = useAcceptedConnections(userId);
  const { data: myFlocks = [] } = useMyFlocks(userId);
  const activeFlocks = useMemo(() => myFlocks.filter((f) => f.my_status === 'active'), [myFlocks]);
  const updateVisibility = useUpdatePrayerRequestVisibility();

  const [visMode, setVisMode] = useState<PrayerRequestVisibility>('all');
  const [visUserIds, setVisUserIds] = useState<string[]>([]);
  const [visFlockIds, setVisFlockIds] = useState<string[]>([]);
  const [visEditing, setVisEditing] = useState(false);

  useEffect(() => {
    if (request) setVisMode(request.visibility_type);
  }, [request?.visibility_type]);

  const toggleVisUser = useCallback((uid: string) => {
    setVisUserIds((prev) => prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]);
  }, []);
  const toggleVisFlock = useCallback((fid: string) => {
    setVisFlockIds((prev) => prev.includes(fid) ? prev.filter((id) => id !== fid) : [...prev, fid]);
  }, []);

  const saveVisibility = async () => {
    if (!requestId) return;
    try {
      await updateVisibility.mutateAsync({
        requestId,
        visibility_type: visMode,
        visible_to_user_ids: visUserIds,
        visible_to_flock_ids: visFlockIds,
      });
      show('Visibility updated', 'success');
      setVisEditing(false);
    } catch {
      show('Failed to update visibility', 'error');
    }
  };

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

  const submitComment = async () => {
    const body = commentDraft.trim();
    if (!body || !userId || !requestId || !request) return;
    try {
      await addComment.mutateAsync({ prayer_request_id: requestId, user_id: userId, body });
      setCommentDraft('');
      show('Comment added', 'success');
      if (request.owner_id !== userId) {
        await sendCommentNotification({
          recipientUserId: request.owner_id,
          commenterFirstName: profile?.first_name ?? 'Someone',
          prayerRequestTitle: request.title,
        });
      }
    } catch {
      show('Failed to add comment', 'error');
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

  function formatCommentTime(iso: string) {
    const d = new Date(iso);
    const now = new Date();
    const diff = now.getTime() - d.getTime();
    if (diff < 60000) return 'Just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)} min ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)} hr ago`;
    return d.toLocaleDateString();
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={0}>
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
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

          {/* ── Visibility editor ── */}
          <Text style={styles.sectionTitle}>Visibility</Text>
          {!visEditing ? (
            <View style={styles.visibilitySummary}>
              <Text style={styles.visibilitySummaryText}>
                {request.visibility_type === 'all' && 'Visible to all connections'}
                {request.visibility_type === 'selected' && 'Visible to selected people'}
                {request.visibility_type === 'flock' && 'Visible to specific flocks'}
              </Text>
              <Button
                title="Edit"
                variant="text"
                onPress={() => {
                  setVisMode(request.visibility_type);
                  setVisUserIds([]);
                  setVisFlockIds([]);
                  setVisEditing(true);
                }}
                style={styles.editVisBtn}
              />
            </View>
          ) : (
            <View style={styles.visibilityEditor}>
              <View style={styles.visChipRow}>
                <Chip label="All connections" active={visMode === 'all'} onPress={() => setVisMode('all')} />
                <Chip label="Select people" active={visMode === 'selected'} onPress={() => setVisMode('selected')} />
                {activeFlocks.length > 0 && (
                  <Chip label="Specific flocks" active={visMode === 'flock'} onPress={() => setVisMode('flock')} />
                )}
              </View>

              {visMode === 'selected' && connections.length > 0 && (
                <View style={styles.visPickerList}>
                  {connections.map((c) => {
                    const selected = visUserIds.includes(c.other.id);
                    return (
                      <PressableScale key={c.other.id} onPress={() => toggleVisUser(c.other.id)} activeScale={0.98}>
                        <View style={[styles.visPickerItem, selected && styles.visPickerItemActive]}>
                          <Text style={styles.visPickerItemText}>{c.other.first_name} {c.other.last_name}</Text>
                          <Text style={styles.visPickerCheck}>{selected ? '✓' : ''}</Text>
                        </View>
                      </PressableScale>
                    );
                  })}
                </View>
              )}

              {visMode === 'flock' && (
                <View style={styles.visPickerList}>
                  {activeFlocks.map((f) => {
                    const selected = visFlockIds.includes(f.id);
                    return (
                      <PressableScale key={f.id} onPress={() => toggleVisFlock(f.id)} activeScale={0.98}>
                        <View style={[styles.visPickerItem, selected && styles.visPickerItemActive]}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.visPickerItemText}>{f.name}</Text>
                            <Text style={styles.visPickerMeta}>{f.member_count} member{f.member_count !== 1 ? 's' : ''}</Text>
                          </View>
                          <Text style={styles.visPickerCheck}>{selected ? '✓' : ''}</Text>
                        </View>
                      </PressableScale>
                    );
                  })}
                </View>
              )}

              <View style={styles.visActions}>
                <Button
                  title="Save"
                  onPress={saveVisibility}
                  loading={updateVisibility.isPending}
                  disabled={
                    (visMode === 'selected' && visUserIds.length === 0) ||
                    (visMode === 'flock' && visFlockIds.length === 0)
                  }
                  style={styles.visSaveBtn}
                />
                <Button
                  title="Cancel"
                  variant="secondary"
                  onPress={() => setVisEditing(false)}
                  style={styles.visCancelBtn}
                />
              </View>
            </View>
          )}
        </>
      )}

      <Text style={styles.sectionTitle}>Comments</Text>
      {commentsLoading ? (
        <Text style={styles.muted}>Loading…</Text>
      ) : comments.length === 0 ? (
        <Text style={styles.muted}>No comments yet</Text>
      ) : (
        comments.map((c) => (
          <Card key={c.id} style={styles.commentCard}>
            <Text style={styles.commentAuthor}>{c.author_name}</Text>
            <Text style={styles.commentBody}>{c.body}</Text>
            <Text style={styles.commentTime}>{formatCommentTime(c.created_at)}</Text>
          </Card>
        ))
      )}
      <View style={styles.commentInputRow}>
        <TextInput
          style={styles.commentInput}
          placeholder="Add a comment…"
          placeholderTextColor={colors.textMuted}
          value={commentDraft}
          onChangeText={setCommentDraft}
          multiline
          maxLength={500}
          editable={!addComment.isPending}
        />
        <Button
          title="Post"
          onPress={submitComment}
          loading={addComment.isPending}
          disabled={!commentDraft.trim()}
          style={styles.commentSubmitBtn}
        />
      </View>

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
    </KeyboardAvoidingView>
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
  scroll: { flex: 1 },
  content: { padding: 24, paddingBottom: 32 },
  title: { fontSize: typography.sizes.xl, fontWeight: typography.weights.semibold, color: colors.text },
  desc: { fontSize: typography.sizes.base, color: colors.textSecondary, marginTop: 8 },
  meta: { fontSize: typography.sizes.sm, color: colors.textMuted, marginTop: 8 },
  sectionTitle: { fontSize: typography.sizes.base, fontWeight: typography.weights.semibold, color: colors.text, marginTop: 24, marginBottom: 12 },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statusBtn: { marginBottom: 8 },
  archiveBtn: { marginTop: 8 },
  commentCard: { marginBottom: 8 },
  commentAuthor: { fontSize: typography.sizes.sm, fontWeight: typography.weights.semibold, color: colors.text },
  commentBody: { fontSize: typography.sizes.base, color: colors.textSecondary, marginTop: 4 },
  commentTime: { fontSize: typography.sizes.xs, color: colors.textMuted, marginTop: 4 },
  commentInputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 8 },
  commentInput: {
    flex: 1,
    minHeight: 40,
    maxHeight: 100,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    fontSize: typography.sizes.base,
    color: colors.text,
  },
  commentSubmitBtn: { minWidth: 72 },
  eventItem: { fontSize: typography.sizes.sm, color: colors.textSecondary, marginBottom: 4 },
  voiceCard: { marginBottom: 12 },
  voiceLabel: { fontSize: typography.sizes.base, color: colors.text },
  playBtn: { marginTop: 8, paddingVertical: 8, alignItems: 'center' },
  playBtnText: { fontSize: typography.sizes.sm, color: colors.primary, fontWeight: typography.weights.medium },
  muted: { fontSize: typography.sizes.base, color: colors.textMuted },
  /* ── Visibility ── */
  visibilitySummary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  visibilitySummaryText: {
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
  },
  editVisBtn: { paddingHorizontal: 8, paddingVertical: 4 },
  visibilityEditor: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  visChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  visPickerList: {
    marginBottom: spacing.sm,
  },
  visPickerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md - 2,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm + 2,
    marginBottom: spacing.sm,
  },
  visPickerItemActive: {
    borderColor: colors.primary,
    backgroundColor: colors.surfaceSubtle,
  },
  visPickerItemText: {
    fontSize: typography.sizes.base,
    color: colors.text,
  },
  visPickerMeta: {
    fontSize: typography.sizes.xs,
    color: colors.textMuted,
    marginTop: 1,
  },
  visPickerCheck: {
    fontSize: typography.sizes.base,
    color: colors.primary,
    fontWeight: typography.weights.semibold as any,
  },
  visActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  visSaveBtn: { flex: 1 },
  visCancelBtn: { flex: 1 },
});
