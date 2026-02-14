import React, { useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { MainStackParamList } from '../../navigation/types';
import { supabase } from '../../lib/supabase';
import { Card, EmptyState, Button } from '../../components';
import { useRespondToConnectionRequest } from '../../hooks/useConnections';
import { useInboxQuery, useInboxUnread, type InboxItem } from '../../hooks/useInbox';
import { colors, typography } from '../../theme';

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
        <Text style={styles.muted}>Loading…</Text>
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
        <TouchableOpacity onPress={markAsRead} style={styles.clearBtn}>
          <Text style={styles.clearBtnText}>Mark all as read</Text>
        </TouchableOpacity>
      </View>
      <FlatList
        data={items}
        keyExtractor={(item) => `${item.type}-${item.id}`}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
        if (item.type === 'prayed') {
          return (
            <Card style={[styles.card, isUnread(item.created_at) && styles.cardUnread]}>
              <Text style={styles.body}>{item.name} prayed for you about '{item.request_title}'.</Text>
              <Text style={styles.time}>{formatTime(item.created_at)}</Text>
            </Card>
          );
        }
        if (item.type === 'voice') {
          return (
            <View style={isUnread(item.created_at) ? styles.cardUnreadWrapper : styles.voiceWrapper}>
              <VoicePrayerInboxItem item={item} />
            </View>
          );
        }
        if (item.type === 'comment') {
          return (
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => navigation.navigate('PrayerRequestDetail', { requestId: item.prayer_request_id, ownerId: item.owner_id })}
            >
<Card style={[styles.card, isUnread(item.created_at) && styles.cardUnread]}>
              <Text style={styles.body} numberOfLines={3}>{item.name} commented on "{item.request_title}": {item.body}</Text>
                <Text style={styles.time}>{formatTime(item.created_at)}</Text>
              </Card>
            </TouchableOpacity>
          );
        }
        return (
          <Card style={[styles.card, isUnread(item.created_at) && styles.cardUnread]}>
            <ConnectionRequestInboxItem item={item} respondToRequest={respondToRequest} />
          </Card>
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
      <Text style={styles.body}>{item.name} wants to connect with you.</Text>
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
    ? `You sent to ${item.other_name} · ${item.request_title}`
    : `${item.other_name} sent you · ${item.request_title}`;
  const progress = durationMs > 0 ? Math.min(1, positionMs / durationMs) : 0;

  return (
    <Card style={styles.voiceCard}>
      <Text style={styles.voiceLabel} numberOfLines={2}>{label}</Text>
      <Text style={styles.time}>{formatTime(item.created_at)}</Text>
      <View style={styles.playerRow}>
        <TouchableOpacity
          onPress={loading ? undefined : toggle}
          style={[styles.playPauseCircle, playing && styles.playPauseCircleActive]}
          activeOpacity={0.7}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : (
            <Text style={[styles.playPauseIcon, playing && styles.playPauseIconActive]}>{playing ? '❚❚' : '▶'}</Text>
          )}
        </TouchableOpacity>
        <View style={styles.playerTrack}>
          <View style={styles.playerTrackBg} />
          <View style={[styles.playerProgress, { width: `${progress * 100}%` }]} />
        </View>
        <Text style={styles.playerTime}>
          {formatDuration(positionMs)} / {formatDuration(durationMs || 0)}
        </Text>
      </View>
      {playing && (
        <TouchableOpacity onPress={stop} style={styles.stopLink}>
          <Text style={styles.stopLinkText}>Stop</Text>
        </TouchableOpacity>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  clearRow: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 4, flexDirection: 'row', justifyContent: 'flex-end' },
  clearBtn: { paddingVertical: 6, paddingHorizontal: 12 },
  clearBtnText: { fontSize: typography.sizes.sm, color: colors.primary },
  list: { padding: 24 },
  card: { marginBottom: 12 },
  cardUnread: { backgroundColor: 'rgba(87, 83, 78, 0.08)' },
  cardUnreadWrapper: { backgroundColor: 'rgba(87, 83, 78, 0.08)', borderRadius: 12, marginBottom: 12 },
  voiceWrapper: { marginBottom: 12 },
  body: { fontSize: typography.sizes.base, color: colors.text },
  time: { fontSize: typography.sizes.xs, color: colors.textMuted, marginTop: 4 },
  voiceCard: { marginBottom: 12 },
  voiceLabel: { fontSize: typography.sizes.base, color: colors.text, lineHeight: 22 },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    gap: 12,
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
  },
  stopLink: { marginTop: 6, alignSelf: 'flex-start' },
  stopLinkText: { fontSize: typography.sizes.sm, color: colors.textMuted },
  connectionActions: { flexDirection: 'row', gap: 12, marginTop: 12 },
  connectionBtn: { flex: 1 },
  muted: { padding: 24, fontSize: typography.sizes.sm, color: colors.textMuted },
});
