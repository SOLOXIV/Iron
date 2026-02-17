import React from 'react';
import { View, StyleSheet } from 'react-native';
import { colors, radii, spacing, shadows } from '../../theme';

/**
 * A blank "shell" card that matches the PrayerCard dimensions
 * but renders no text. Used as peek/back cards in the stack
 * to prevent ghost-text bleed-through.
 */
export function PrayerCardShell() {
  return (
    <View style={styles.card}>
      <View style={styles.placeholderWide} />
      <View style={styles.placeholderMedium} />
      <View style={styles.placeholderShort} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: 'rgba(245, 245, 244, 0.97)',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    minHeight: 280,
    padding: spacing.lg,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    ...shadows.sm,
  },
  placeholderWide: {
    width: '60%',
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.surfaceSubtle,
    marginBottom: spacing.sm + 4,
  },
  placeholderMedium: {
    width: '40%',
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.surfaceSubtle,
    marginBottom: spacing.sm,
  },
  placeholderShort: {
    width: '30%',
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.surfaceSubtle,
  },
});
