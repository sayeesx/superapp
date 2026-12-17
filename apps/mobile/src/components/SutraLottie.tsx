import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Image,
  Platform,
  StyleSheet,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Reanimated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import LottieView, { type AnimationObject } from 'lottie-react-native';
import { Ionicons } from '@expo/vector-icons';
import { CATEGORY_3D_ICONS } from '../lib/media';

export type SutraLottieName =
  | 'deliveryRider'
  | 'orderConfirmed'
  | 'flightArc'
  | 'cinemaReel'
  | 'ridesAuto'
  | 'aiOrb';

const CONFIRM_LOTTIE = require('../../assets/lottie/precision-confirm.json') as AnimationObject;
const FLIGHT_LOTTIE = require('../../assets/lottie/flight-telemetry.json') as AnimationObject;
const AI_ORB_LOTTIE = require('../../assets/lottie/ai-orb.json') as AnimationObject;

export interface SutraLottieProps {
  name: SutraLottieName;
  size?: number;
  width?: number;
  height?: number;
  loop?: boolean;
  autoPlay?: boolean;
  speed?: number;
  style?: StyleProp<ViewStyle>;
  onAnimationFinish?: () => void;
}

function NativeLottieLayer({
  source,
  w,
  h,
  loop,
  autoPlay = true,
  reduceMotion,
  speed = 1,
  onAnimationFinish,
}: {
  source: AnimationObject;
  w: number;
  h: number;
  loop: boolean;
  autoPlay?: boolean;
  reduceMotion: boolean;
  speed?: number;
  onAnimationFinish?: () => void;
}) {
  const lottieRef = useRef<LottieView>(null);
  const shouldPlay = autoPlay && !reduceMotion;

  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (shouldPlay) {
      lottieRef.current?.play();
    } else {
      lottieRef.current?.pause();
    }
  }, [shouldPlay]);

  if (Platform.OS === 'web') return null;

  const sizeStyle = { width: w, height: h };

  if (reduceMotion) {
    return (
      <View pointerEvents="none" style={[styles.lottieWrap, sizeStyle]}>
        <LottieView
          source={source}
          autoPlay={false}
          loop={false}
          progress={0.85}
          resizeMode="contain"
          renderMode="AUTOMATIC"
          style={sizeStyle}
        />
      </View>
    );
  }

  return (
    <View pointerEvents="none" style={[styles.lottieWrap, sizeStyle]}>
      <LottieView
        ref={lottieRef}
        source={source}
        autoPlay={shouldPlay}
        loop={loop}
        speed={speed}
        resizeMode="contain"
        renderMode="AUTOMATIC"
        onAnimationFinish={onAnimationFinish ? () => onAnimationFinish() : undefined}
        style={sizeStyle}
      />
    </View>
  );
}

/**
 * Clean 3D studio showcase with calm ±3px breathing float (no rotating border rings).
 */
function RealisticStudioStage({
  image,
  w,
  h,
  reduceMotion,
  tintRing,
}: {
  image: ImageSourcePropType;
  w: number;
  h: number;
  reduceMotion: boolean;
  tintRing?: string;
}) {
  const breathe = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    breathe.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1900, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 1900, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    );
    return () => cancelAnimation(breathe);
  }, [reduceMotion, breathe]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -breathe.value * 3 },
      { scale: 1 + breathe.value * 0.03 },
    ],
  }));

  const unit = Math.min(w, h);

  return (
    <View style={[styles.stage, { width: w, height: h }]}>
      {tintRing && (
        <View
          pointerEvents="none"
          style={[
            styles.subtleHalo,
            {
              width: unit * 0.72,
              height: unit * 0.72,
              borderRadius: unit * 0.36,
              backgroundColor: tintRing,
            },
          ]}
        />
      )}
      <Reanimated.View style={[{ width: unit * 0.74, height: unit * 0.74 }, iconStyle]}>
        <Image source={image} style={styles.fillImg} resizeMode="contain" />
      </Reanimated.View>
    </View>
  );
}

/**
 * Precision Aviation Telemetry Stage:
 * Sleek Lottie contrail arc + photorealistic commercial jetliner (`cat-flight.png`) calmly gliding.
 */
function FlightTelemetryStage({ w, h, reduceMotion }: { w: number; h: number; reduceMotion: boolean }) {
  const glide = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    glide.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 2400, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 2400, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    );
    return () => cancelAnimation(glide);
  }, [reduceMotion, glide]);

  const jetStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: -6 + glide.value * 12 },
      { translateY: -glide.value * 4 },
    ],
  }));

  const jetDim = Math.min(w, h) * 0.78;

  return (
    <View style={[styles.stage, { width: w, height: h }]}>
      <NativeLottieLayer source={FLIGHT_LOTTIE} w={w} h={h} loop reduceMotion={reduceMotion} speed={0.85} />
      <Reanimated.View style={[{ width: jetDim, height: jetDim }, jetStyle]}>
        <Image source={CATEGORY_3D_ICONS['travel_flight']!} style={styles.fillImg} resizeMode="contain" />
      </Reanimated.View>
    </View>
  );
}

