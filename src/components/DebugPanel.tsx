import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  ScrollView,
  Share,
  useWindowDimensions,
} from 'react-native';
import { getDebugInfo } from '../lib/diagnostics';
import { colors, typography } from '../theme';

type Props = {
  visible: boolean;
  onClose: () => void;
  extra?: Record<string, unknown>;
};

export function DebugPanel({ visible, onClose, extra }: Props) {
  const [copied, setCopied] = useState(false);
  const { height } = useWindowDimensions();
  const info = getDebugInfo(extra);

  const handleShare = async () => {
    try {
      await Share.share({
        message: info,
        title: 'Iron Debug Info',
      });
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={styles.overlay}>
        <View style={[styles.modal, { maxHeight: height * 0.8 }]}>
          <View style={styles.header}>
            <Text style={styles.title}>Debug Info</Text>
            <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={12}>
              <Text style={styles.closeText}>Close</Text>
            </Pressable>
          </View>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            nestedScrollEnabled
          >
            <Text style={styles.mono} selectable>
              {info}
            </Text>
          </ScrollView>
          <Pressable onPress={handleShare} style={styles.shareBtn}>
            <Text style={styles.shareText}>{copied ? 'Shared' : 'Share debug info'}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modal: {
    backgroundColor: colors.background,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: typography.sizes.lg,
    fontWeight: typography.weights.semibold,
    color: colors.text,
  },
  closeBtn: {
    padding: 8,
  },
  closeText: {
    fontSize: typography.sizes.base,
    color: colors.primary,
    fontWeight: typography.weights.medium,
  },
  scroll: {
    maxHeight: 320,
  },
  scrollContent: {
    paddingVertical: 8,
  },
  mono: {
    fontSize: 11,
    color: colors.textSecondary,
    lineHeight: 16,
  },
  shareBtn: {
    marginTop: 12,
    padding: 14,
    backgroundColor: colors.primary,
    borderRadius: 8,
    alignItems: 'center',
  },
  shareText: {
    fontSize: typography.sizes.base,
    fontWeight: typography.weights.semibold,
    color: '#fff',
  },
});
