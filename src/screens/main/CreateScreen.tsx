import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, Keyboard, TouchableWithoutFeedback, TextInput } from 'react-native';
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

type ConnectionOther = { id: string; first_name: string; last_name: string };

interface CreateFormHeaderProps {
  forMe: boolean;
  setForMe: (v: boolean) => void;
  onSelectSomeoneElse: () => void;
  selectedUserId: string | null;
  setSelectedUserId: (v: string | null) => void;
  selectedPerson: ConnectionOther | null;
  personSearchQuery: string;
  setPersonSearchQuery: (v: string) => void;
  personInputFocused: boolean;
  setPersonInputFocused: (v: boolean) => void;
  visibilityAll: boolean;
  setVisibilityAll: (v: boolean) => void;
  onSelectAllFriends: () => void;
  visibleToUserIds: string[];
  toggleVisibleTo: (userId: string) => void;
  connections: { other: ConnectionOther }[];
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
  onSelectSomeoneElse,
  selectedUserId,
  setSelectedUserId,
  selectedPerson,
  personSearchQuery,
  setPersonSearchQuery,
  personInputFocused,
  setPersonInputFocused,
  visibilityAll,
  setVisibilityAll,
  onSelectAllFriends,
  visibleToUserIds,
  toggleVisibleTo,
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
  const query = personSearchQuery.trim().toLowerCase();
  const matches = useMemo(() => {
    if (!query) return [];
    return connections
      .filter((c) => `${c.other.first_name} ${c.other.last_name}`.toLowerCase().includes(query))
      .slice(0, 8);
  }, [connections, query]);

  const showDropdown = !forMe && personInputFocused && query.length >= 1;
  const displayValue = selectedPerson ? `${selectedPerson.first_name} ${selectedPerson.last_name}` : personSearchQuery;

  const handleSelect = (person: ConnectionOther) => {
    setSelectedUserId(person.id);
    setPersonSearchQuery('');
    setPersonInputFocused(false);
    Keyboard.dismiss();
  };

  const handleFocus = () => {
    setPersonInputFocused(true);
    if (selectedUserId) {
      setSelectedUserId(null);
    }
  };

