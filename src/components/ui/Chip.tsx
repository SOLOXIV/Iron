import React from 'react';
import { Text, StyleSheet } from 'react-native';
import { PressableScale } from './PressableScale';
import { colors, typography, radii, spacing } from '../../theme';

interface ChipProps {
  label: string;
  active?: boolean;
  onPress?: () => void;
}

export function Chip({ label, active = false, onPress }: ChipProps) {
  return (
    <PressableScale onPress={onPress} activeScale={0.95}>
      <React.Fragment>
        <Text
          style={[
            styles.chip,
            active && styles.chipActive,
          ]}
        >
          {label}
        </Text>
      </React.Fragment>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    fontSize: typography.sizes.sm,
    fontWeight: typography.weights.medium,
    color: colors.text,
    backgroundColor: 'transparent',
    overflow: 'hidden',
    textAlign: 'center',
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
    color: '#FFFFFF',
  },
});
