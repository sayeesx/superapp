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
import { AI_MUSE_AVATAR } from '../lib/media';

/**
 * Meta-Muse inspired living 3D AI companion character that gently floats,
 * waves its hand in cheerful multi-beat greetings, and pops a tiny "Hi!" speech bubble.
 */
export function LivingMuseCharacter({
  size = 40,
  variant = 'navbar',
  focused = false,
}: {
  size?: number;
  variant?: 'navbar' | 'hero';
  focused?: boolean;
}) {
  const [reduceMotion, setReduceMotion] = useState(false);

  const floatY = useSharedValue(0);
  const waveDeg = useSharedValue(0);
  const breatheScale = useSharedValue(1);
  const hiProgress = useSharedValue(variant === 'hero' ? 1 : 0);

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
      floatY.value = 0;
      waveDeg.value = 0;
      breatheScale.value = 1;
      hiProgress.value = 1;
      return;
    }

    const floatAmp = variant === 'hero' ? 4.5 : 2.2;
    floatY.value = withRepeat(
      withSequence(
        withTiming(-floatAmp, { duration: 1350, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 1350, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    );

    breatheScale.value = withRepeat(
      withSequence(
        withTiming(1.045, { duration: 1350, easing: Easing.inOut(Easing.sin) }),
        withTiming(0.98, { duration: 1350, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    );

    // Cheerful 3-beat living wave cycle followed by a natural calm rest
    waveDeg.value = withRepeat(
      withSequence(
        withDelay(400, withTiming(-10, { duration: 170, easing: Easing.inOut(Easing.quad) })),
        withTiming(7, { duration: 170, easing: Easing.inOut(Easing.quad) }),
        withTiming(-9, { duration: 165, easing: Easing.inOut(Easing.quad) }),
        withTiming(6, { duration: 165, easing: Easing.inOut(Easing.quad) }),
        withTiming(-5, { duration: 150, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 180, easing: Easing.out(Easing.cubic) }),
        withDelay(1800, withTiming(0, { duration: 100 })),
      ),
      -1,
      false,
    );

    // Sync "Hi!" speech bubble pop with every wave greeting
    hiProgress.value = withRepeat(
      withSequence(
        withDelay(360, withTiming(1, { duration: 220, easing: Easing.out(Easing.back(1.6)) })),
        withDelay(1100, withTiming(0, { duration: 240, easing: Easing.in(Easing.cubic) })),
        withDelay(1380, withTiming(0, { duration: 100 })),
      ),
      -1,
      false,
    );

    return () => {
      cancelAnimation(floatY);
      cancelAnimation(breatheScale);
      cancelAnimation(waveDeg);
      cancelAnimation(hiProgress);
    };
  }, [reduceMotion, variant, floatY, breatheScale, waveDeg, hiProgress]);

  const characterStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: floatY.value },
      { rotate: `${waveDeg.value}deg` },
      { scale: breatheScale.value * (focused ? 1.06 : 1) },
    ],
  }));

  const hiBubbleStyle = useAnimatedStyle(() => ({
    opacity: hiProgress.value,
    transform: [
      { translateY: (1 - hiProgress.value) * 4 },
      { scale: 0.72 + hiProgress.value * 0.28 },
    ],
  }));

  const isHero = variant === 'hero';

  return (
    <View style={[styles.root, { width: size, height: size }]}>
      <Reanimated.View style={[styles.charWrap, { width: size, height: size }, characterStyle]}>
        <Image
          source={AI_MUSE_AVATAR}
          style={styles.charImg}
          resizeMode="contain"
          accessibilityLabel="Sutra AI living character waving hi"
        />
      </Reanimated.View>

      {/* Living "Hi!" Speech Bubble Popping Beside Raised Waving Hand */}
      <Reanimated.View
        pointerEvents="none"
        style={[
          isHero ? styles.hiBubbleHero : styles.hiBubbleNav,
          hiBubbleStyle,
        ]}
      >
        <Text style={isHero ? styles.hiTextHero : styles.hiTextNav}>Hi!</Text>
      </Reanimated.View>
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
  charWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  charImg: {
    width: '100%',
    height: '100%',
  },
  hiBubbleNav: {
    position: 'absolute',
    top: -5,
    left: -12,
    backgroundColor: '#4F46E5',
    borderRadius: 8,
    borderBottomRightRadius: 2,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
  },
  hiTextNav: {
    color: '#FFFFFF',
    fontSize: 8.5,
    lineHeight: 10,
    fontFamily: 'Manrope_800ExtraBold',
    includeFontPadding: false,
  },
  hiBubbleHero: {
    position: 'absolute',
    top: 4,
    left: -14,
    backgroundColor: '#FFFFFF',
    borderRadius: 11,
    borderBottomRightRadius: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  hiTextHero: {
    color: '#312E81',
    fontSize: 11.5,
    lineHeight: 14,
    fontFamily: 'Manrope_800ExtraBold',
    includeFontPadding: false,
  },
});
