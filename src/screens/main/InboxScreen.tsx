import React, { useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, Pressable, Keyboard } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { MainStackParamList } from '../../navigation/types';
import { supabase } from '../../lib/supabase';
import { Card, EmptyState, Button, AnimatedListItem, PressableScale } from '../../components';
import { useRespondToConnectionRequest } from '../../hooks/useConnections';
import { useInboxQuery, useInboxUnread, type InboxItem } from '../../hooks/useInbox';
import { colors, typography, spacing, radii, shadows } from '../../theme';

const TYPE_ICONS: Record<string, string> = {
  prayed: '🙏',
  voice: '🎙',
  comment: '💬',
  connection_request: '🤝',
};

export function InboxScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList, 'Inbox'>>();
  const respondToRequest = useRespondToConnectionRequest();
  const { data: items = [], isLoading } = useInboxQuery();
  const { markAsRead, unreadCount, lastSeenAt } = useInboxUnread();

  useFocusEffect(
    useCallback(() => {
      return () => { markAsRead(); };
    }, [markAsRead])
  );

  const isUnread = (createdAt: string) =>
    !lastSeenAt || new Date(createdAt) > new Date(lastSeenAt);

  if (isLoading) {
    return (
      <View style={styles.container}>
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.loadingText}>Loading…</Text>
        </View>
      </View>
    );
  }

  if (items.length === 0) {
    return (
      <View style={styles.container}>
        <EmptyState title="No activity yet" message="Prayers, voice prayers, and connection requests will appear here." />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.clearRow}>
        <PressableScale onPress={markAsRead} activeScale={0.96}>
          <Text style={styles.clearBtnText}>Mark all as read</Text>
        </PressableScale>
      </View>
      <FlatList
        data={items}
        keyExtractor={(item) => `${item.type}-${item.id}`}
        contentContainerStyle={styles.list}
        renderItem={({ item, index }) => {
          if (item.type === 'prayed') {
            return (
              <AnimatedListItem index={index}>
                <Card style={[styles.card, isUnread(item.created_at) && styles.cardUnread]}>
                  <View style={styles.itemRow}>
                    <View style={styles.typeIcon}><Text style={styles.typeIconText}>{TYPE_ICONS.prayed}</Text></View>
                    <View style={styles.itemContent}>
                      <Text style={styles.bodyText}>
                        <Text style={styles.nameText}>{item.name}</Text> prayed for you about '{item.request_title}'.
                      </Text>
                      <Text style={styles.time}>{formatTime(item.created_at)}</Text>
                    </View>
                  </View>
                </Card>
              </AnimatedListItem>
            );
          }
          if (item.type === 'voice') {
            return (
              <AnimatedListItem index={index}>
                <View style={isUnread(item.created_at) ? styles.cardUnreadWrapper : undefined}>
                  <VoicePrayerInboxItem item={item} />
                </View>
              </AnimatedListItem>
            );
          }
          if (item.type === 'comment') {
            return (
              <AnimatedListItem index={index}>
                <PressableScale
                  onPress={() => navigation.navigate('PrayerRequestDetail', { requestId: item.prayer_request_id, ownerId: item.owner_id })}
                >
                  <Card style={[styles.card, isUnread(item.created_at) && styles.cardUnread]}>
                    <View style={styles.itemRow}>
                      <View style={styles.typeIcon}><Text style={styles.typeIconText}>{TYPE_ICONS.comment}</Text></View>
                      <View style={styles.itemContent}>
                        <Text style={styles.bodyText} numberOfLines={3}>
                          <Text style={styles.nameText}>{item.name}</Text> commented on "{item.request_title}": {item.body}
                        </Text>
                        <Text style={styles.time}>{formatTime(item.created_at)}</Text>
                      </View>
                    </View>
                  </Card>
                </PressableScale>
              </AnimatedListItem>
            );
          }
          return (
            <AnimatedListItem index={index}>
              <Card style={[styles.card, isUnread(item.created_at) && styles.cardUnread]}>
                <View style={styles.itemRow}>
                  <View style={styles.typeIcon}><Text style={styles.typeIconText}>{TYPE_ICONS.connection_request}</Text></View>
                  <View style={styles.itemContent}>
                    <ConnectionRequestInboxItem item={item} respondToRequest={respondToRequest} />
                  </View>
                </View>
              </Card>
            </AnimatedListItem>
          );
        }}
      />
    </View>
  );
}

function formatTime(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  if (diff < 60000) return 'Just now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} min ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} hr ago`;
  return d.toLocaleDateString();
}

function ConnectionRequestInboxItem({
  item,
  respondToRequest,
}: {
  item: Extract<InboxItem, { type: 'connection_request' }>;
  respondToRequest: ReturnType<typeof useRespondToConnectionRequest>;
}) {
  const [responding, setResponding] = React.useState(false);
  const handleAccept = async () => {
    setResponding(true);
    try {
      await respondToRequest.mutateAsync({ connectionId: item.connection_id, status: 'accepted' });
    } finally {
      setResponding(false);
    }
  };
  const handleDecline = async () => {
    setResponding(true);
    try {
      await respondToRequest.mutateAsync({ connectionId: item.connection_id, status: 'declined' });
    } finally {
      setResponding(false);
    }
  };
  return (
    <>
      <Text style={styles.bodyText}>
        <Text style={styles.nameText}>{item.name}</Text> wants to connect with you.
      </Text>
      <Text style={styles.time}>{formatTime(item.created_at)}</Text>
      <View style={styles.connectionActions}>
        <Button title="Accept" onPress={handleAccept} loading={responding} style={styles.connectionBtn} />
        <Button title="Decline" variant="secondary" onPress={handleDecline} loading={responding} style={styles.connectionBtn} />
      </View>
    </>
  );
}

