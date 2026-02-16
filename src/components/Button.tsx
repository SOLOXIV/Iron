import React, { useRef, useCallback, useMemo } from 'react';
import {
  Pressable,
  Text,
  StyleSheet,
  ActivityIndicator,
  ViewStyle,
  TextStyle,
  Animated,
  Keyboard,
} from 'react-native';
import { colors, typography, radii, shadows } from '../theme';

type Variant = 'primary' | 'secondary' | 'text';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
}

const OUTER_KEYS: (keyof ViewStyle)[] = [
  'flex', 'flexGrow', 'flexShrink', 'flexBasis',
  'alignSelf', 'margin', 'marginTop', 'marginBottom',
  'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical',
  'width', 'maxWidth', 'minWidth',
];

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  style,
  textStyle,
}: ButtonProps) {
  const isDisabled = disabled || loading;
  const scale = useRef(new Animated.Value(1)).current;

  const { outerStyle, innerStyle } = useMemo(() => {
    if (!style) return { outerStyle: undefined, innerStyle: undefined };
    const outer: Record<string, any> = {};
    const inner: Record<string, any> = {};
    for (const key of Object.keys(style) as (keyof ViewStyle)[]) {
      if (OUTER_KEYS.includes(key)) {
        outer[key] = (style as any)[key];
      } else {
        inner[key] = (style as any)[key];
      }
    }
    return {
      outerStyle: Object.keys(outer).length ? outer : undefined,
      innerStyle: Object.keys(inner).length ? inner : undefined,
    };
  }, [style]);

  const handlePressIn = useCallback(() => {
    Animated.spring(scale, {
      toValue: 0.97,
      useNativeDriver: true,
      speed: 50,
      bounciness: 4,
    }).start();
  }, [scale]);

  const handlePressOut = useCallback(() => {
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 40,
      bounciness: 6,
    }).start();
  }, [scale]);

  const handlePress = useCallback(() => {
    Keyboard.dismiss();
    requestAnimationFrame(() => onPress());
  }, [onPress]);

  return (
    <Pressable
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={handlePress}
      disabled={isDisabled}
      style={outerStyle}
    >
      <Animated.View
        style={[
          styles.base,
          variant === 'primary' && styles.primary,
          variant === 'secondary' && styles.secondary,
          variant === 'text' && styles.textVariant,
          isDisabled && styles.disabled,
          { transform: [{ scale }] },
          innerStyle,
        ]}
      >
        {loading ? (
          <ActivityIndicator
            size="small"
            color={variant === 'primary' ? '#FFFFFF' : colors.primary}
          />
        ) : (
          <Text
            style={[
              styles.textBase,
              variant === 'primary' && styles.textPrimary,
              variant === 'secondary' && styles.textSecondary,
              variant === 'text' && styles.textText,
              textStyle,
            ]}
          >
            {title}
          </Text>
        )}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    ...shadows.sm,
  },
  primary: {
    backgroundColor: colors.primary,
  },
  secondary: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: colors.secondaryBorder,
    shadowOpacity: 0,
    elevation: 0,
  },
  textVariant: {
    backgroundColor: 'transparent',
    shadowOpacity: 0,
    elevation: 0,
  },
  disabled: {
    opacity: 0.5,
  },
  textBase: {
    fontSize: typography.sizes.base,
    fontWeight: typography.weights.semibold,
  },
  textPrimary: {
    color: '#FFFFFF',
  },
  textSecondary: {
    color: colors.primary,
  },
  textText: {
    color: colors.primary,
  },
});
