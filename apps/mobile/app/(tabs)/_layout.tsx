import React, { useEffect, useState } from 'react';
import { type LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import Reanimated, {
  Extrapolation,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@sutra/design-system';
import { LivingMuseCharacter } from '../../src/components/LivingMuseCharacter';
import { triggerSelectionHaptic } from '../../src/lib/haptics';
import { useResponsive } from '../../src/lib/responsive';

type CustomTabBarProps = Parameters<
  NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>
>[0];

const TAB_PILL_COLORS = ['#F1F5F9', '#FFF1EB', '#EEF2FF', '#F1F5F9', '#ECFDF5'];
const TAB_ACCENT_COLORS = ['#111418', '#C2410C', '#4F46E5', '#0F172A', '#0D8D5C'];
const TAB_INDICES = [0, 1, 2, 3, 4];

const TAB_META: Record<
  string,
  {
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    iconFocused: keyof typeof Ionicons.glyphMap;
    isAi?: boolean;
  }
> = {
  index: { label: 'Home', icon: 'home-outline', iconFocused: 'home' },
  offers: { label: 'Offers', icon: 'pricetag-outline', iconFocused: 'pricetag' },
  ai: { label: 'AI', icon: 'sparkles-outline', iconFocused: 'sparkles', isAi: true },
  bookings: { label: 'Activity', icon: 'receipt-outline', iconFocused: 'receipt' },
  profile: { label: 'Account', icon: 'person-circle-outline', iconFocused: 'person-circle' },
};

function AnimatedNavTabButton({
  routeName,
  index,
  focused,
  activeProgress,
  iconSize,
  aiSize,
  labelFontSize,
  onPress,
  onLongPress,
}: {
  routeName: string;
  index: number;
  focused: boolean;
  activeProgress: SharedValue<number>;
  iconSize: number;
  aiSize: number;
  labelFontSize: number;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const pressScale = useSharedValue(1);
  const meta = TAB_META[routeName] || {
    label: routeName,
    icon: 'ellipse-outline' as const,
    iconFocused: 'ellipse' as const,
  };
  const activeColor = TAB_ACCENT_COLORS[index] || '#111418';

  const iconMotionStyle = useAnimatedStyle(() => {
    const dist = Math.abs(activeProgress.value - index);
    const focus = Math.max(0, 1 - dist);
    const scale = interpolate(focus, [0, 1], [0.94, 1.08], Extrapolation.CLAMP);
    const translateY = interpolate(focus, [0, 1], [1, -1.5], Extrapolation.CLAMP);
    return {
      transform: [{ translateY }, { scale: scale * pressScale.value }],
    };
  });

  const labelMotionStyle = useAnimatedStyle(() => {
    const dist = Math.abs(activeProgress.value - index);
    const focus = Math.max(0, 1 - dist);
    const opacity = interpolate(focus, [0, 1], [0.7, 1], Extrapolation.CLAMP);
    return { opacity };
  });

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={meta.label}
      onPress={() => {
        triggerSelectionHaptic();
        onPress();
      }}
      onLongPress={onLongPress}
      onPressIn={() => {
        pressScale.value = withSpring(0.88, { damping: 20, stiffness: 360 });
      }}
      onPressOut={() => {
        pressScale.value = withSpring(1, { damping: 18, stiffness: 280 });
      }}
      style={styles.tabBtn}
    >
      <Reanimated.View style={[styles.iconWrap, iconMotionStyle]}>
        {meta.isAi ? (
          <LivingMuseCharacter size={aiSize} variant="navbar" focused={focused} />
        ) : (
          <Ionicons
            name={focused ? meta.iconFocused : meta.icon}
            size={iconSize}
            color={focused ? activeColor : '#8892A2'}
          />
        )}
      </Reanimated.View>
      <Reanimated.Text
        numberOfLines={1}
        style={[
          styles.tabLabel,
          { fontSize: labelFontSize, color: focused ? activeColor : '#8892A2' },
          focused && styles.tabLabelFocused,
          labelMotionStyle,
        ]}
      >
        {meta.label}
      </Reanimated.Text>
    </Pressable>
  );
}

function AnimatedTabBar({ state, emitter, navigateToTab }: CustomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { width, rs, rf } = useResponsive();
  const [barWidth, setBarWidth] = useState(0);
  const bottomInset = Math.max(insets.bottom, 10);

  const activeProgress = useSharedValue(state.index);

  useEffect(() => {
    activeProgress.value = withSpring(state.index, {
      damping: 22,
      stiffness: 230,
      mass: 0.78,
    });
  }, [state.index, activeProgress]);

  const count = Math.max(1, state.routes.length);
  const effectiveWidth = barWidth > 0 ? barWidth : Math.max(280, width - 16);
  const slotWidth = effectiveWidth / count;
  const pillInsetX = 5;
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
    const dotWidth = 22;
    return {
      transform: [
        { translateX: activeProgress.value * slotWidthSV.value + (slotWidthSV.value - dotWidth) / 2 },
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
        {/* Smooth Spring-Gliding Top Indicator Accent */}
        <Reanimated.View pointerEvents="none" style={[styles.topAccentBar, topDotAnimStyle]} />

        {/* Smooth Spring-Gliding Soft Active Pill */}
        <Reanimated.View
          pointerEvents="none"
          style={[
            styles.slidingPill,
            { width: pillWidth, height: rs(48) },
            pillAnimStyle,
          ]}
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
              iconSize={rs(21)}
              aiSize={rs(34)}
              labelFontSize={rf(10.5)}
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
      <Tabs.Screen name="bookings" options={{ title: 'Activity' }} />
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
    width: 22,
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
    gap: 2,
    zIndex: 1,
    overflow: 'visible',
  },
  iconWrap: {
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  tabLabel: {
    fontFamily: 'Manrope_600SemiBold',
    lineHeight: 13,
    includeFontPadding: false,
  },
  tabLabelFocused: {
    fontFamily: 'Manrope_800ExtraBold',
  },
});
