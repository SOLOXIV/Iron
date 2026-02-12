import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, Keyboard, TouchableWithoutFeedback } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { MainStackParamList } from '../../navigation/types';
import { useAuth } from '../../hooks/useAuth';
import { useAcceptedConnections } from '../../hooks/useConnections';
import { sendRequestCreatedNotification, sendNewPrayerRequestToConnections } from '../../lib/notifications';
import { useCreatePrayerRequest, useMyPrayerRequestsInfinite } from '../../hooks/usePrayerRequests';
import { Button, Input, Card, StatusPill } from '../../components';
import { useToast } from '../../context/ToastContext';
import { colors, typography } from '../../theme';
import type { PrayerRequest } from '../../types/database';

type Nav = NativeStackNavigationProp<MainStackParamList, 'MainTabs'>;

const PRESETS = [
  { label: 'This week', days: 7 },
  { label: '30 days', days: 30 },
  { label: 'Ongoing', days: null },
];

interface CreateFormHeaderProps {
  forMe: boolean;
  setForMe: (v: boolean) => void;
  selectedUserId: string | null;
  setSelectedUserId: (v: string | null) => void;
  connections: { other: { id: string; first_name: string; last_name: string } }[];
  error: Record<string, string>;
  title: string;
  setTitle: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  presetIndex: number;
  setPresetIndex: (v: number) => void;
  submit: () => void;
  createPending: boolean;
}

