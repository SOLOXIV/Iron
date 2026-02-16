import React, { useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Pressable,
  LayoutChangeEvent,
  Keyboard,
} from 'react-native';
import { colors, typography, radii, spacing } from '../../theme';

interface SegmentedControlProps {
  options: string[];
  selectedIndex: number;
  onChange: (index: number) => void;
}

export function SegmentedControl({ options, selectedIndex, onChange }: SegmentedControlProps) {
  const translateX = useRef(new Animated.Value(0)).current;
  const segmentWidth = useRef(0);
  const containerWidth = useRef(0);

  useEffect(() => {
    if (containerWidth.current > 0) {
      const w = containerWidth.current / options.length;
      Animated.spring(translateX, {
        toValue: selectedIndex * w,
        useNativeDriver: true,
        speed: 20,
        bounciness: 6,
      }).start();
    }
  }, [selectedIndex, options.length, translateX]);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    containerWidth.current = w;
    segmentWidth.current = w / options.length;
    translateX.setValue(selectedIndex * segmentWidth.current);
  };

  return (
    <View style={styles.container} onLayout={onLayout}>
      <Animated.View
        style={[
          styles.indicator,
          {
            width: `${100 / options.length}%`,
            transform: [{ translateX }],
          },
        ]}
      />
      {options.map((option, i) => (
        <Pressable
          key={option}
          style={styles.option}
          onPress={() => {
            Keyboard.dismiss();
            onChange(i);
          }}
        >
          <Text style={[styles.label, selectedIndex === i && styles.labelActive]}>
            {option}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.md,
    padding: 3,
    position: 'relative',
  },
  indicator: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    left: 3,
    backgroundColor: colors.primary,
    borderRadius: radii.md - 2,
  },
  option: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm + 4,
    zIndex: 1,
  },
  label: {
    fontSize: typography.sizes.base,
    fontWeight: typography.weights.medium,
    color: colors.textSecondary,
  },
  labelActive: {
    color: '#FFFFFF',
    fontWeight: typography.weights.semibold,
  },
});
