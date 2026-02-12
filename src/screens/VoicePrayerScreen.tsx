import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated, ScrollView } from 'react-native';
import { useRoute, useNavigation } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MainStackParamList } from '../navigation/types';
import { Audio } from 'expo-av';
import { useAuth } from '../hooks/useAuth';
import { supabase } from '../lib/supabase';
import { notifyRecipientPrayed } from '../lib/api';
import { Button } from '../components';
import { useToast } from '../context/ToastContext';
import { colors, typography } from '../theme';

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

      const { data: signData, error: signError } = await supabase.storage
        .from('voice-prayers')
        .createSignedUploadUrl(path, { upsert: true });
      if (signError) throw signError;
      if (!signData?.signedUrl || !signData?.token) throw new Error('No signed URL');

      const uploadResponse = await fetch(signData.signedUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'audio/mp4' },
        body: arrayBuffer,
      });
      if (!uploadResponse.ok) {
        const errText = await uploadResponse.text();
        throw new Error(errText || `Upload ${uploadResponse.status}`);
      }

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
      <Text style={styles.title}>{person.first_name} {person.last_name}</Text>
      <Text style={styles.subtitle}>{request.title}</Text>

      {!recordingUri ? (
        <View style={styles.recordSection}>
          {!recording ? (
            <Button
              title="Record"
              onPress={startRecording}
              loading={startingRecord}
              variant="secondary"
              style={styles.recordBtn}
            />
          ) : (
            <View style={styles.recordingActive}>
              <Text style={styles.recordingDuration}>{formatDuration(recordingDurationSec)}</Text>
              <Text style={styles.recordingLabel}>Recording…</Text>
              <RecordingVisualizer />
              <Button title="Stop" onPress={stopRecording} style={styles.stopRecordingBtn} />
            </View>
          )}
        </View>
      ) : (
        <View style={styles.previewSection}>
          <Text style={styles.previewLabel}>Recording ready — send or re-record</Text>
          <Button
            title={playing ? 'Pause' : 'Play'}
            onPress={playPreview}
            variant={playing ? 'secondary' : 'primary'}
            style={styles.playButton}
          />
          {playing && (
            <TouchableOpacity onPress={stopPreview} style={styles.stopPreviewLink}>
              <Text style={styles.stopPreviewText}>Stop playback</Text>
            </TouchableOpacity>
          )}
          <View style={styles.row}>
            <Button title="Re-record" variant="secondary" onPress={rerecord} style={styles.actionBtn} />
            <Button title="Send" onPress={send} loading={sending} style={styles.actionBtn} />
          </View>
        </View>
      )}
    </ScrollView>
  );
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

const BAR_COUNT = 12;
const BAR_MAX_HEIGHT = 32;

function RecordingVisualizer() {
  const anims = useRef(
    Array.from({ length: BAR_COUNT }, () => new Animated.Value(0.3))
  ).current;

  useEffect(() => {
    const loops = anims.map((anim, i) =>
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

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.background },
  container: { flexGrow: 1, padding: 24, paddingBottom: 48 },
  title: { fontSize: typography.sizes.xl, fontWeight: typography.weights.semibold, color: colors.text },
  subtitle: { fontSize: typography.sizes.base, color: colors.textSecondary, marginTop: 4, marginBottom: 32 },
  recordSection: { alignItems: 'center' },
  recordingActive: {
    alignItems: 'center',
    width: '100%',
  },
  recordingDuration: {
    fontSize: 28,
    fontWeight: typography.weights.semibold,
    color: colors.text,
    marginBottom: 8,
    fontVariant: ['tabular-nums'],
  },
  recordingLabel: {
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
    marginBottom: 16,
  },
  stopRecordingBtn: {
    marginTop: 24,
    width: '100%',
    maxWidth: 280,
  },
  visualizer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    height: BAR_MAX_HEIGHT,
    gap: 4,
  },
  visualizerBar: {
    width: 6,
    height: BAR_MAX_HEIGHT,
    backgroundColor: colors.primary,
    borderRadius: 3,
  },
  recordBtn: { alignSelf: 'center', minWidth: 200 },
  previewSection: { marginTop: 8 },
  previewLabel: { fontSize: typography.sizes.base, color: colors.textSecondary, marginBottom: 16 },
  playButton: { marginBottom: 12, alignSelf: 'stretch' },
  stopPreviewLink: { marginBottom: 20 },
  stopPreviewText: { fontSize: typography.sizes.sm, color: colors.textMuted },
  row: { flexDirection: 'row', gap: 12 },
  actionBtn: { flex: 1 },
});