/**
 * Apple Pay / Stripe Style Precision Confirmation Lottie.
 * Pure geometric stroke-trimmed emerald circle + surgical white checkmark (zero cartoon props).
 */
function PrecisionConfirmStage({
  w,
  h,
  loop,
  autoPlay,
  reduceMotion,
  onAnimationFinish,
}: {
  w: number;
  h: number;
  loop: boolean;
  autoPlay: boolean;
  reduceMotion: boolean;
  onAnimationFinish?: () => void;
}) {
  if (Platform.OS === 'web') {
    const dim = Math.min(w, h) * 0.62;
    return (
      <View style={[styles.stage, { width: w, height: h }]}>
        <View
          style={{
            width: dim,
            height: dim,
            borderRadius: dim / 2,
            backgroundColor: '#00B14F',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="checkmark" size={dim * 0.55} color="#FFFFFF" />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.stage, { width: w, height: h }]}>
      <NativeLottieLayer
        source={CONFIRM_LOTTIE}
        w={w}
        h={h}
        loop={loop}
        autoPlay={autoPlay}
        reduceMotion={reduceMotion}
        speed={1}
        onAnimationFinish={onAnimationFinish}
      />
    </View>
  );
}

/**
 * Sleek AI Orb & 4-Point Sparkle Lottie Animation for navbar AI button & Sutra AI hub.
 */
function AiOrbStage({
  w,
  h,
  loop,
  autoPlay,
  reduceMotion,
  speed = 1,
}: {
  w: number;
  h: number;
  loop: boolean;
  autoPlay: boolean;
  reduceMotion: boolean;
  speed?: number;
}) {
  if (Platform.OS === 'web') {
    const dim = Math.min(w, h) * 0.78;
    return (
      <View style={[styles.stage, { width: w, height: h }]}>
        <View
          style={{
            width: dim,
            height: dim,
            borderRadius: dim / 2,
            backgroundColor: '#4F46E5',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="sparkles" size={dim * 0.52} color="#FFFFFF" />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.stage, { width: w, height: h }]}>
      <NativeLottieLayer
        source={AI_ORB_LOTTIE}
        w={w}
        h={h}
        loop={loop}
        autoPlay={autoPlay}
        reduceMotion={reduceMotion}
        speed={speed}
      />
    </View>
  );
}

/**
 * Sleek, non-cartoonish Sutra Lottie & realistic 3D motion component.
 */
export function SutraLottie({
  name,
  size = 96,
  width,
  height,
  loop = true,
  autoPlay = true,
  speed = 1,
  style,
  onAnimationFinish,
}: SutraLottieProps) {
  const [reduceMotion, setReduceMotion] = useState(false);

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

  const w = width ?? size;
  const h = height ?? size;

  return (
    <View accessible={false} style={[{ width: w, height: h }, style]}>
      {name === 'aiOrb' && (
        <AiOrbStage
          w={w}
          h={h}
          loop={loop}
          autoPlay={autoPlay}
          reduceMotion={reduceMotion}
          speed={speed}
        />
      )}
      {name === 'orderConfirmed' && (
        <PrecisionConfirmStage
          w={w}
          h={h}
          loop={loop}
          autoPlay={autoPlay}
          reduceMotion={reduceMotion}
          onAnimationFinish={onAnimationFinish}
        />
      )}
      {name === 'flightArc' && (
        <FlightTelemetryStage w={w} h={h} reduceMotion={reduceMotion} />
      )}
      {name === 'deliveryRider' && (
        <RealisticStudioStage
          image={CATEGORY_3D_ICONS['shopping']!}
          w={w}
          h={h}
          reduceMotion={reduceMotion}
          tintRing="rgba(16, 185, 129, 0.1)"
        />
      )}
      {name === 'cinemaReel' && (
        <RealisticStudioStage
          image={CATEGORY_3D_ICONS['entertainment']!}
          w={w}
          h={h}
          reduceMotion={reduceMotion}
          tintRing="rgba(236, 72, 153, 0.14)"
        />
      )}
      {name === 'ridesAuto' && (
        <RealisticStudioStage
          image={CATEGORY_3D_ICONS['mobility']!}
          w={w}
          h={h}
          reduceMotion={reduceMotion}
          tintRing="rgba(148, 163, 184, 0.14)"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  lottieWrap: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  subtleHalo: {
    position: 'absolute',
  },
  fillImg: {
    width: '100%',
    height: '100%',
  },
});