function CreateFormHeader({
  forMe,
  setForMe,
  selectedUserId,
  setSelectedUserId,
  connections,
  error,
  title,
  setTitle,
  description,
  setDescription,
  presetIndex,
  setPresetIndex,
  submit,
  createPending,
}: CreateFormHeaderProps) {
  return (
    <View style={styles.formSection}>
      <View style={styles.toggleRow}>
        <TouchableOpacity style={[styles.toggle, forMe && styles.toggleActive]} onPress={() => setForMe(true)}>
          <Text style={[styles.toggleText, forMe && styles.toggleTextActive]}>Me</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.toggle, !forMe && styles.toggleActive]} onPress={() => setForMe(false)}>
          <Text style={[styles.toggleText, !forMe && styles.toggleTextActive]}>Someone else</Text>
        </TouchableOpacity>
      </View>

      {!forMe && (
        <View style={styles.section}>
          <Text style={styles.label}>Request is for</Text>
          <Text style={styles.hint}>Select a friend to create a prayer request for them. They will be notified.</Text>
          {connections.length === 0 ? (
            <Text style={styles.emptyConnections}>You have no connections yet. Add someone from the Community tab first.</Text>
          ) : (
            connections.map((c) => (
              <TouchableOpacity
                key={c.other.id}
                onPress={() => setSelectedUserId(c.other.id)}
                style={[styles.personOption, selectedUserId === c.other.id && styles.personOptionActive]}
              >
                <Text style={styles.personName}>{c.other.first_name} {c.other.last_name}</Text>
              </TouchableOpacity>
            ))
          )}
          {error.owner ? <Text style={styles.errorText}>{error.owner}</Text> : null}
        </View>
      )}

      <Input label="Title" value={title} onChangeText={setTitle} placeholder="Short title" error={error.title} />
      <Input label="Description (optional)" value={description} onChangeText={setDescription} placeholder="More context…" multiline />

      <Text style={styles.label}>Timeframe</Text>
      <View style={styles.presets}>
        {PRESETS.map((p, i) => (
          <TouchableOpacity key={i} onPress={() => setPresetIndex(i)} style={[styles.presetChip, presetIndex === i && styles.presetChipActive]}>
            <Text style={[styles.presetChipText, presetIndex === i && styles.presetChipTextActive]}>{p.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Button title="Create" onPress={submit} loading={createPending} style={styles.submit} />

      <View style={styles.listSectionTitleWrap}>
        <Text style={styles.listSectionTitle}>My prayer requests</Text>
      </View>
    </View>
  );
}

export function CreateScreen() {
  const navigation = useNavigation<Nav>();
  const { userId, profile } = useAuth();
  const { data: connections = [] } = useAcceptedConnections(userId);
  const { show } = useToast();
  const createRequest = useCreatePrayerRequest();
  const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading } = useMyPrayerRequestsInfinite(userId);

  const [forMe, setForMe] = useState(true);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [presetIndex, setPresetIndex] = useState(0);
  const [error, setError] = useState<Record<string, string>>({});

  const preset = PRESETS[presetIndex];
  const endDate = preset.days === null ? null : (() => {
    const d = new Date();
    d.setDate(d.getDate() + (preset.days ?? 0));
    return d.toISOString().slice(0, 10);
  })();
  const finalEndDate = endDate;

  const requests = (data?.pages ?? []).flat();

  const validate = () => {
    const err: Record<string, string> = {};
    if (!title.trim()) err.title = 'Title is required';
    if (!forMe && !selectedUserId) err.owner = 'Select a friend';
    setError(err);
    return Object.keys(err).length === 0;
  };

  const submit = async () => {
    if (!validate() || !userId) return;
    const ownerId = forMe ? userId : selectedUserId!;
    try {
      await createRequest.mutateAsync({
        owner_id: ownerId,
        created_by_id: userId,
        title: title.trim(),
        description: description.trim() || null,
        start_date: new Date().toISOString(),
        end_date: finalEndDate ? new Date(finalEndDate).toISOString() : null,
        status: 'active',
      });
      if (ownerId !== userId) {
        const creatorName = profile ? `${profile.first_name} ${profile.last_name}` : 'Someone';
        await sendRequestCreatedNotification({
          recipientUserId: ownerId,
          creatorName,
          requestTitle: title.trim(),
        });
      } else {
        await sendNewPrayerRequestToConnections({
          creatorUserId: userId,
          creatorFirstName: profile?.first_name ?? 'Someone',
        });
      }
      show('Request created', 'success');
      const person = connections.find((c) => c.other.id === ownerId)?.other;
      if (person) navigation.getParent()?.navigate('PersonPray', { person });
      else {
        setTitle('');
        setDescription('');
      }
    } catch (e: unknown) {
      const message = e && typeof e === 'object' && 'message' in e ? String((e as { message: unknown }).message) : typeof e === 'string' ? e : 'Could not create request. Try again.';
      show(message, 'error');
    }
  };

  const onEndReached = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const openRequestDetail = (requestId: string) => {
    navigation.getParent()?.navigate('PrayerRequestDetail', { requestId, ownerId: userId! });
  };

  const listHeader = (
    <CreateFormHeader
      forMe={forMe}
      setForMe={setForMe}
      selectedUserId={selectedUserId}
      setSelectedUserId={setSelectedUserId}
      connections={connections}
      error={error}
      title={title}
      setTitle={setTitle}
      description={description}
      setDescription={setDescription}
      presetIndex={presetIndex}
      setPresetIndex={setPresetIndex}
      submit={submit}
      createPending={createRequest.isPending}
    />
  );

  const renderItem = ({ item }: { item: PrayerRequest }) => (
    <TouchableOpacity onPress={() => openRequestDetail(item.id)} activeOpacity={0.8}>
      <Card style={styles.requestCard}>
        <Text style={styles.requestTitle}>{item.title}</Text>
        {item.description ? <Text style={styles.requestDesc} numberOfLines={2}>{item.description}</Text> : null}
        <View style={styles.requestMeta}>
          <StatusPill status={item.status} />
          <Text style={styles.requestTime}>{formatDate(item.created_at)}</Text>
        </View>
      </Card>
    </TouchableOpacity>
  );

  const renderFooter = () =>
    isFetchingNextPage ? <ActivityIndicator size="small" color={colors.primary} style={styles.loader} /> : null;

  const renderEmpty = () =>
    !isLoading && requests.length === 0 ? (
      <Text style={styles.emptyText}>No prayer requests yet. Create one above.</Text>
    ) : null;

  return (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
      <FlatList
        data={requests}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ListHeaderComponent={listHeader}
        ListFooterComponent={renderFooter}
        ListEmptyComponent={isLoading ? null : renderEmpty}
        onEndReached={onEndReached}
        onEndReachedThreshold={0.4}
        contentContainerStyle={styles.content}
        style={styles.container}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      />
    </TouchableWithoutFeedback>
  );
}

function formatDate(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  if (diff < 86400000) return 'Today';
  if (diff < 172800000) return 'Yesterday';
  if (diff < 604800000) return d.toLocaleDateString(undefined, { weekday: 'short' });
  return d.toLocaleDateString();
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 24, paddingBottom: 48 },
  formSection: { marginBottom: 16 },
  toggleRow: { flexDirection: 'row', marginBottom: 24 },
  toggle: { flex: 1, paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: colors.border, marginHorizontal: 4, borderRadius: 10 },
  toggleActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  toggleText: { fontSize: typography.sizes.base, color: colors.text },
  toggleTextActive: { color: colors.surface },
  section: { marginBottom: 16 },
  label: { fontSize: typography.sizes.sm, fontWeight: typography.weights.medium, color: colors.textSecondary, marginBottom: 8 },
  personOption: { padding: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 10, marginBottom: 8 },
  personOptionActive: { borderColor: colors.primary, backgroundColor: colors.surfaceSubtle },
  personName: { fontSize: typography.sizes.base, color: colors.text },
  hint: { fontSize: typography.sizes.sm, color: colors.textSecondary, marginBottom: 12 },
  emptyConnections: { fontSize: typography.sizes.sm, color: colors.textMuted, fontStyle: 'italic', marginBottom: 8 },
  errorText: { fontSize: typography.sizes.xs, color: colors.error, marginTop: 4 },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 24 },
  presetChip: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: 8, borderWidth: 1, borderColor: colors.border },
  presetChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  presetChipText: { fontSize: typography.sizes.sm, color: colors.text },
  presetChipTextActive: { color: colors.surface },
  submit: { marginTop: 8 },
  listSectionTitleWrap: { alignItems: 'center', marginTop: 24, marginBottom: 12 },
  listSectionTitle: { fontSize: typography.sizes.lg, fontWeight: typography.weights.semibold, color: colors.text },
  requestCard: { marginBottom: 12 },
  requestTitle: { fontSize: typography.sizes.base, fontWeight: typography.weights.semibold, color: colors.text },
  requestDesc: { fontSize: typography.sizes.sm, color: colors.textSecondary, marginTop: 4 },
  requestMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  requestTime: { fontSize: typography.sizes.xs, color: colors.textMuted },
  loader: { paddingVertical: 16 },
  emptyText: { fontSize: typography.sizes.sm, color: colors.textMuted, textAlign: 'center', paddingVertical: 24 },
});
