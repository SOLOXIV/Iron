import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { colors, typography } from '../theme';

const APP_ICON = require('../../Iron_Icon.png');

interface BrandHeaderProps {
  title: string;
  /** Optional: default is large (for main page headers) */
  size?: 'large' | 'medium';
}

export function BrandHeader({ title, size = 'large' }: BrandHeaderProps) {
  const isLarge = size === 'large';
  return (
    <View style={styles.row}>
      <Image
        source={APP_ICON}
        style={isLarge ? styles.iconLarge : styles.iconMedium}
        resizeMode="contain"
        accessibilityLabel="Iron app icon"
      />
      <Text style={isLarge ? styles.titleLarge : styles.titleMedium}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconLarge: {
    width: 36,
    height: 36,
  },
  iconMedium: {
    width: 28,
    height: 28,
  },
  titleLarge: {
    fontSize: 28,
    fontWeight: typography.weights.bold,
    color: colors.text,
  },
  titleMedium: {
    fontSize: typography.sizes.xxl,
    fontWeight: typography.weights.bold,
    color: colors.text,
  },
});
