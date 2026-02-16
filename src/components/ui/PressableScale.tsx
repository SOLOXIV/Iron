import React, { useRef, useCallback } from 'react';
import {
  Animated,
  Pressable,
  ViewStyle,
  StyleProp,
  GestureResponderEvent,
  Keyboard,
} from 'react-native';

interface PressableScaleProps {
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Style applied to the outer Pressable (useful for flex layout) */
  pressableStyle?: StyleProp<ViewStyle>;
  children: React.ReactNode;
  /** Scale factor on press (default 0.97) */
  activeScale?: number;
  hitSlop?: number | { top?: number; bottom?: number; left?: number; right?: number };
}

export function PressableScale({
  onPress,
  disabled = false,
  style,
  pressableStyle,
  children,
  activeScale = 0.97,
  hitSlop,
}: PressableScaleProps) {
  const scale = useRef(new Animated.Value(1)).current;

  const handlePressIn = useCallback(() => {
    Animated.spring(scale, {
      toValue: activeScale,
      useNativeDriver: true,
      speed: 50,
      bounciness: 4,
    }).start();
  }, [scale, activeScale]);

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
    if (onPress) {
      requestAnimationFrame(() => onPress());
    }
  }, [onPress]);

  return (
    <Pressable
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={handlePress}
      disabled={disabled}
      hitSlop={hitSlop}
      style={pressableStyle}
    >
      <Animated.View style={[style, { transform: [{ scale }] }]}>
        {children}
      </Animated.View>
    </Pressable>
  );
}
