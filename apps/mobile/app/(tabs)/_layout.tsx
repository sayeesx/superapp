import React, { useEffect, useState } from 'react';
import { type LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import Reanimated, {
  Extrapolation,
  cancelAnimation,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Line, Path } from 'react-native-svg';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@sutra/design-system';
import { LivingMuseCharacter } from '../../src/components/LivingMuseCharacter';
import {
  AccountOneMorphButton,
  SwiggyOffersAnimatedIcon,
} from '../../src/components/NavbarAnimatedIcons';
import { triggerSelectionHaptic } from '../../src/lib/haptics';
import { useReducedMotion } from '../../src/lib/useReducedMotion';
import { useResponsive } from '../../src/lib/responsive';

type CustomTabBarProps = Parameters<
  NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>
>[0];

const TAB_PILL_COLORS = ['#F1F5F9', '#FFF1EB', '#EEF2FF', '#F1F5F9', '#ECFDF5'];
const TAB_ACCENT_COLORS = ['#0F172A', '#D9480F', '#4F46E5', '#1E293B', '#0D8D5C'];
const TAB_INDICES = [0, 1, 2, 3, 4];

const TAB_ACCESSIBILITY_LABELS: Record<string, string> = {
  index: 'Home',
  offers: 'Offers',
  ai: 'Sutra AI',
  bookings: 'Passes',
  profile: 'Account and Sutra One membership',
};

/**
 * Minimalist oversized vector icons for Home and Passes navbar tabs.
 * (Offers uses SwiggyOffersAnimatedIcon, AI uses LivingMuseCharacter, Account uses AccountOneMorphButton.)
 */
function AestheticNavIcon({
  routeName,
  focused,
  color,
  size,
}: {
  routeName: string;
  focused: boolean;
  color: string;
  size: number;
}) {
  const strokeW = focused ? 2.15 : 1.85;

  if (routeName === 'index') {
    // Sculpted modern rounded house with smooth curved portal
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path
          d="M3.5 10.6L11.15 4.25C11.64 3.84 12.36 3.84 12.85 4.25L20.5 10.6C20.82 10.87 21 11.26 21 11.68V18.8C21 19.9 20.1 20.8 19 20.8H14.8V15.4C14.8 14.3 13.9 13.4 12.8 13.4H11.2C10.1 13.4 9.2 14.3 9.2 15.4V20.8H5C3.9 20.8 3 19.9 3 18.8V11.68C3 11.26 3.18 10.87 3.5 10.6Z"
          fill={focused ? color : 'none'}
          stroke={color}
          strokeWidth={strokeW}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    );
  }

  // Sleek boarding pass / notched digital ticket icon (Passes)
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 7.5C4 6.12 5.12 5 6.5 5H17.5C18.88 5 20 6.12 20 7.5V9.8C18.9 10.05 18.1 10.95 18.1 12C18.1 13.05 18.9 13.95 20 14.2V16.5C20 17.88 18.88 19 17.5 19H6.5C5.12 19 4 17.88 4 16.5V14.2C5.1 13.95 5.9 13.05 5.9 12C5.9 10.95 5.1 10.05 4 9.8V7.5Z"
        fill={focused ? color : 'none'}
        fillOpacity={focused ? 0.14 : 0}
        stroke={color}
        strokeWidth={strokeW}
        strokeLinejoin="round"
      />
      <Line
        x1="9.2"
        y1="9.8"
        x2="14.8"
        y2="9.8"
        stroke={color}
        strokeWidth={strokeW}
        strokeLinecap="round"
      />
      <Line
        x1="9.2"
        y1="14.2"
        x2="13.2"
        y2="14.2"
        stroke={color}
        strokeWidth={strokeW}
        strokeLinecap="round"
      />
    </Svg>
  );
}

