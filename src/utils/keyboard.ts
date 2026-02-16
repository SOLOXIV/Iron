import { Keyboard } from 'react-native';

/**
 * Wraps an onPress callback so it dismisses the keyboard first,
 * then fires the callback on the next frame. This prevents the
 * common issue where tapping a button while a TextInput is focused
 * either requires a double-tap or swallows the press.
 */
export function dismissAndRun(cb?: () => void): () => void {
  return () => {
    Keyboard.dismiss();
    if (cb) {
      requestAnimationFrame(() => cb());
    }
  };
}
