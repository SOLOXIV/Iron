import { Platform } from 'react-native';

export const typography = {
  fontFamily: Platform.select({ ios: 'System', android: 'Roboto' }),
  // Slightly warm, readable sizes
  sizes: {
    xs: 12,
    sm: 14,
    base: 16,
    lg: 18,
    xl: 20,
    xxl: 24,
  },
  weights: {
    regular: '400' as const,
    medium: '500' as const,
    semibold: '600' as const,
    bold: '700' as const,
  },
} as const;
