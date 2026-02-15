import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Platform, KeyboardAvoidingView } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useAuth } from '../../hooks/useAuth';
import { supabase } from '../../lib/supabase';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Input, Card } from '../../components';
import { useToast } from '../../context/ToastContext';
import { useDebounce } from '../../hooks/useDebounce';
import { colors, typography } from '../../theme';
import { getFaceIdEnabled, setFaceIdEnabled, isFaceIdSupported } from '../../lib/faceId';
import {
  getDailyReminderSettings,
  setDailyReminderOn as persistDailyReminderOn,
  setDailyReminderTime as persistDailyReminderTime,
  scheduleDailyReminder,
  cancelDailyReminder,
  applyDailyReminderSettings,
} from '../../lib/dailyReminder';
import { getProfileCache, setProfileCache } from '../../lib/profileCache';

const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,20}$/;

function formatTimeForDisplay(hhmm: string): string {
  if (!hhmm) return '9:00 AM';
  const [h, m] = hhmm.split(':').map(Number);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}:${m.toString().padStart(2, '0')} ${period}`;
}

function formatTimeForStorage(date: Date): string {
  const h = date.getHours();
  const m = date.getMinutes();
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}

export function SettingsScreen() {
  const { userId } = useAuth();
  const { show } = useToast();
  const [dailyReminderOn, setDailyReminderOn] = useState(true);
  const [dailyReminderTime, setDailyReminderTime] = useState('09:00');
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [faceIdEnabled, setFaceIdEnabledState] = useState(false);
  const [faceIdSupported, setFaceIdSupported] = useState(false);

  const queryClient = useQueryClient();
  const { data: profile, isLoading: profileLoading } = useQuery({
    queryKey: ['profile', userId],
    queryFn: async () => {
      if (!userId) return null;
      const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).single();
      if (error) throw error;
      return data;
    },
    enabled: !!userId,
  });

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<Record<string, string>>({});
  const [profileSavedAt, setProfileSavedAt] = useState<number | null>(null);
  const debouncedUsername = useDebounce(username, 400);
  const [usernameAvailable, setUsernameAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    if (!userId) return;
    getProfileCache(userId).then((cached) => {
      if (cached) {
        setFirstName(cached.first_name ?? '');
        setLastName(cached.last_name ?? '');
        setUsername(cached.username ?? '');
      }
    });
  }, [userId]);

  useEffect(() => {
    if (profile) {
      setFirstName(profile.first_name ?? '');
      setLastName(profile.last_name ?? '');
      setUsername(profile.username ?? '');
    }
  }, [profile]);

  useEffect(() => {
    if (profileSavedAt == null) return;
    const t = setTimeout(() => setProfileSavedAt(null), 3000);
    return () => clearTimeout(t);
  }, [profileSavedAt]);

  useEffect(() => {
    if (!debouncedUsername || debouncedUsername === profile?.username) {
      setUsernameAvailable(null);
      return;
    }
    if (!USERNAME_REGEX.test(debouncedUsername)) {
      setUsernameAvailable(false);
      return;
    }
    (async () => {
      const { data } = await supabase.from('profiles').select('id').eq('username', debouncedUsername.toLowerCase()).maybeSingle();
      setUsernameAvailable(!data);
    })();
  }, [debouncedUsername, profile?.username]);

  const saveProfile = async () => {
    if (!userId) return;
    const err: Record<string, string> = {};
    if (!firstName.trim()) err.firstName = 'First name is required';
    if (!lastName.trim()) err.lastName = 'Last name is required';
    if (!username.trim()) err.username = 'Username is required';
    else if (!USERNAME_REGEX.test(username)) err.username = '3–20 characters, letters, numbers, underscore only';
    else if (usernameAvailable === false) err.username = 'Username is taken';
    setProfileError(err);
    if (Object.keys(err).length > 0) return;
    const normalizedUsername = username.trim().toLowerCase();
    if (normalizedUsername !== (profile?.username ?? '')) {
      const { data: existing } = await supabase.from('profiles').select('id').eq('username', normalizedUsername).neq('id', userId).maybeSingle();
      if (existing) {
        setProfileError({ ...err, username: 'Username is already taken. Please choose another.' });
        return;
      }
    }
    setProfileSaving(true);
    setProfileError({});
    try {
      const { error } = await supabase.from('profiles').update({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        username: normalizedUsername,
      }).eq('id', userId);
      if (error) throw error;
      await setProfileCache(userId, {
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        username: normalizedUsername,
      });
      queryClient.invalidateQueries({ queryKey: ['profile', userId] });
      setProfileSavedAt(Date.now());
      show('Profile saved', 'success');
    } catch (e: any) {
      show(e?.message ?? 'Could not update profile', 'error');
    } finally {
      setProfileSaving(false);
    }
  };

  useEffect(() => {
    getFaceIdEnabled().then(setFaceIdEnabledState);
    isFaceIdSupported().then(setFaceIdSupported);
  }, []);

  useEffect(() => {
    getDailyReminderSettings().then(({ on: onVal, time: timeVal }) => {
      setDailyReminderOn(onVal);
      setDailyReminderTime(timeVal);
    });
    applyDailyReminderSettings();
  }, []);

  const handleFaceIdToggle = async (value: boolean) => {
    if (!faceIdSupported && value) {
      show('Face ID is not available on this device', 'error');
      return;
    }
    await setFaceIdEnabled(value);
    setFaceIdEnabledState(value);
    show(value ? 'Face ID enabled' : 'Face ID disabled', 'success');
  };

  const onTimeChange = async (_: any, date?: Date) => {
    setShowTimePicker(Platform.OS === 'ios');
    if (date) {
      const time = formatTimeForStorage(date);
      setDailyReminderTime(time);
      await persistDailyReminderTime(time);
      if (dailyReminderOn) await scheduleDailyReminder(time);
    }
  };

  const reminderDate = (() => {
    const [h, m] = dailyReminderTime.split(':').map(Number);
    const d = new Date();
    d.setHours(h, m, 0, 0);
    return d;
  })();

  const [signingOut, setSigningOut] = useState(false);
  const signOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await Promise.race([
        supabase.auth.signOut({ scope: 'local' }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 5000)),
      ]);
      show('Signed out', 'success');
    } catch {
      show('Could not sign out. Try again or restart the app.', 'error');
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Card style={styles.section}>
          <Text style={styles.sectionTitle}>Profile</Text>
          {profileLoading ? (
            <Text style={styles.muted}>Loading…</Text>
          ) : (
            <>
              <Input label="First name" value={firstName} onChangeText={setFirstName} placeholder="First name" error={profileError.firstName} />
              <Input label="Last name" value={lastName} onChangeText={setLastName} placeholder="Last name" error={profileError.lastName} />
              <Input
                label="Username"
                value={username}
                onChangeText={(t) => { setUsername(t); setUsernameAvailable(null); }}
                placeholder="username"
                autoCapitalize="none"
                autoCorrect={false}
                error={profileError.username}
              />
              {username.length >= 3 && username !== profile?.username && usernameAvailable !== null && (
                <Text style={[styles.hint, usernameAvailable ? styles.hintOk : styles.hintError]}>
                  {usernameAvailable ? 'Username available' : 'Username taken'}
                </Text>
              )}
              <View style={styles.saveProfileRow}>
                <Button title="Save profile" onPress={saveProfile} loading={profileSaving} style={styles.saveProfileBtn} />
                {profileSavedAt != null && (
                  <Text style={styles.savedConfirmation}>Saved</Text>
                )}
              </View>
            </>
          )}
        </Card>

      {faceIdSupported && (
        <Card style={styles.section}>
          <Text style={styles.sectionTitle}>Security</Text>
          <TouchableOpacity style={styles.row} onPress={() => handleFaceIdToggle(!faceIdEnabled)}>
            <Text style={styles.rowLabel}>Use Face ID to unlock</Text>
            <View style={[styles.toggleBox, faceIdEnabled && styles.toggleBoxOn]}>
              <View style={[styles.toggleKnob, faceIdEnabled && styles.toggleKnobOn]} />
            </View>
          </TouchableOpacity>
        </Card>
      )}

      <Card style={styles.section}>
        <Text style={styles.sectionTitle}>Notifications</Text>
        <TouchableOpacity
          style={styles.row}
          onPress={async () => {
            const next = !dailyReminderOn;
            setDailyReminderOn(next);
            await persistDailyReminderOn(next);
            if (next) await scheduleDailyReminder(dailyReminderTime);
            else await cancelDailyReminder();
          }}
        >
          <Text style={styles.rowLabel}>Daily reminder</Text>
          <View style={[styles.toggleBox, dailyReminderOn && styles.toggleBoxOn]}>
            <View style={[styles.toggleKnob, dailyReminderOn && styles.toggleKnobOn]} />
          </View>
        </TouchableOpacity>
        {dailyReminderOn && (
          <>
            <TouchableOpacity style={styles.timeRow} onPress={() => setShowTimePicker(true)}>
              <Text style={styles.rowLabel}>Reminder time</Text>
              <Text style={styles.timeValue}>{formatTimeForDisplay(dailyReminderTime)}</Text>
            </TouchableOpacity>
            {showTimePicker && (
              <DateTimePicker
                value={reminderDate}
                mode="time"
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                onChange={onTimeChange}
                onTouchCancel={() => setShowTimePicker(false)}
              />
            )}
            {Platform.OS === 'ios' && showTimePicker && (
              <TouchableOpacity onPress={() => setShowTimePicker(false)} style={styles.doneTime}>
                <Text style={styles.doneTimeText}>Done</Text>
              </TouchableOpacity>
            )}
          </>
        )}
        <Text style={styles.hint}>You'll see "X people are counting on your prayers today" at this time.</Text>
      </Card>

      <Card style={styles.section}>
        <Text style={styles.sectionTitle}>Support</Text>
        <TouchableOpacity style={styles.row} onPress={() => show('Donations coming soon.', 'info')}>
          <Text style={styles.rowLabel}>Support this app</Text>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>
      </Card>

      <Button title="Sign out" variant="secondary" onPress={signOut} loading={signingOut} style={styles.signOut} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 24 },
  section: { marginBottom: 24 },
  sectionTitle: { fontSize: typography.sizes.lg, fontWeight: typography.weights.semibold, color: colors.text, marginBottom: 16 },
  saveProfileRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  saveProfileBtn: { flex: 1 },
  savedConfirmation: { fontSize: typography.sizes.base, fontWeight: typography.weights.semibold, color: colors.success },
  hintOk: { color: colors.success },
  hintError: { color: colors.error },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12 },
  timeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, paddingRight: 8 },
  rowLabel: { fontSize: typography.sizes.base, color: colors.text },
  timeValue: { fontSize: typography.sizes.base, color: colors.primary },
  chevron: { fontSize: 20, color: colors.textMuted },
  toggleBox: { width: 48, height: 28, borderRadius: 14, backgroundColor: colors.border, justifyContent: 'center', paddingHorizontal: 2 },
  toggleBoxOn: { backgroundColor: colors.primary },
  toggleKnob: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.surface },
  toggleKnobOn: { alignSelf: 'flex-end' },
  hint: { fontSize: typography.sizes.xs, color: colors.textMuted, marginTop: 8 },
  signOut: { marginTop: 16 },
  muted: { fontSize: typography.sizes.sm, color: colors.textMuted },
  doneTime: { marginTop: 8, alignItems: 'flex-end' },
  doneTimeText: { fontSize: typography.sizes.base, color: colors.primary, fontWeight: typography.weights.semibold },
});
