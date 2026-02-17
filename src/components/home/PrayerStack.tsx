import React, { useState, useCallback } from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  interpolate,
  Extrapolation,
  runOnJS,
} from 'react-native-reanimated';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { MainStackParamList } from '../../navigation/types';
import type { FeedPrayerRequest } from '../../hooks/usePrayerRequests';
import type { RecipientGroup } from '../../utils/groupPrayerRequests';
import { PrayerCard } from './PrayerCard';
import { PrayerCardShell } from './PrayerCardShell';
import { spacing } from '../../theme';

type Nav = NativeStackNavigationProp<MainStackParamList, 'MainTabs'>;

const SCREEN_WIDTH = Dimensions.get('window').width;
const SWIPE_THRESHOLD = 0.28;
const VELOCITY_THRESHOLD = 800;
const SWIPE_OUT_DURATION = 220;
const PEEK_OFFSET = 10;
const PEEK_SCALE_STEP = 0.025;
const MAX_PEEK = 2;

interface PrayerStackProps {
  group: RecipientGroup;
  userId: string;
  navigation: Nav;
}

export function PrayerStack({ group, userId, navigation }: PrayerStackProps) {
  const [deck, setDeck] = useState<FeedPrayerRequest[]>(group.requests);
  const translateX = useSharedValue(0);
  const [dragging, setDragging] = useState(false);

  const cardWidth = SCREEN_WIDTH - spacing.lg * 2;

  const rotateDeck = useCallback(() => {
    setDeck((prev) => {
      if (prev.length <= 1) return prev;
      return [...prev.slice(1), prev[0]];
    });
    translateX.value = 0;
    setDragging(false);
  }, [translateX]);

  const setDraggingTrue = useCallback(() => setDragging(true), []);
  const setDraggingFalse = useCallback(() => setDragging(false), []);

  const gesture = Gesture.Pan()
    .enabled(deck.length > 1)
    .activeOffsetX([-12, 12])
    .failOffsetY([-12, 12])
    .onStart(() => {
      runOnJS(setDraggingTrue)();
    })
    .onUpdate((e) => {
      translateX.value = e.translationX;
    })
    .onEnd((e) => {
      const shouldSwipe =
        Math.abs(e.translationX) > cardWidth * SWIPE_THRESHOLD ||
        Math.abs(e.velocityX) > VELOCITY_THRESHOLD;

      if (shouldSwipe) {
        const direction = e.translationX >= 0 ? 1 : -1;
        translateX.value = withTiming(
          direction * cardWidth * 1.3,
          { duration: SWIPE_OUT_DURATION },
          (finished) => {
            if (finished) {
              runOnJS(rotateDeck)();
            }
          }
        );
      } else {
        translateX.value = withSpring(0, { damping: 18, stiffness: 200 });
        runOnJS(setDraggingFalse)();
      }
    })
    .onFinalize(() => {
      // Safety: ensure dragging resets
    });

  /* ---- Animated styles (run entirely on UI thread) ---- */

  const topCardStyle = useAnimatedStyle(() => {
    const rotate = interpolate(
      translateX.value,
      [-cardWidth, 0, cardWidth],
      [-8, 0, 8],
      Extrapolation.CLAMP
    );
    const opacity = interpolate(
      Math.abs(translateX.value),
      [0, cardWidth * 0.6],
      [1, 0.75],
      Extrapolation.CLAMP
    );
    return {
      transform: [
        { translateX: translateX.value },
        { rotate: `${rotate}deg` },
      ],
      opacity,
    };
  });

  const secondCardStyle = useAnimatedStyle(() => {
    const progress = Math.abs(translateX.value) / cardWidth;
    const scale = interpolate(progress, [0, 0.5], [1 - PEEK_SCALE_STEP, 1], Extrapolation.CLAMP);
    const ty = interpolate(progress, [0, 0.5], [PEEK_OFFSET, 0], Extrapolation.CLAMP);
    return {
      transform: [{ scale }, { translateY: ty }],
    };
  });

  /* ---- Render ---- */

  if (deck.length === 0) return null;

  const totalCount = deck.length;
  const topItem = deck[0];

  if (deck.length === 1) {
    return (
      <View style={styles.container}>
        <PrayerCard
          item={topItem}
          userId={userId}
          navigation={navigation}
          totalCount={totalCount}
        />
      </View>
    );
  }

  const peekCount = Math.min(MAX_PEEK, deck.length - 1);
  const peekOverflow = PEEK_OFFSET * 2;

  return (
    <View style={[styles.container, { marginBottom: spacing.md + peekOverflow }]}>
      {/* Deepest peek card (3rd position) – shell placeholder */}
      {peekCount >= 2 && (
        <View
          style={[
            styles.peekCard,
            {
              top: PEEK_OFFSET * 2,
              transform: [{ scale: 1 - PEEK_SCALE_STEP * 2 }],
            },
          ]}
          pointerEvents="none"
        >
          <PrayerCardShell />
        </View>
      )}

      {/* Second card – real PrayerCard (non-interactive) */}
      <Animated.View
        style={[
          styles.peekCard,
          { top: PEEK_OFFSET },
          secondCardStyle,
        ]}
        pointerEvents="none"
      >
        <PrayerCard
          item={deck[1]}
          userId={userId}
          navigation={navigation}
          totalCount={totalCount}
          buttonsDisabled
        />
      </Animated.View>

      {/* Active (swipeable) top card — elevated shadow */}
      <GestureDetector gesture={gesture}>
        <Animated.View style={[styles.activeCard, styles.activeCardShadow, topCardStyle]}>
          <PrayerCard
            item={topItem}
            userId={userId}
            navigation={navigation}
            totalCount={totalCount}
            buttonsDisabled={dragging}
          />
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.md,
    position: 'relative',
  },
  peekCard: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  activeCard: {
    zIndex: 10,
  },
  activeCardShadow: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 24,
    elevation: 12,
    borderRadius: 16,
  },
});
