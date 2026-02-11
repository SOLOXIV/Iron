import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Platform } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useAuth } from '../../hooks/useAuth';
import { supabase } from '../../lib/supabase';
import { useQuery } from '@tanstack/react-query';
import { Button, Input, Card } from '../../components';
import { useToast } from '../../context/ToastContext';
import { colors, typography } from '../../theme';
import { getFaceIdEnabled, setFaceIdEnabled, isFaceIdSupported } from '../../lib/faceId';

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

  useEffect(() => {
    getFaceIdEnabled().then(setFaceIdEnabledState);
    isFaceIdSupported().then(setFaceIdSupported);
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

  const onTimeChange = (_: any, date?: Date) => {
    setShowTimePicker(Platform.OS === 'ios');
    if (date) setDailyReminderTime(formatTimeForStorage(date));
  };

  const reminderDate = (() => {
    const [h, m] = dailyReminderTime.split(':').map(Number);
    const d = new Date();
    d.setHours(h, m, 0, 0);
    return d;
  })();

  const signOut = async () => {
    await supabase.auth.signOut();
    show('Signed out', 'success');
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Card style={styles.section}>
        <Text style={styles.sectionTitle}>Profile</Text>
        {profileLoading ? (
          <Text style={styles.muted}>Loading…</Text>
        ) : (
          <>
            <Input label="First name" value={profile?.first_name ?? ''} editable={false} />
            <Input label="Last name" value={profile?.last_name ?? ''} editable={false} />
            <Input label="Username" value={profile?.username ?? ''} editable={false} />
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
        <TouchableOpacity style={styles.row} onPress={() => setDailyReminderOn(!dailyReminderOn)}>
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

      <Button title="Sign out" variant="secondary" onPress={signOut} style={styles.signOut} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 24 },
  section: { marginBottom: 24 },
  sectionTitle: { fontSize: typography.sizes.lg, fontWeight: typography.weights.semibold, color: colors.text, marginBottom: 16 },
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
