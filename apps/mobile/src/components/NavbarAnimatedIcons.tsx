import React, { useEffect, useId, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Reanimated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient as SvgLinearGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg';
import {
  ACCOUNT_ONE_MORPH_TIMING,
  OFFERS_ANIMATION_TIMING,
  OFFERS_SEAL_INNER_R,
  OFFERS_SEAL_LOBES,
  OFFERS_SEAL_OUTER_R,
  buildScallopedSealPath,
  computeOffersShimmerClipSize,
  computeOneBadgeWidth,
  computeOneMiniStickerScale,
  evaluateAccountMorphFrame,
  evaluateOffersAnimationFrame,
} from '../lib/posterGeometry';
import { useReducedMotion } from '../lib/useReducedMotion';
import { SutraOneStickerMark, SutraOneSunburstBg } from './SutraOneArtwork';

/**
 * Clean minimalist Account user silhouette vector icon.
 */
export function AccountVectorIcon({
  focused,
  color,
  size,
}: {
  focused: boolean;
  color: string;
  size: number;
}) {
  const strokeW = focused ? 2.2 : 1.9;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect
        x="3"
        y="3"
        width="18"
        height="18"
        rx="9"
        fill={focused ? color : 'none'}
        fillOpacity={focused ? 0.14 : 0}
        stroke={color}
        strokeWidth={strokeW}
      />
      <Circle
        cx="12"
        cy="9.5"
        r="2.95"
        fill={focused ? color : 'none'}
        stroke={color}
        strokeWidth={strokeW}
      />
      <Path
        d="M7.1 17.95C8.15 15.7 9.95 14.55 12 14.55C14.05 14.55 15.85 15.7 16.9 17.95"
        stroke={color}
        strokeWidth={strokeW}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/**
 * Swiggy-inspired animated Offers discount badge:
 * - Mathematically symmetric 10-lobe scalloped starburst outer seal rotating 360deg smoothly
 * - Upright crisp white "%" symbol with synchronized pop pulse
 * - Glossy diagonal white-gold shimmer sweep strictly clipped inside the scalloped inner radius
 * - Driven by a single normalized Reanimated clock (zero inter-channel phase drift)
 * - Zero drop shadows; respects OS reduced-motion preference.
 */
export function SwiggyOffersAnimatedIcon({
  focused,
  size = 34,
}: {
  focused: boolean;
  size?: number;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const gradId = `offersGrad_${uid}`;
  const reduceMotion = useReducedMotion();

  const sealPath = useMemo(
    () =>
      buildScallopedSealPath(
        16,
        16,
        OFFERS_SEAL_OUTER_R,
        OFFERS_SEAL_INNER_R,
        OFFERS_SEAL_LOBES,
      ),
    [],
  );

  // Single normalized clock [0, 1] drives spin, pulse, and shimmer in exact mathematical lockstep
  const cycleClock = useSharedValue(0);
  const shimmerClipSize = computeOffersShimmerClipSize(size, OFFERS_SEAL_INNER_R);
  const reduceMotionSV = useSharedValue(reduceMotion);
  const shimmerClipSizeSV = useSharedValue(shimmerClipSize);

  useEffect(() => {
    reduceMotionSV.value = reduceMotion;
  }, [reduceMotion, reduceMotionSV]);

  useEffect(() => {
    shimmerClipSizeSV.value = shimmerClipSize;
  }, [shimmerClipSize, shimmerClipSizeSV]);

  useEffect(() => {
    if (reduceMotion) {
      cancelAnimation(cycleClock);
      cycleClock.value = 0;
      return;
    }

    cycleClock.value = 0;
    cycleClock.value = withRepeat(
      withTiming(1, {
        duration: OFFERS_ANIMATION_TIMING.cycleMs,
        easing: Easing.linear,
      }),
      -1,
      false,
    );

    return () => {
      cancelAnimation(cycleClock);
    };
  }, [reduceMotion, cycleClock]);

  const rotatingSealStyle = useAnimatedStyle(() => {
    if (reduceMotionSV.value) {
      return { transform: [{ rotate: '0deg' }] };
    }
    const { rotateDeg } = evaluateOffersAnimationFrame(cycleClock.value);
    return {
      transform: [{ rotate: `${rotateDeg}deg` }],
    };
  });

  const rootPulseStyle = useAnimatedStyle(() => {
    if (reduceMotionSV.value) {
      return { transform: [{ scale: 1 }] };
    }
    const { pulseScale } = evaluateOffersAnimationFrame(cycleClock.value);
    return {
      transform: [{ scale: pulseScale }],
    };
  });

  const shimmerStyle = useAnimatedStyle(() => {
    const clipSize = shimmerClipSizeSV.value;
    if (reduceMotionSV.value) {
      return {
        opacity: 0,
        transform: [{ translateX: -clipSize }, { rotate: '25deg' }],
      };
    }
    const { shimmerNorm, shimmerOpacity } = evaluateOffersAnimationFrame(cycleClock.value);
    const tx = shimmerNorm * clipSize * 1.25;
    return {
      opacity: shimmerOpacity,
      transform: [{ translateX: tx }, { rotate: '25deg' }],
    };
  });

  return (
    <Reanimated.View style={[styles.offersWrap, { width: size, height: size }, rootPulseStyle]}>
      {/* Layer 1: Smoothly rotating scalloped starburst discount seal */}
      <Reanimated.View style={[StyleSheet.absoluteFill, rotatingSealStyle]}>
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Defs>
            <SvgLinearGradient id={gradId} x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <Stop offset="0%" stopColor={focused ? '#FF841F' : '#FF8C38'} />
              <Stop offset="52%" stopColor={focused ? '#F95300' : '#F45D16'} />
              <Stop offset="100%" stopColor={focused ? '#D61F26' : '#E33B2A'} />
            </SvgLinearGradient>
          </Defs>
          <Path d={sealPath} fill={`url(#${gradId})`} />
          <Circle
            cx="16"
            cy="16"
            r="10.4"
            stroke={focused ? 'rgba(255, 255, 255, 0.42)' : 'rgba(255, 255, 255, 0.24)'}
            strokeWidth={focused ? '1.05' : '0.85'}
          />
        </Svg>
      </Reanimated.View>

      {/* Layer 2: Strictly inner-radius-clipped diagonal light shimmer sweeping across the seal */}
      <View
        pointerEvents="none"
        style={[
          styles.offersShimmerMask,
          {
            width: shimmerClipSize,
            height: shimmerClipSize,
            borderRadius: shimmerClipSize / 2,
          },
        ]}
      >
        <Reanimated.View
          style={[
            styles.shimmerBeam,
            {
              width: Math.round(shimmerClipSize * 0.56),
              height: Math.round(shimmerClipSize * 1.9),
            },
            shimmerStyle,
          ]}
        >
          <LinearGradient
            colors={['rgba(255,255,255,0)', 'rgba(255,252,240,0.9)', 'rgba(255,255,255,0)']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Reanimated.View>
      </View>

      {/* Layer 3: Crisp stationary upright "%" glyph */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Line
            x1="11.5"
            y1="20.5"
            x2="20.5"
            y2="11.5"
            stroke="#FFFFFF"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <Circle cx="12.1" cy="12.1" r="2.1" fill="#FFFFFF" />
          <Circle cx="19.9" cy="19.9" r="2.1" fill="#FFFFFF" />
        </Svg>
      </View>
    </Reanimated.View>
  );
}

/**
 * Morphing Account navbar button:
 * - Shows the crimson sunburst "SUTRA one" membership mini-poster with glossy double diagonal
 *   shimmer and subtle pop motion, then smoothly morphs into the clean Account icon, looping calmly.
 * - Uses a single normalized phase clock + separate spring-animated focusBlend so there is zero
 *   inter-loop drift AND zero jarring snap when navigating onto or away from the Account tab.
 * - Zero drop shadows; respects OS reduced-motion preference.
 */
export function AccountOneMorphButton({
  focused,
  iconSize,
  activeColor,
  slotWidth,
  targetBadgeWidth,
  targetBadgeHeight,
}: {
  focused: boolean;
  iconSize: number;
  activeColor: string;
  slotWidth: number;
  targetBadgeWidth: number;
  targetBadgeHeight: number;
}) {
  const reduceMotion = useReducedMotion();
  const badgeWidth = computeOneBadgeWidth(slotWidth, targetBadgeWidth);
  const badgeHeight = Math.max(34, Math.round(targetBadgeHeight));
  const miniStickerScale = computeOneMiniStickerScale(badgeWidth, badgeHeight);

  // Single normalized clock [0, 1] + smooth focus blend [0 = unfocused cycle, 1 = settled Account]
  const cycleClock = useSharedValue(0);
  const focusBlend = useSharedValue(focused || reduceMotion ? 1 : 0);
  const reduceMotionSV = useSharedValue(reduceMotion);
  const badgeWidthSV = useSharedValue(badgeWidth);

  useEffect(() => {
    reduceMotionSV.value = reduceMotion;
  }, [reduceMotion, reduceMotionSV]);

  useEffect(() => {
    badgeWidthSV.value = badgeWidth;
  }, [badgeWidth, badgeWidthSV]);

  // Smooth spring blend whenever focus or reduced-motion preference toggles
  useEffect(() => {
    if (reduceMotion) {
      cancelAnimation(focusBlend);
      focusBlend.value = 1;
      return;
    }

    focusBlend.value = withSpring(focused ? 1 : 0, {
      damping: 22,
      stiffness: 280,
      mass: 0.85,
    });

    return () => {
      cancelAnimation(focusBlend);
    };
  }, [focused, reduceMotion, focusBlend]);

  // Continuous linear single-clock loop while unfocused & motion enabled
  useEffect(() => {
    if (reduceMotion) {
      cancelAnimation(cycleClock);
      cycleClock.value = 0;
      return;
    }
    if (focused) {
      cancelAnimation(cycleClock);
      return;
    }

    // Begin freshly on the "SUTRA one" poster phase (focusBlend smoothly unblends from 1 -> 0)
    cycleClock.value = 0;
    cycleClock.value = withRepeat(
      withTiming(1, {
        duration: ACCOUNT_ONE_MORPH_TIMING.totalCycleMs,
        easing: Easing.linear,
      }),
      -1,
      false,
    );

    return () => {
      cancelAnimation(cycleClock);
    };
  }, [focused, reduceMotion, cycleClock]);

  const onePosterStyle = useAnimatedStyle(() => {
    if (reduceMotionSV.value) {
      return {
        opacity: 0,
        transform: [{ translateY: -4 }, { scale: 0.56 }, { rotate: '-10deg' }],
      };
    }
    const frame = evaluateAccountMorphFrame(cycleClock.value, focusBlend.value);
    return {
      opacity: frame.oneOpacity,
      transform: [
        { translateY: frame.oneTranslateY },
        { scale: frame.oneScale },
        { rotate: `${frame.oneRotateDeg}deg` },
      ],
    };
  });

  const accountIconStyle = useAnimatedStyle(() => {
    if (reduceMotionSV.value) {
      return {
        opacity: 1,
        transform: [{ translateY: 0 }, { scale: 1 }, { rotate: '0deg' }],
      };
    }
    const frame = evaluateAccountMorphFrame(cycleClock.value, focusBlend.value);
    return {
      opacity: frame.accountOpacity,
      transform: [
        { translateY: frame.accountTranslateY },
        { scale: frame.accountScale },
        { rotate: `${frame.accountRotateDeg}deg` },
      ],
    };
  });

  const oneShimmerStyle = useAnimatedStyle(() => {
    const currentBadgeWidth = badgeWidthSV.value;
    if (reduceMotionSV.value) {
      return {
        opacity: 0,
        transform: [{ translateX: -currentBadgeWidth }, { rotate: '22deg' }],
      };
    }
    const frame = evaluateAccountMorphFrame(cycleClock.value, focusBlend.value);
    const tx = frame.shimmerNorm * currentBadgeWidth * 1.2;
    return {
      opacity: frame.shimmerOpacity,
      transform: [{ translateX: tx }, { rotate: '22deg' }],
    };
  });

  return (
    <View style={[styles.morphSlot, { width: badgeWidth, height: badgeHeight }]}>
      {/* Layer A: Crimson Sunburst "SUTRA one" Mini-Poster with Glossy Shimmer */}
      <Reanimated.View
        pointerEvents="none"
        style={[
          styles.oneMiniPoster,
          { width: badgeWidth, height: badgeHeight },
          onePosterStyle,
        ]}
      >
        <SutraOneSunburstBg
          width={badgeWidth}
          height={badgeHeight}
          rayCount={24}
          centerYRatio={0.48}
        />
        <View style={styles.oneMiniCenter}>
          <SutraOneStickerMark variant="mini" scale={miniStickerScale} />
        </View>
        <Reanimated.View
          pointerEvents="none"
          style={[
            styles.shimmerBeam,
            {
              width: Math.round(badgeWidth * 0.44),
              height: Math.round(badgeHeight * 2.1),
            },
            oneShimmerStyle,
          ]}
        >
          <LinearGradient
            colors={['rgba(255,255,255,0)', 'rgba(255,248,232,0.84)', 'rgba(255,255,255,0)']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Reanimated.View>
      </Reanimated.View>

      {/* Layer B: Minimalist Large Account Icon */}
      <Reanimated.View pointerEvents="none" style={[styles.accountLayer, accountIconStyle]}>
        <AccountVectorIcon
          focused={focused}
          color={focused ? activeColor : '#7B8598'}
          size={iconSize}
        />
      </Reanimated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  offersWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  offersShimmerMask: {
    position: 'absolute',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shimmerBeam: {
    position: 'absolute',
  },
  morphSlot: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  oneMiniPoster: {
    position: 'absolute',
    borderRadius: 11,
    overflow: 'hidden',
    borderWidth: 1.35,
    borderColor: 'rgba(255, 245, 236, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  oneMiniCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountLayer: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
