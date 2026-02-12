import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { colors, typography } from '../theme';

const APP_ICON = require('../../Iron_Icon.png');

const ICON_SIZES = { banner: 28, medium: 28, large: 36 } as const;

interface BrandHeaderProps {
  title: string;
  /** banner = nav header bar, medium/large = in content */
  size?: 'banner' | 'medium' | 'large';
}

export function BrandHeader({ title, size = 'large' }: BrandHeaderProps) {
  const iconSize = ICON_SIZES[size === 'banner' ? 'banner' : size];
  const titleStyle =
    size === 'banner' ? styles.titleBanner :
    size === 'medium' ? styles.titleMedium :
    styles.titleLarge;
  return (
    <View style={styles.row}>
      <View style={[styles.iconWrap, { width: iconSize, height: iconSize, borderRadius: iconSize / 2 }]}>
        <Image
          source={APP_ICON}
          style={{ width: iconSize, height: iconSize }}
          resizeMode="cover"
          accessibilityLabel="Iron app icon"
        />
      </View>
      <Text style={titleStyle}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconWrap: {
    overflow: 'hidden',
  },
  titleBanner: {
    fontSize: typography.sizes.lg,
    fontWeight: typography.weights.semibold,
    color: colors.text,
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
