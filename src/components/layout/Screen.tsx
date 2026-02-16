import React from 'react';
import { View, StyleSheet, ViewStyle, StyleProp, Keyboard, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '../../theme';

interface ScreenProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** If true, tapping the background dismisses the keyboard */
  dismissKeyboard?: boolean;
  /** Disable default horizontal padding */
  noPadding?: boolean;
}

export function Screen({ children, style, dismissKeyboard = false, noPadding = false }: ScreenProps) {
  const insets = useSafeAreaInsets();

  const content = (
    <View
      style={[
        styles.container,
        { paddingTop: insets.top },
        !noPadding && styles.padded,
        style,
      ]}
    >
      {children}
    </View>
  );

  if (dismissKeyboard) {
    return (
      <Pressable style={styles.flex} onPress={Keyboard.dismiss} accessible={false}>
        {content}
      </Pressable>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  padded: {
    paddingHorizontal: spacing.lg,
  },
});