  return (
    <View style={styles.formSection}>
      <View style={styles.toggleRow}>
        <TouchableOpacity style={[styles.toggle, forMe && styles.toggleActive]} onPress={() => setForMe(true)}>
          <Text style={[styles.toggleText, forMe && styles.toggleTextActive]}>Me</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.toggle, !forMe && styles.toggleActive]} onPress={onSelectSomeoneElse}>
          <Text style={[styles.toggleText, !forMe && styles.toggleTextActive]}>Someone else</Text>
        </TouchableOpacity>
      </View>

      {!forMe && (
        <View style={styles.section}>
          <Text style={styles.label}>Request is for</Text>
          <Text style={styles.hint}>Type a friend's name to find them.</Text>
          {connections.length === 0 ? (
            <Text style={styles.emptyConnections}>You have no connections yet. Add someone from the Community tab first.</Text>
          ) : (
            <View style={styles.personPickerWrap}>
              <TextInput
                style={[styles.personInput, error.owner && styles.personInputError]}
                placeholder="Type name (e.g. John Smith)"
                placeholderTextColor={colors.textMuted}
                value={displayValue}
                onChangeText={(t) => {
                  setPersonSearchQuery(t);
                  if (selectedUserId) setSelectedUserId(null);
                }}
                onFocus={handleFocus}
                onBlur={() => setTimeout(() => setPersonInputFocused(false), 200)}
                editable={true}
                autoCapitalize="words"
                autoCorrect={false}
              />
              {showDropdown && (
                <View style={styles.dropdown}>
                  {matches.length === 0 ? (
                    <Text style={styles.dropdownEmpty}>No matches</Text>
                  ) : (
                    matches.map((c) => (
                      <TouchableOpacity
                        key={c.other.id}
                        style={styles.dropdownItem}
                        onPress={() => handleSelect(c.other)}
                      >
                        <Text style={styles.dropdownItemText}>{c.other.first_name} {c.other.last_name}</Text>
                      </TouchableOpacity>
                    ))
                  )}
                </View>
              )}
              {selectedPerson && (
                <TouchableOpacity
                  style={styles.clearSelection}
                  onPress={() => {
                    setSelectedUserId(null);
                    setPersonSearchQuery('');
                  }}
                >
                  <Text style={styles.clearSelectionText}>Clear selection</Text>
                </TouchableOpacity>
              )}
            </View>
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

      <Text style={styles.label}>Visible to</Text>
      {forMe ? (
        <>
          <View style={styles.visibilityRow}>
            <TouchableOpacity
              style={[styles.visibilityChip, visibilityAll && styles.visibilityChipActive]}
              onPress={onSelectAllFriends}
            >
              <Text style={[styles.visibilityChipText, visibilityAll && styles.visibilityChipTextActive]}>All friends</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.visibilityChip, !visibilityAll && styles.visibilityChipActive]}
              onPress={() => setVisibilityAll(false)}
            >
              <Text style={[styles.visibilityChipText, !visibilityAll && styles.visibilityChipTextActive]}>Select people</Text>
            </TouchableOpacity>
          </View>
          {!visibilityAll && connections.length > 0 && (
        <View style={styles.visibleToSection}>
          <Text style={styles.hint}>Select who can see this request and receive a notification:</Text>
          {connections.map((c) => {
            const isSelected = visibleToUserIds.includes(c.other.id);
            return (
              <TouchableOpacity
                key={c.other.id}
                style={[styles.visibleToItem, isSelected && styles.visibleToItemActive]}
                onPress={() => toggleVisibleTo(c.other.id)}
              >
                <Text style={styles.visibleToItemText}>{c.other.first_name} {c.other.last_name}</Text>
                <Text style={styles.visibleToItemCheck}>{isSelected ? '✓' : ''}</Text>
              </TouchableOpacity>
            );
          })}
          {error.visibleTo ? <Text style={styles.errorText}>{error.visibleTo}</Text> : null}
        </View>
          )}
        </>
      ) : (
        <Text style={styles.hint}>
          Only you and {selectedPerson ? `${selectedPerson.first_name} ${selectedPerson.last_name}` : 'this person'} will see this request.
        </Text>
      )}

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
  const [personSearchQuery, setPersonSearchQuery] = useState('');
  const [personInputFocused, setPersonInputFocused] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [presetIndex, setPresetIndex] = useState(0);
  const [visibilityAll, setVisibilityAll] = useState(true);
  const [visibleToUserIds, setVisibleToUserIds] = useState<string[]>([]);
  const [error, setError] = useState<Record<string, string>>({});

  const toggleVisibleTo = useCallback((userId: string) => {
    setVisibleToUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  }, []);

  const selectedPerson = selectedUserId
    ? connections.find((c) => c.other.id === selectedUserId)?.other ?? null
    : null;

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
    if (forMe && !visibilityAll && visibleToUserIds.length === 0) err.visibleTo = 'Select at least one person';
    setError(err);
    return Object.keys(err).length === 0;
  };

  const submit = async () => {
    if (!validate() || !userId) return;
    const ownerId = forMe ? userId : selectedUserId!;
    try {
      const visibility_type = forMe ? (visibilityAll ? 'all' : 'selected') : 'selected';
      const visible_to_user_ids = forMe
        ? (visibilityAll ? undefined : visibleToUserIds)
        : [userId!, ownerId];

      await createRequest.mutateAsync({
        owner_id: ownerId,
        created_by_id: userId,
        title: title.trim(),
        description: description.trim() || null,
        start_date: new Date().toISOString(),
        end_date: finalEndDate ? new Date(finalEndDate).toISOString() : null,
        status: 'active',
        visibility_type,
        visible_to_user_ids,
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
          recipientUserIds: visible_to_user_ids,
        });
      }
      show('Request created', 'success');
      // Clear all form fields so they're reset when user returns to Create
      setTitle('');
      setDescription('');
      setSelectedUserId(null);
      setPersonSearchQuery('');
      setVisibilityAll(true);
      setVisibleToUserIds([]);
      setPresetIndex(0);
      setError({});
      const person = connections.find((c) => c.other.id === ownerId)?.other;
      if (person) navigation.getParent()?.navigate('PersonPray', { person });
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
      onSelectSomeoneElse={() => { setForMe(false); setVisibilityAll(true); setVisibleToUserIds([]); }}
      selectedUserId={selectedUserId}
      setSelectedUserId={setSelectedUserId}
      selectedPerson={selectedPerson}
      personSearchQuery={personSearchQuery}
      setPersonSearchQuery={setPersonSearchQuery}
      personInputFocused={personInputFocused}
      setPersonInputFocused={setPersonInputFocused}
      visibilityAll={visibilityAll}
      setVisibilityAll={setVisibilityAll}
      onSelectAllFriends={() => { setVisibilityAll(true); setVisibleToUserIds([]); }}
      visibleToUserIds={visibleToUserIds}
      toggleVisibleTo={toggleVisibleTo}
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
  personPickerWrap: { position: 'relative', zIndex: 10 },
  personInput: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: typography.sizes.base,
    color: colors.text,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
  },
  personInputError: { borderColor: colors.error },
  dropdown: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    marginTop: 4,
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    maxHeight: 220,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  dropdownItem: { paddingVertical: 12, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: colors.border },
  dropdownItemText: { fontSize: typography.sizes.base, color: colors.text },
  dropdownEmpty: { paddingVertical: 12, paddingHorizontal: 14, fontSize: typography.sizes.sm, color: colors.textMuted },
  clearSelection: { marginTop: 8, alignSelf: 'flex-start' },
  clearSelectionText: { fontSize: typography.sizes.sm, color: colors.primary },
  hint: { fontSize: typography.sizes.sm, color: colors.textSecondary, marginBottom: 12 },
  emptyConnections: { fontSize: typography.sizes.sm, color: colors.textMuted, fontStyle: 'italic', marginBottom: 8 },
  errorText: { fontSize: typography.sizes.xs, color: colors.error, marginTop: 4 },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 24 },
  presetChip: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: 8, borderWidth: 1, borderColor: colors.border },
  presetChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  presetChipText: { fontSize: typography.sizes.sm, color: colors.text },
  presetChipTextActive: { color: colors.surface },
  visibilityRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  visibilityChip: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: 8, borderWidth: 1, borderColor: colors.border },
  visibilityChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  visibilityChipText: { fontSize: typography.sizes.sm, color: colors.text },
  visibilityChipTextActive: { color: colors.surface },
  visibleToSection: { marginBottom: 16 },
  visibleToItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    marginBottom: 8,
  },
  visibleToItemActive: { borderColor: colors.primary, backgroundColor: colors.surfaceSubtle },
  visibleToItemText: { fontSize: typography.sizes.base, color: colors.text },
  visibleToItemCheck: { fontSize: typography.sizes.base, color: colors.primary, fontWeight: typography.weights.semibold },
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
