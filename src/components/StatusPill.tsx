import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, typography } from '../theme';
import type { PrayerRequestStatus } from '../types/database';

const statusConfig: Record<PrayerRequestStatus, { label: string; bg: string; text: string }> = {
  active: { label: 'Active', bg: colors.pillActive, text: colors.text },
  answered: { label: 'Answered', bg: colors.pillAnswered, text: colors.success },
  still_waiting: { label: 'Still Waiting', bg: colors.pillStillWaiting, text: colors.warning },
  changed: { label: 'Changed', bg: colors.pillChanged, text: colors.textSecondary },
};

interface StatusPillProps {
  status: PrayerRequestStatus;
}

export function StatusPill({ status }: StatusPillProps) {
  const config = statusConfig[status];
  return (
    <View style={[styles.pill, { backgroundColor: config.bg }]}>
      <Text style={[styles.text, { color: config.text }]}>{config.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: typography.sizes.xs,
    fontWeight: typography.weights.medium,
  },
});
