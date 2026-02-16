import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, ScrollView, Easing, Pressable, Keyboard } from 'react-native';
import { useRoute, useNavigation } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MainStackParamList } from '../navigation/types';
import { Audio } from 'expo-av';
import { useAuth } from '../hooks/useAuth';
import { supabase } from '../lib/supabase';
import { notifyRecipientPrayed, uploadVoicePrayerFile } from '../lib/api';
import { Button } from '../components';
import { useToast } from '../context/ToastContext';
import { colors, typography, spacing, radii, shadows } from '../theme';

type Props = NativeStackScreenProps<MainStackParamList, 'VoicePrayer'>;

export function VoicePrayerScreen() {
  const { params } = useRoute<Props['route']>();
  const navigation = useNavigation<Props['navigation']>();
  const { userId, profile } = useAuth();
  const { show } = useToast();
  const { person, request, prayerEventId } = params;

  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [recordingUri, setRecordingUri] = useState<string | null>(null);
  const [recordingDurationSec, setRecordingDurationSec] = useState(0);
  const [sending, setSending] = useState(false);
  const [startingRecord, setStartingRecord] = useState(false);
  const [sound, setSound] = useState<Audio.Sound | null>(null);
  const [playing, setPlaying] = useState(false);
  const durationIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => { sound?.unloadAsync(); }, [sound]);

  useEffect(() => {
    if (!recording) {
      if (durationIntervalRef.current) {
        clearInterval(durationIntervalRef.current);
        durationIntervalRef.current = null;
      }
      setRecordingDurationSec(0);
      return;
    }
    setRecordingDurationSec(0);
    durationIntervalRef.current = setInterval(() => {
      setRecordingDurationSec((s) => s + 1);
    }, 1000);
    return () => {
      if (durationIntervalRef.current) clearInterval(durationIntervalRef.current);
    };
  }, [recording]);

  const startRecording = async () => {
    setStartingRecord(true);
    try {
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== 'granted') {
        show('Microphone permission is required to record', 'error');
        return;
      }
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: true,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
        interruptionModeIOS: 2,
        interruptionModeAndroid: 1,
      });
      const { recording: r } = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      setRecording(r);
    } catch (e) {
      show('Could not start recording', 'error');
    } finally {
      setStartingRecord(false);
    }
  };

  const stopRecording = async () => {
    if (!recording) return;
    await recording.stopAndUnloadAsync();
    const uri = recording.getURI();
    setRecordingUri(uri ?? null);
    setRecording(null);
  };

  const send = async () => {
    if (!recordingUri || !userId) return;
    setSending(true);
    try {
      const path = `${request.owner_id}/${request.id}/${prayerEventId}.m4a`;
      const response = await fetch(recordingUri);
      const arrayBuffer = await response.arrayBuffer();

      const { error: uploadError } = await uploadVoicePrayerFile(path, arrayBuffer);
      if (uploadError) throw new Error(uploadError);

      const { error: insertError } = await supabase.from('voice_prayers').insert({
        prayer_event_id: prayerEventId,
        prayer_request_id: request.id,
        sender_id: userId,
        recipient_id: request.owner_id,
        audio_path: path,
      });
      if (insertError) throw insertError;

      await notifyRecipientPrayed({
        recipientUserId: request.owner_id,
        senderFirstName: profile?.first_name ?? 'Someone',
        prayerRequestTitle: request.title,
        isVoicePrayer: true,
      });

      show('Voice prayer sent', 'success');
      navigation.goBack();
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Failed to send voice prayer';
      show(message, 'error');
    } finally {
      setSending(false);
    }
  };

  const rerecord = () => {
    sound?.unloadAsync();
    setSound(null);
    setPlaying(false);
    setRecordingUri(null);
  };

  const playPreview = async () => {
    if (!recordingUri) return;
    if (sound) {
      if (playing) {
        await sound.pauseAsync();
        setPlaying(false);
      } else {
        await sound.playAsync();
        setPlaying(true);
      }
      return;
    }
    const { sound: s } = await Audio.Sound.createAsync({ uri: recordingUri });
    setSound(s);
    s.setOnPlaybackStatusUpdate((status) => {
      if (status.isLoaded && status.didJustFinish) setPlaying(false);
    });
    await s.playAsync();
    setPlaying(true);
  };

  const stopPreview = () => {
    sound?.stopAsync();
    setPlaying(false);
  };

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <Text style={styles.personName}>{person.first_name} {person.last_name}</Text>
        <Text style={styles.requestTitle}>{request.title}</Text>
      </View>

      {!recordingUri ? (
        <View style={styles.recordSection}>
          {!recording ? (
            <IdleMicButton onPress={startRecording} loading={startingRecord} />
          ) : (
            <View style={styles.recordingActive}>
              <PulsingRing />
              <Text style={styles.recordingDuration}>{formatDuration(recordingDurationSec)}</Text>
              <Text style={styles.recordingLabel}>Recording…</Text>
              <RecordingVisualizer />
              <Button title="Stop Recording" onPress={stopRecording} style={styles.stopRecordingBtn} />
            </View>
          )}
        </View>
      ) : (
        <View style={styles.previewSection}>
          <View style={styles.readyBadge}>
            <Text style={styles.readyBadgeText}>Recording ready</Text>
          </View>
          <Text style={styles.previewHint}>Send it or try again</Text>
          <Button
            title={playing ? 'Pause' : 'Play Preview'}
            onPress={playPreview}
            variant={playing ? 'secondary' : 'primary'}
            style={styles.playButton}
          />
          {playing && (
            <Pressable onPress={stopPreview} style={styles.stopPreviewLink}>
              <Text style={styles.stopPreviewText}>Stop playback</Text>
            </Pressable>
          )}
          <View style={styles.actionRow}>
            <Button title="Re-record" variant="secondary" onPress={rerecord} style={styles.actionBtn} />
            <Button title="Send" onPress={send} loading={sending} style={styles.actionBtn} />
          </View>
        </View>
      )}
    </ScrollView>
  );
}

