import React from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useAuth } from '../../hooks/useAuth';
import { supabase } from '../../lib/supabase';
import { useQuery } from '@tanstack/react-query';
import { Card, EmptyState, Button } from '../../components';
import { useRespondToConnectionRequest } from '../../hooks/useConnections';
import { colors, typography } from '../../theme';

type InboxItem =
  | { type: 'prayed'; id: string; name: string; request_title: string; created_at: string }
  | {
      type: 'voice';
      id: string;
      request_title: string;
      created_at: string;
      audio_path: string;
      role: 'sent' | 'received';
      other_name: string;
    }
  | { type: 'connection_request'; id: string; connection_id: string; name: string; created_at: string };

export function InboxScreen() {
  const { userId } = useAuth();

  const respondToRequest = useRespondToConnectionRequest();
  const { data: items = [], isLoading } = useQuery({
    queryKey: ['inbox-all', userId],
    queryFn: async (): Promise<InboxItem[]> => {
      if (!userId) return [];
      const [eventsRes, voiceRes, connectionsRes] = await Promise.all([
        supabase
          .from('prayer_events')
          .select('id, created_at, prayed_by_user_id, prayer_request_id, prayer_requests(title)')
          .eq('prayed_for_user_id', userId)
          .order('created_at', { ascending: false })
          .limit(50),
        supabase
          .from('voice_prayers')
          .select('id, created_at, sender_id, recipient_id, prayer_request_id, audio_path, prayer_requests(title)')
          .or(`recipient_id.eq.${userId},sender_id.eq.${userId}`)
          .order('created_at', { ascending: false })
          .limit(50),
        supabase
          .from('connections')
          .select('id, created_at, requester_id')
          .eq('recipient_id', userId)
          .eq('status', 'pending')
          .order('created_at', { ascending: false })
          .limit(50),
      ]);

      const byId = new Map<string, string>();
      const allIds = new Set<string>();
      (eventsRes.data ?? []).forEach((e: any) => allIds.add(e.prayed_by_user_id));
      (voiceRes.data ?? []).forEach((d: any) => { allIds.add(d.sender_id); allIds.add(d.recipient_id); });
      (connectionsRes.data ?? []).forEach((c: any) => allIds.add(c.requester_id));
      if (allIds.size > 0) {
        const { data: profiles } = await supabase.from('profiles').select('id, first_name, last_name').in('id', [...allIds]);
        (profiles ?? []).forEach((p: any) => byId.set(p.id, `${p.first_name} ${p.last_name}`));
      }

      const prayed: InboxItem[] = (eventsRes.data ?? []).map((e: any) => ({
        type: 'prayed',
        id: e.id,
        name: byId.get(e.prayed_by_user_id) ?? 'Someone',
        request_title: e.prayer_requests?.title ?? 'Request',
        created_at: e.created_at,
      }));
      const voice: InboxItem[] = (voiceRes.data ?? []).map((d: any) => {
        const isSent = d.sender_id === userId;
        const otherId = isSent ? d.recipient_id : d.sender_id;
        return {
          type: 'voice' as const,
          id: d.id,
          request_title: d.prayer_requests?.title ?? 'Request',
          created_at: d.created_at,
          audio_path: d.audio_path,
          role: isSent ? ('sent' as const) : ('received' as const),
          other_name: byId.get(otherId) ?? 'Someone',
        };
      });
      const connectionRequests: InboxItem[] = (connectionsRes.data ?? []).map((c: any) => ({
        type: 'connection_request',
        id: `conn-${c.id}`,
        connection_id: c.id,
        name: byId.get(c.requester_id) ?? 'Someone',
        created_at: c.created_at,
      }));

      const merged = [...prayed, ...voice, ...connectionRequests].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      return merged.slice(0, 80);
    },
    enabled: !!userId,
  });

  if (!userId) return null;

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
    <FlatList
      data={items}
      keyExtractor={(item) => `${item.type}-${item.id}`}
      contentContainerStyle={styles.list}
      renderItem={({ item }) => {
        if (item.type === 'prayed') {
          return (
            <Card style={styles.card}>
              <Text style={styles.body}>{item.name} prayed for you about '{item.request_title}'.</Text>
              <Text style={styles.time}>{formatTime(item.created_at)}</Text>
            </Card>
          );
        }
        if (item.type === 'voice') {
          return <VoicePrayerInboxItem item={item} />;
        }
        return <ConnectionRequestInboxItem item={item} respondToRequest={respondToRequest} />;
      }}
    />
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
    <Card style={styles.card}>
      <Text style={styles.body}>{item.name} wants to connect with you.</Text>
      <Text style={styles.time}>{formatTime(item.created_at)}</Text>
      <View style={styles.connectionActions}>
        <Button title="Accept" onPress={handleAccept} loading={responding} style={styles.connectionBtn} />
        <Button title="Decline" variant="secondary" onPress={handleDecline} loading={responding} style={styles.connectionBtn} />
      </View>
    </Card>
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
  list: { padding: 24 },
  card: { marginBottom: 12 },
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