function AnimatedNavTabButton({
  routeName,
  index,
  focused,
  activeProgress,
  slotWidth,
  iconSize,
  offersSize,
  aiSize,
  oneBadgeWidth,
  oneBadgeHeight,
  reduceMotion,
  onPress,
  onLongPress,
}: {
  routeName: string;
  index: number;
  focused: boolean;
  activeProgress: SharedValue<number>;
  slotWidth: number;
  iconSize: number;
  offersSize: number;
  aiSize: number;
  oneBadgeWidth: number;
  oneBadgeHeight: number;
  reduceMotion: boolean;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const pressScale = useSharedValue(1);
  const a11yLabel = TAB_ACCESSIBILITY_LABELS[routeName] || routeName;
  const activeColor = TAB_ACCENT_COLORS[index] || '#0F172A';

  useEffect(() => {
    if (reduceMotion) {
      cancelAnimation(pressScale);
      pressScale.value = 1;
    }
    return () => {
      cancelAnimation(pressScale);
    };
  }, [reduceMotion, pressScale]);

  const iconMotionStyle = useAnimatedStyle(() => {
    const dist = Math.abs(activeProgress.value - index);
    const focus = Math.max(0, 1 - dist);
    const scale = interpolate(focus, [0, 1], [0.96, 1.07], Extrapolation.CLAMP);
    const translateY = interpolate(focus, [0, 1], [0.5, -1], Extrapolation.CLAMP);
    return {
      transform: [{ translateY }, { scale: scale * pressScale.value }],
    };
  });

  function renderIcon() {
    if (routeName === 'ai') {
      return <LivingMuseCharacter size={aiSize} variant="navbar" focused={focused} />;
    }
    if (routeName === 'offers') {
      return <SwiggyOffersAnimatedIcon focused={focused} size={offersSize} />;
    }
    if (routeName === 'profile') {
      return (
        <AccountOneMorphButton
          focused={focused}
          iconSize={iconSize}
          activeColor={activeColor}
          slotWidth={slotWidth}
          targetBadgeWidth={oneBadgeWidth}
          targetBadgeHeight={oneBadgeHeight}
        />
      );
    }
    return (
      <AestheticNavIcon
        routeName={routeName}
        focused={focused}
        color={focused ? activeColor : '#7B8598'}
        size={iconSize}
      />
    );
  }

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={a11yLabel}
      onPress={() => {
        triggerSelectionHaptic();
        onPress();
      }}
      onLongPress={onLongPress}
      onPressIn={() => {
        if (!reduceMotion) {
          pressScale.value = withSpring(0.88, { damping: 20, stiffness: 380 });
        }
      }}
      onPressOut={() => {
        if (!reduceMotion) {
          pressScale.value = withSpring(1, { damping: 18, stiffness: 300 });
        } else {
          pressScale.value = 1;
        }
      }}
      style={styles.tabBtn}
    >
      <Reanimated.View style={[styles.iconWrap, iconMotionStyle]}>{renderIcon()}</Reanimated.View>
    </Pressable>
  );
}