function IdleMicButton({ onPress, loading }: { onPress: () => void; loading: boolean }) {
  const glowAnim = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(glowAnim, { toValue: 0.4, duration: 1800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [glowAnim]);

  return (
    <Pressable onPress={() => { Keyboard.dismiss(); requestAnimationFrame(onPress); }} disabled={loading} style={styles.micBtnWrap}>
      <Animated.View style={[styles.micGlow, { opacity: glowAnim }]} />
      <View style={styles.micCircle}>
        <Text style={styles.micIcon}>{loading ? '…' : '🎙'}</Text>
      </View>
      <Text style={styles.micLabel}>{loading ? 'Starting…' : 'Tap to record'}</Text>
    </Pressable>
  );
}

function PulsingRing() {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(scale, { toValue: 1.35, duration: 900, easing: Easing.out(Easing.ease), useNativeDriver: true }),
          Animated.timing(scale, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        ]),
        Animated.sequence([
          Animated.timing(opacity, { toValue: 0.15, duration: 900, easing: Easing.out(Easing.ease), useNativeDriver: true }),
          Animated.timing(opacity, { toValue: 0.6, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        ]),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [scale, opacity]);

  return (
    <View style={styles.pulseContainer}>
      <Animated.View style={[styles.pulseRing, { transform: [{ scale }], opacity }]} />
      <Animated.View
        style={[
          styles.pulseRingOuter,
          {
            transform: [{ scale: Animated.add(scale, 0.2) }],
            opacity: Animated.multiply(opacity, 0.4),
          },
        ]}
      />
      <View style={styles.pulseCore} />
    </View>
  );
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

const BAR_COUNT = 16;
const BAR_MAX_HEIGHT = 36;

function RecordingVisualizer() {
  const anims = useRef(
    Array.from({ length: BAR_COUNT }, () => new Animated.Value(0.3))
  ).current;

  useEffect(() => {
    const loops = anims.map((anim) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(anim, {
            toValue: 0.2 + Math.random() * 0.8,
            duration: 120 + Math.random() * 180,
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0.2 + Math.random() * 0.5,
            duration: 120 + Math.random() * 180,
            useNativeDriver: true,
          }),
        ])
      )
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [anims]);

  return (
    <View style={styles.visualizer}>
      {anims.map((anim, i) => (
        <Animated.View
          key={i}
          style={[
            styles.visualizerBar,
            {
              transform: [
                { scaleY: anim },
                {
                  translateY: anim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [BAR_MAX_HEIGHT / 2, 0],
                  }),
                },
              ],
            },
          ]}
        />
      ))}
    </View>
  );
}

const PULSE_SIZE = 120;

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.background },
  container: { flexGrow: 1, padding: spacing.lg, paddingBottom: spacing.xxl },

  header: { alignItems: 'center', marginBottom: spacing.xl },
  personName: {
    fontSize: typography.sizes.xxl,
    fontWeight: typography.weights.bold,
    color: colors.text,
    letterSpacing: -0.3,
  },
  requestTitle: {
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },

  recordSection: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  micBtnWrap: { alignItems: 'center' },
  micGlow: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: colors.primary,
    top: -6,
  },
  micCircle: {
    width: 128,
    height: 128,
    borderRadius: 64,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.lg,
  },
  micIcon: { fontSize: 40 },
  micLabel: {
    marginTop: spacing.md,
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
    fontWeight: typography.weights.medium,
  },

  recordingActive: { alignItems: 'center', width: '100%' },
  recordingDuration: {
    fontSize: 36,
    fontWeight: typography.weights.bold,
    color: colors.text,
    marginTop: spacing.sm,
    fontVariant: ['tabular-nums'],
  },
  recordingLabel: {
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
    marginBottom: spacing.md,
  },
  stopRecordingBtn: {
    marginTop: spacing.lg,
    width: '100%',
    maxWidth: 280,
  },

  pulseContainer: {
    width: PULSE_SIZE,
    height: PULSE_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseRing: {
    position: 'absolute',
    width: PULSE_SIZE,
    height: PULSE_SIZE,
    borderRadius: PULSE_SIZE / 2,
    borderWidth: 3,
    borderColor: colors.primary,
  },
  pulseRingOuter: {
    position: 'absolute',
    width: PULSE_SIZE + 20,
    height: PULSE_SIZE + 20,
    borderRadius: (PULSE_SIZE + 20) / 2,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  pulseCore: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.error,
  },

  visualizer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    height: BAR_MAX_HEIGHT,
    gap: 3,
    marginTop: spacing.sm,
  },
  visualizerBar: {
    width: 4,
    height: BAR_MAX_HEIGHT,
    backgroundColor: colors.primary,
    borderRadius: 2,
  },

  previewSection: { alignItems: 'center', marginTop: spacing.sm },
  readyBadge: {
    backgroundColor: colors.successBg,
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.md,
    borderRadius: radii.full,
    marginBottom: spacing.sm,
  },
  readyBadgeText: {
    fontSize: typography.sizes.sm,
    color: colors.success,
    fontWeight: typography.weights.semibold,
  },
  previewHint: {
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    marginBottom: spacing.lg,
  },
  playButton: { marginBottom: spacing.sm + 4, alignSelf: 'stretch' },
  stopPreviewLink: { marginBottom: spacing.lg },
  stopPreviewText: { fontSize: typography.sizes.sm, color: colors.textMuted },
  actionRow: { flexDirection: 'row', gap: spacing.sm + 4, width: '100%' },
  actionBtn: { flex: 1 },
});
