import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Image, StyleSheet, Text, View } from 'react-native';
import Reanimated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { AI_MUSE_BODY, AI_MUSE_HAND } from '../lib/media';

// Exact shoulder ball-joint pivot ratios in the 256x256 Muse sprite coordinate space
const SHOULDER_PIVOT_X_RATIO = 76 / 256;
const SHOULDER_PIVOT_Y_RATIO = 132 / 256;

/**
 * Muse AI mascot where the character body stays completely stationary and
 * ONLY the raised waving hand animates smoothly around its shoulder pivot,
 * accompanied by a subtle "Hi!" greeting bubble synced to the wave.
 */
export function LivingMuseCharacter({
  size = 40,
  showGreeting = true,
}: {
  size?: number;
  variant?: 'navbar' | 'hero';
  focused?: boolean;
  showGreeting?: boolean;
}) {
  const [reduceMotion, setReduceMotion] = useState(false);

  const handWaveDeg = useSharedValue(0);
  const hiProgress = useSharedValue(0);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduceMotion(enabled);
      })
      .catch(() => {
        /* ignore */
      });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      setReduceMotion(enabled);
    });
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      handWaveDeg.value = 0;
      hiProgress.value = showGreeting ? 1 : 0;
      return;
    }

    // Isolated 3-beat waving hand cycle around shoulder joint, followed by calm rest
    handWaveDeg.value = withRepeat(
      withSequence(
        withDelay(380, withTiming(-18, { duration: 165, easing: Easing.inOut(Easing.quad) })),
        withTiming(13, { duration: 170, easing: Easing.inOut(Easing.quad) }),
        withTiming(-16, { duration: 165, easing: Easing.inOut(Easing.quad) }),
        withTiming(11, { duration: 160, easing: Easing.inOut(Easing.quad) }),
        withTiming(-10, { duration: 150, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 185, easing: Easing.out(Easing.cubic) }),
        withDelay(1750, withTiming(0, { duration: 100 })),
      ),
      -1,
      false,
    );

    if (showGreeting) {
      hiProgress.value = withRepeat(
        withSequence(
          withDelay(340, withTiming(1, { duration: 210, easing: Easing.out(Easing.back(1.5)) })),
          withDelay(1080, withTiming(0, { duration: 220, easing: Easing.in(Easing.cubic) })),
          withDelay(1375, withTiming(0, { duration: 100 })),
        ),
        -1,
        false,
      );
    } else {
      hiProgress.value = 0;
    }

    return () => {
      cancelAnimation(handWaveDeg);
      cancelAnimation(hiProgress);
    };
  }, [reduceMotion, showGreeting, handWaveDeg, hiProgress]);

  const pivotOffsetX = size * (SHOULDER_PIVOT_X_RATIO - 0.5);
  const pivotOffsetY = size * (SHOULDER_PIVOT_Y_RATIO - 0.5);

  const handAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: pivotOffsetX },
      { translateY: pivotOffsetY },
      { rotate: `${handWaveDeg.value}deg` },
      { translateX: -pivotOffsetX },
      { translateY: -pivotOffsetY },
    ],
  }));

  const hiBubbleStyle = useAnimatedStyle(() => ({
    opacity: hiProgress.value,
    transform: [
      { translateY: (1 - hiProgress.value) * 3 },
      { scale: 0.78 + hiProgress.value * 0.22 },
    ],
  }));

  return (
    <View
      style={[styles.root, { width: size, height: size }]}
      accessibilityLabel="Sutra AI character waving hello"
    >
      {/* Layer 1 (Back): Independently animated waving hand pivoting at shoulder */}
      <Reanimated.View style={[styles.layer, { width: size, height: size }, handAnimatedStyle]}>
        <Image source={AI_MUSE_HAND} style={styles.spriteImg} resizeMode="contain" />
      </Reanimated.View>

      {/* Layer 2 (Front): Completely stationary character body */}
      <View style={[styles.layer, { width: size, height: size }]} pointerEvents="none">
        <Image source={AI_MUSE_BODY} style={styles.spriteImg} resizeMode="contain" />
      </View>

      {showGreeting && (
        <Reanimated.View pointerEvents="none" style={[styles.hiBubbleNav, hiBubbleStyle]}>
          <Text maxFontSizeMultiplier={1.05} style={styles.hiTextNav}>
            Hi!
          </Text>
        </Reanimated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'visible',
  },
  layer: {
    position: 'absolute',
    top: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spriteImg: {
    width: '100%',
    height: '100%',
  },
  hiBubbleNav: {
    position: 'absolute',
    top: -4,
    left: -11,
    backgroundColor: '#4F46E5',
    borderRadius: 7,
    borderBottomRightRadius: 2,
    paddingHorizontal: 4.5,
    paddingVertical: 1.5,
  },
  hiTextNav: {
    color: '#FFFFFF',
    fontSize: 8,
    lineHeight: 9.5,
    fontFamily: 'Manrope_800ExtraBold',
    includeFontPadding: false,
  },
});
