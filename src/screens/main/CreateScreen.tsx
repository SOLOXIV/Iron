import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, Keyboard, TouchableWithoutFeedback, TextInput } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { MainStackParamList } from '../../navigation/types';
import { useAuth } from '../../hooks/useAuth';
import { useAcceptedConnections } from '../../hooks/useConnections';
import { useMyFlocks } from '../../hooks/useFlocks';
import { sendRequestCreatedNotification, sendNewPrayerRequestToConnections } from '../../lib/notifications';
import { useCreatePrayerRequest, useMyPrayerRequestsInfinite } from '../../hooks/usePrayerRequests';
import { Button, Input, Card, StatusPill, SegmentedControl, Chip, AnimatedListItem, PressableScale } from '../../components';
import { useToast } from '../../context/ToastContext';
import { colors, typography, spacing, radii, shadows } from '../../theme';
import type { PrayerRequest, FlockWithMeta } from '../../types/database';

type Nav = NativeStackNavigationProp<MainStackParamList, 'MainTabs'>;

const PRESETS = [
  { label: 'This week', days: 7 },
  { label: '30 days', days: 30 },
  { label: 'Ongoing', days: null },
];

type ConnectionOther = { id: string; first_name: string; last_name: string };

type VisibilityMode = 'all' | 'selected' | 'flock';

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
  visibilityMode: VisibilityMode;
  setVisibilityMode: (v: VisibilityMode) => void;
  visibleToUserIds: string[];
  toggleVisibleTo: (userId: string) => void;
  visibleToFlockIds: string[];
  toggleFlockVisibility: (flockId: string) => void;
  activeFlocks: FlockWithMeta[];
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
  visibilityMode,
  setVisibilityMode,
  visibleToUserIds,
  toggleVisibleTo,
  visibleToFlockIds,
  toggleFlockVisibility,
  activeFlocks,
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

  const segmentIndex = forMe ? 0 : 1;
  const handleSegmentChange = (index: number) => {
    if (index === 0) {
      setForMe(true);
    } else {
      onSelectSomeoneElse();
    }
  };

  return (
    <View style={styles.formSection}>
      <SegmentedControl
        options={['Me', 'Someone else']}
        selectedIndex={segmentIndex}
        onChange={handleSegmentChange}
      />

      <View style={styles.formBody}>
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
        <View style={styles.chipRow}>
          {PRESETS.map((p, i) => (
            <Chip key={i} label={p.label} active={presetIndex === i} onPress={() => setPresetIndex(i)} />
          ))}
        </View>

        <Text style={styles.label}>Visible to</Text>
        {forMe ? (
          <>
            <View style={styles.chipRow}>
              <Chip label="All friends" active={visibilityMode === 'all'} onPress={() => setVisibilityMode('all')} />
              <Chip label="Select people" active={visibilityMode === 'selected'} onPress={() => setVisibilityMode('selected')} />
              {activeFlocks.length > 0 && (
                <Chip label="Specific flocks" active={visibilityMode === 'flock'} onPress={() => setVisibilityMode('flock')} />
              )}
            </View>

            {visibilityMode === 'all' && (
              <Text style={styles.hint}>Visible to all your connections and flock members.</Text>
            )}

            {visibilityMode === 'selected' && connections.length > 0 && (
              <View style={styles.visibleToSection}>
                <Text style={styles.hint}>Select who can see this request and receive a notification:</Text>
                {connections.map((c) => {
                  const isSelected = visibleToUserIds.includes(c.other.id);
                  return (
                    <PressableScale
                      key={c.other.id}
                      onPress={() => toggleVisibleTo(c.other.id)}
                      activeScale={0.98}
                    >
                      <View style={[styles.visibleToItem, isSelected && styles.visibleToItemActive]}>
                        <Text style={styles.visibleToItemText}>{c.other.first_name} {c.other.last_name}</Text>
                        <Text style={styles.visibleToItemCheck}>{isSelected ? '✓' : ''}</Text>
                      </View>
                    </PressableScale>
                  );
                })}
                {error.visibleTo ? <Text style={styles.errorText}>{error.visibleTo}</Text> : null}
              </View>
            )}

            {visibilityMode === 'flock' && (
              <View style={styles.visibleToSection}>
                <Text style={styles.hint}>
                  Select which flocks can see this request. Connections who are also flock members will see it on their connections feed too.
                </Text>
                {activeFlocks.map((f) => {
                  const isSelected = visibleToFlockIds.includes(f.id);
                  return (
                    <PressableScale
                      key={f.id}
                      onPress={() => toggleFlockVisibility(f.id)}
                      activeScale={0.98}
                    >
                      <View style={[styles.visibleToItem, isSelected && styles.visibleToItemActive]}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.visibleToItemText}>{f.name}</Text>
                          <Text style={styles.visibleToFlockMeta}>
                            {f.member_count} member{f.member_count !== 1 ? 's' : ''}
                          </Text>
                        </View>
                        <Text style={styles.visibleToItemCheck}>{isSelected ? '✓' : ''}</Text>
                      </View>
                    </PressableScale>
                  );
                })}
                {error.visibleToFlocks ? <Text style={styles.errorText}>{error.visibleToFlocks}</Text> : null}
              </View>
            )}
          </>
        ) : (
          <Text style={styles.hint}>
            Only you and {selectedPerson ? `${selectedPerson.first_name} ${selectedPerson.last_name}` : 'this person'} will see this request.
          </Text>
        )}

        <Button title="Create" onPress={submit} loading={createPending} style={styles.submit} />
      </View>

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
  const { data: myFlocks = [] } = useMyFlocks(userId);
  const activeFlocks = useMemo(() => myFlocks.filter((f) => f.my_status === 'active'), [myFlocks]);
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
  const [visibilityMode, setVisibilityMode] = useState<VisibilityMode>('all');
  const [visibleToUserIds, setVisibleToUserIds] = useState<string[]>([]);
  const [visibleToFlockIds, setVisibleToFlockIds] = useState<string[]>([]);
  const [error, setError] = useState<Record<string, string>>({});

  const toggleVisibleTo = useCallback((userId: string) => {
    setVisibleToUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  }, []);

  const toggleFlockVisibility = useCallback((flockId: string) => {
    setVisibleToFlockIds((prev) =>
      prev.includes(flockId) ? prev.filter((id) => id !== flockId) : [...prev, flockId]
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
    if (forMe && visibilityMode === 'selected' && visibleToUserIds.length === 0) err.visibleTo = 'Select at least one person';
    if (forMe && visibilityMode === 'flock' && visibleToFlockIds.length === 0) err.visibleToFlocks = 'Select at least one flock';
    setError(err);
    return Object.keys(err).length === 0;
  };

  const submit = async () => {
    if (!validate() || !userId) return;
    const ownerId = forMe ? userId : selectedUserId!;
    try {
      const visibility_type = forMe ? visibilityMode : 'selected';
      const visible_to_user_ids = forMe
        ? (visibilityMode === 'selected' ? visibleToUserIds : undefined)
        : [userId!, ownerId];
      const visible_to_flock_ids = forMe && visibilityMode === 'flock' ? visibleToFlockIds : undefined;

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
        visible_to_flock_ids,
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
      setTitle('');
      setDescription('');
      setSelectedUserId(null);
      setPersonSearchQuery('');
      setVisibilityMode('all');
      setVisibleToUserIds([]);
      setVisibleToFlockIds([]);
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
      onSelectSomeoneElse={() => { setForMe(false); setVisibilityMode('all'); setVisibleToUserIds([]); setVisibleToFlockIds([]); }}
      selectedUserId={selectedUserId}
      setSelectedUserId={setSelectedUserId}
      selectedPerson={selectedPerson}
      personSearchQuery={personSearchQuery}
      setPersonSearchQuery={setPersonSearchQuery}
      personInputFocused={personInputFocused}
      setPersonInputFocused={setPersonInputFocused}
      visibilityMode={visibilityMode}
      setVisibilityMode={setVisibilityMode}
      visibleToUserIds={visibleToUserIds}
      toggleVisibleTo={toggleVisibleTo}
      visibleToFlockIds={visibleToFlockIds}
      toggleFlockVisibility={toggleFlockVisibility}
      activeFlocks={activeFlocks}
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

  const renderItem = ({ item, index }: { item: PrayerRequest; index: number }) => (
    <AnimatedListItem index={index}>
      <PressableScale onPress={() => openRequestDetail(item.id)}>
        <Card style={styles.requestCard}>
          <Text style={styles.requestTitle}>{item.title}</Text>
          {item.description ? <Text style={styles.requestDesc} numberOfLines={2}>{item.description}</Text> : null}
          <View style={styles.requestMeta}>
            <StatusPill status={item.status} />
            <Text style={styles.requestTime}>{formatDate(item.created_at)}</Text>
          </View>
        </Card>
      </PressableScale>
    </AnimatedListItem>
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
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  formSection: { marginBottom: spacing.md },
  formBody: { marginTop: spacing.lg },
  section: { marginBottom: spacing.md },
  label: {
    fontSize: typography.sizes.sm,
    fontWeight: typography.weights.semibold,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  personPickerWrap: { position: 'relative', zIndex: 10 },
  personInput: {
    paddingHorizontal: spacing.md - 2,
    paddingVertical: spacing.sm + 4,
    fontSize: typography.sizes.base,
    color: colors.text,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm + 2,
  },
  personInputError: { borderColor: colors.error },
  dropdown: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    marginTop: spacing.xs,
    backgroundColor: '#FFFFFF',
    borderRadius: radii.sm + 2,
    borderWidth: 1,
    borderColor: colors.border,
    maxHeight: 220,
    ...shadows.md,
  },
  dropdownItem: {
    paddingVertical: spacing.sm + 4,
    paddingHorizontal: spacing.md - 2,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  dropdownItemText: { fontSize: typography.sizes.base, color: colors.text },
  dropdownEmpty: {
    paddingVertical: spacing.sm + 4,
    paddingHorizontal: spacing.md - 2,
    fontSize: typography.sizes.sm,
    color: colors.textMuted,
  },
  clearSelection: { marginTop: spacing.sm, alignSelf: 'flex-start' },
  clearSelectionText: { fontSize: typography.sizes.sm, color: colors.primary, fontWeight: typography.weights.medium },
  hint: { fontSize: typography.sizes.sm, color: colors.textSecondary, marginBottom: spacing.sm + 4 },
  emptyConnections: { fontSize: typography.sizes.sm, color: colors.textMuted, fontStyle: 'italic', marginBottom: spacing.sm },
  errorText: { fontSize: typography.sizes.xs, color: colors.error, marginTop: spacing.xs },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.lg },
  visibleToSection: { marginBottom: spacing.md },
  visibleToItem: {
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
  visibleToItemActive: { borderColor: colors.primary, backgroundColor: colors.surfaceSubtle },
  visibleToItemText: { fontSize: typography.sizes.base, color: colors.text },
  visibleToItemCheck: { fontSize: typography.sizes.base, color: colors.primary, fontWeight: typography.weights.semibold },
  visibleToFlockMeta: { fontSize: typography.sizes.xs, color: colors.textMuted, marginTop: 1 },
  submit: { marginTop: spacing.sm, minHeight: 56 },
  listSectionTitleWrap: { alignItems: 'center', marginTop: spacing.lg, marginBottom: spacing.sm + 4 },
  listSectionTitle: { fontSize: typography.sizes.lg, fontWeight: typography.weights.bold, color: colors.text, letterSpacing: -0.2 },
  requestCard: { marginBottom: spacing.sm + 4 },
  requestTitle: { fontSize: typography.sizes.base, fontWeight: typography.weights.semibold, color: colors.text },
  requestDesc: { fontSize: typography.sizes.sm, color: colors.textSecondary, marginTop: spacing.xs },
  requestMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.sm },
  requestTime: { fontSize: typography.sizes.xs, color: colors.textMuted },
  loader: { paddingVertical: spacing.md },
  emptyText: { fontSize: typography.sizes.sm, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing.lg },
});