function AnimatedTabBar({ state, emitter, navigateToTab }: CustomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { width, rs } = useResponsive();
  const reduceMotion = useReducedMotion();
  const [barWidth, setBarWidth] = useState(0);
  const bottomInset = Math.max(insets.bottom, 10);

  const activeProgress = useSharedValue(state.index);

  useEffect(() => {
    if (reduceMotion) {
      cancelAnimation(activeProgress);
      activeProgress.value = state.index;
      return;
    }

    activeProgress.value = withSpring(state.index, {
      damping: 26,
      stiffness: 300,
      mass: 0.65,
    });

    return () => {
      cancelAnimation(activeProgress);
    };
  }, [state.index, reduceMotion, activeProgress]);

  const count = Math.max(1, state.routes.length);
  const effectiveWidth = barWidth > 0 ? barWidth : Math.max(280, width - 16);
  const slotWidth = effectiveWidth / count;
  const pillInsetX = 6;
  const pillWidth = Math.max(40, slotWidth - pillInsetX * 2);

  const slotWidthSV = useSharedValue(slotWidth);
  useEffect(() => {
    slotWidthSV.value = slotWidth;
  }, [slotWidth, slotWidthSV]);

  const pillAnimStyle = useAnimatedStyle(() => {
    const clamped = Math.max(0, Math.min(TAB_INDICES.length - 1, activeProgress.value));
    return {
      transform: [{ translateX: activeProgress.value * slotWidthSV.value + pillInsetX }],
      backgroundColor: interpolateColor(clamped, TAB_INDICES, TAB_PILL_COLORS),
    };
  });

  const topDotAnimStyle = useAnimatedStyle(() => {
    const clamped = Math.max(0, Math.min(TAB_INDICES.length - 1, activeProgress.value));
    const dotWidth = 24;
    return {
      transform: [
        {
          translateX: activeProgress.value * slotWidthSV.value + (slotWidthSV.value - dotWidth) / 2,
        },
      ],
      backgroundColor: interpolateColor(clamped, TAB_INDICES, TAB_ACCENT_COLORS),
    };
  });

  function handleLayout(e: LayoutChangeEvent) {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - barWidth) > 0.5) {
      setBarWidth(w);
    }
  }

  return (
    <View style={[styles.barOuter, { paddingBottom: bottomInset }]}>
      <View style={[styles.barTrack, { height: rs(58) }]} onLayout={handleLayout}>
        <Reanimated.View pointerEvents="none" style={[styles.topAccentBar, topDotAnimStyle]} />

        <Reanimated.View
          pointerEvents="none"
          style={[styles.slidingPill, { width: pillWidth, height: rs(48) }, pillAnimStyle]}
        />

        {state.routes.map((route, idx) => {
          const isFocused = state.index === idx;
          return (
            <AnimatedNavTabButton
              key={route.key}
              routeName={route.name}
              index={idx}
              focused={isFocused}
              activeProgress={activeProgress}
              slotWidth={slotWidth}
              iconSize={rs(29)}
              offersSize={rs(34)}
              aiSize={rs(44)}
              oneBadgeWidth={rs(58)}
              oneBadgeHeight={rs(40)}
              reduceMotion={reduceMotion}
              onPress={() => {
                const event = emitter.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!isFocused && !event.defaultPrevented) {
                  navigateToTab(route.key);
                }
              }}
              onLongPress={() => {
                emitter.emit({
                  type: 'tabLongPress',
                  target: route.key,
                });
              }}
            />
          );
        })}
      </View>
    </View>
  );
}

export default function TabLayout() {
  const { rf } = useResponsive();

  return (
    <Tabs
      tabBar={(props) => <AnimatedTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        animation: 'none',
        headerStyle: {
          backgroundColor: '#FFFFFF',
          shadowColor: 'transparent',
          elevation: 0,
        },
        headerTintColor: colors.neutral[900],
        headerTitleStyle: { fontFamily: 'Manrope_800ExtraBold', fontSize: rf(16) },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="offers" options={{ title: 'Offers' }} />
      <Tabs.Screen name="ai" options={{ title: 'AI' }} />
      <Tabs.Screen name="bookings" options={{ title: 'Passes' }} />
      <Tabs.Screen name="profile" options={{ title: 'Account' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  barOuter: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#ECEEF3',
    paddingHorizontal: 8,
    paddingTop: 5,
    overflow: 'visible',
  },
  barTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
    overflow: 'visible',
  },
  topAccentBar: {
    position: 'absolute',
    top: -6,
    left: 0,
    width: 24,
    height: 2.5,
    borderRadius: 2,
    zIndex: 2,
  },
  slidingPill: {
    position: 'absolute',
    left: 0,
    borderRadius: 15,
    zIndex: 0,
  },
  tabBtn: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
    overflow: 'visible',
  },
  iconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
});