function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '0:00';
  const sec = Math.floor(ms / 1000) % 60;
  const min = Math.floor(ms / 60000);
  return `${min}:${sec.toString().padStart(2, '0')}`;
}

function VoicePrayerInboxItem({ item }: { item: Extract<InboxItem, { type: 'voice' }> }) {
  const [playing, setPlaying] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [sound, setSound] = React.useState<any>(null);
  const [positionMs, setPositionMs] = React.useState(0);
  const [durationMs, setDurationMs] = React.useState(0);

  const loadAndPlay = async () => {
    setLoading(true);
    try {
      const { Audio } = await import('expo-av');
      const { data: url } = await supabase.storage.from('voice-prayers').createSignedUrl(item.audio_path, 3600);
      if (!url?.signedUrl) return;
      const { sound: s } = await Audio.Sound.createAsync({ uri: url.signedUrl });
      setSound(s);
      const status = await s.getStatusAsync();
      if (status.isLoaded && status.durationMillis != null) setDurationMs(status.durationMillis);
      s.setOnPlaybackStatusUpdate((status) => {
        if (status.isLoaded) {
          setPositionMs(status.positionMillis ?? 0);
          if (status.durationMillis != null) setDurationMs(status.durationMillis);
          if (status.didJustFinish) {
            setPlaying(false);
            setPositionMs(0);
          }
        }
      });
      await s.playAsync();
      setPlaying(true);
    } finally {
      setLoading(false);
    }
  };

  const toggle = () => {
    if (sound) {
      if (playing) {
        sound.pauseAsync();
        setPlaying(false);
      } else {
        sound.playAsync();
        setPlaying(true);
      }
    } else {
      loadAndPlay();
    }
  };

  const stop = () => {
    sound?.stopAsync();
    sound?.unloadAsync();
    setSound(null);
    setPlaying(false);
    setPositionMs(0);
  };

  React.useEffect(() => () => { sound?.unloadAsync(); }, [sound]);

  const label = item.role === 'sent'
    ? `You sent to ${item.other_name}`
    : `${item.other_name} sent you`;
  const progress = durationMs > 0 ? Math.min(1, positionMs / durationMs) : 0;

  return (
    <Card style={styles.voiceCard}>
      <View style={styles.itemRow}>
        <View style={styles.typeIcon}><Text style={styles.typeIconText}>{TYPE_ICONS.voice}</Text></View>
        <View style={styles.itemContent}>
          <Text style={styles.bodyText}>
            <Text style={styles.nameText}>{label}</Text> · {item.request_title}
          </Text>
          <Text style={styles.time}>{formatTime(item.created_at)}</Text>
        </View>
      </View>
      <View style={styles.playerRow}>
        <Pressable
          onPress={loading ? undefined : toggle}
          style={[styles.playPauseCircle, playing && styles.playPauseCircleActive]}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : (
            <Text style={[styles.playPauseIcon, playing && styles.playPauseIconActive]}>{playing ? '❚❚' : '▶'}</Text>
          )}
        </Pressable>
        <View style={styles.playerTrack}>
          <View style={styles.playerTrackBg} />
          <View style={[styles.playerProgress, { width: `${progress * 100}%` }]} />
        </View>
        <Text style={styles.playerTime}>
          {formatDuration(positionMs)} / {formatDuration(durationMs || 0)}
        </Text>
      </View>
      {playing && (
        <Pressable onPress={stop} style={styles.stopLink}>
          <Text style={styles.stopLinkText}>Stop</Text>
        </Pressable>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  loadingText: {
    fontSize: typography.sizes.sm,
    color: colors.textMuted,
  },
  clearRow: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm + 4,
    paddingBottom: spacing.xs,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  clearBtnText: {
    fontSize: typography.sizes.sm,
    color: colors.primary,
    fontWeight: typography.weights.medium,
  },
  list: { padding: spacing.lg, paddingTop: spacing.xs },
  card: { marginBottom: spacing.sm + 4 },
  cardUnread: { backgroundColor: 'rgba(87, 83, 78, 0.06)', borderColor: colors.borderFocus },
  cardUnreadWrapper: { borderRadius: radii.md, marginBottom: spacing.sm + 4 },

  itemRow: { flexDirection: 'row', alignItems: 'flex-start' },
  typeIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm + 4,
    marginTop: 2,
  },
  typeIconText: { fontSize: 16 },
  itemContent: { flex: 1 },

  nameText: {
    fontWeight: typography.weights.semibold,
    color: colors.text,
  },
  bodyText: {
    fontSize: typography.sizes.base,
    color: colors.text,
    lineHeight: 22,
  },
  time: {
    fontSize: typography.sizes.xs,
    color: colors.textMuted,
    marginTop: spacing.xs,
    letterSpacing: 0.2,
  },

  voiceCard: { marginBottom: spacing.sm + 4 },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.sm + 4,
    gap: spacing.sm + 4,
  },
  playPauseCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playPauseCircleActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  playPauseIcon: {
    fontSize: 16,
    color: colors.primary,
    marginLeft: 2,
  },
  playPauseIconActive: {
    color: colors.background,
  },
  playerTrack: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  playerTrackBg: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.border,
  },
  playerProgress: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: colors.primary,
    borderRadius: 2,
  },
  playerTime: {
    fontSize: typography.sizes.xs,
    color: colors.textMuted,
    minWidth: 52,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  stopLink: { marginTop: spacing.xs + 2, alignSelf: 'flex-start', marginLeft: spacing.xxl },
  stopLinkText: { fontSize: typography.sizes.sm, color: colors.textMuted },
  connectionActions: { flexDirection: 'row', gap: spacing.sm + 4, marginTop: spacing.sm + 4 },
  connectionBtn: { flex: 1 },
});
