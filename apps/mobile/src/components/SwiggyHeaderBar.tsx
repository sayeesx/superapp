import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  type ImageSourcePropType,
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Reanimated, {
  Easing,
  Extrapolation,
  FadeIn,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CATEGORY_3D_ICONS } from '../lib/media';
import { useTypewriter } from '../lib/useTypewriter';
import { triggerSelectionHaptic } from '../lib/haptics';
import { useResponsive } from '../lib/responsive';

export interface TopCategoryTab {
  key: 'food' | 'shopping' | 'mobility' | 'entertainment';
  label: string;
  eta: string;
  image: ImageSourcePropType;
  headerBg: string;
  activeTabBg: string;
  gradientColors: readonly [
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
  ];
  accentTint: string;
  accentText: string;
  searchPrefix: string;
  searchWords: string[];
}

export const DEFAULT_SEARCH_WORDS = [
  'cab',
  'biryani',
  'Avengers: Doomsday',
  'COK to BLR flight',
  'Athimanoharam',
  'hotels',
  'groceries',
];

export const TOP_HEADER_TABS: TopCategoryTab[] = [
  {
    key: 'food',
    label: 'Food',
    eta: '25 mins',
    image: CATEGORY_3D_ICONS['food']!,
    headerBg: '#4A1403',
    activeTabBg: '#E65100',
    gradientColors: [
      '#E65100',
      '#F2661A',
      '#FA8A48',
      '#FDB37E',
      '#FED6B5',
      '#FEEBDA',
      '#FFF5EC',
      '#FFFBF7',
      '#FFFFFF',
    ],
    accentTint: '#FFF3EB',
    accentText: '#C2410C',
    searchPrefix: "Search for '",
    searchWords: ['biryani', 'masala dosa', 'shawarma', 'noodles', 'ice cream'],
  },
  {
    key: 'shopping',
    label: 'Instamart',
    eta: '8 mins',
    image: CATEGORY_3D_ICONS['shopping']!,
    headerBg: '#042E1D',
    activeTabBg: '#0D8D5C',
    gradientColors: [
      '#0D8D5C',
      '#18A36E',
      '#3FC290',
      '#82DBB8',
      '#B9EED9',
      '#DCF8EC',
      '#EFFCF6',
      '#F8FEFB',
      '#FFFFFF',
    ],
    accentTint: '#ECFDF5',
    accentText: '#047857',
    searchPrefix: "Search for '",
    searchWords: ['milk & bread', 'fresh mangoes', 'filter coffee', 'snacks', 'eggs'],
  },
  {
    key: 'mobility',
    label: 'Rides',
    eta: '3 mins',
    image: CATEGORY_3D_ICONS['mobility']!,
    headerBg: '#0F172A',
    activeTabBg: '#1E293B',
    gradientColors: [
      '#1E293B',
      '#334155',
      '#5B6B82',
      '#94A3B8',
      '#CBD5E1',
      '#E2E8F0',
      '#F1F5F9',
      '#F8FAFC',
      '#FFFFFF',
    ],
    accentTint: '#F1F5F9',
    accentText: '#1E293B',
    searchPrefix: 'Where to? ',
    searchWords: ['Cochin Airport', 'LuLu Mall', 'Infopark', 'Ernakulam South'],
  },
  {
    key: 'entertainment',
    label: 'Movies',
    eta: 'Tonight',
    image: CATEGORY_3D_ICONS['entertainment']!,
    headerBg: '#3B0726',
    activeTabBg: '#B81D6B',
    gradientColors: [
      '#B81D6B',
      '#D33484',
      '#EA63A6',
      '#F599C7',
      '#FBC8E2',
      '#FDE3F0',
      '#FEF1F8',
      '#FFF8FB',
      '#FFFFFF',
    ],
    accentTint: '#FDF2F8',
    accentText: '#9D174D',
    searchPrefix: "Search for '",
    searchWords: ['Avengers: Doomsday', 'Mayan: Chapter 1', 'Dune: Part Three', 'Athimanoharam'],
  },
];

const HEADER_BG_STOPS = TOP_HEADER_TABS.map((t) => t.headerBg);
const ACTIVE_TAB_BG_STOPS = TOP_HEADER_TABS.map((t) => t.activeTabBg);
const TAB_INDEX_INPUT = [0, 1, 2, 3];

export const GRADIENT_LOCATIONS = [0, 0.12, 0.25, 0.4, 0.56, 0.72, 0.84, 0.94, 1] as const;
export const HEADER_BODY_HEIGHT = 142;

const FOLDER_TAB_HEIGHT = 72;
const FOLDER_TOP_RADIUS = 18;
const FILLET_SIZE = 13;
const BOTTOM_BRIDGE_HEIGHT = 3;
const KAPPA = 0.55228475;

/**
 * Critically damped spring progress value (ζ ≈ 1.02) synchronizing the 2026 Swiggy sliding
 * folder tab, header color morph, and cross-fading gradient below with zero overshoot wiggle.
 */
export function useAnimatedTabProgress(activeTabKey: TopCategoryTab['key']) {
  const targetIndex = Math.max(
    0,
    TOP_HEADER_TABS.findIndex((t) => t.key === activeTabKey),
  );
  const tabProgress = useSharedValue(targetIndex);

  useEffect(() => {
    tabProgress.value = withSpring(targetIndex, {
      damping: 28,
      stiffness: 220,
      mass: 0.85,
    });
  }, [targetIndex, tabProgress]);

  return tabProgress;
}

function MorphingFolderTab({
  tab,
  index,
  tabProgress,
  active,
  onPress,
}: {
  tab: TopCategoryTab;
  index: number;
  tabProgress: SharedValue<number>;
  active: boolean;
  onPress: () => void;
}) {
  const pressScale = useSharedValue(1);

  const iconAnimStyle = useAnimatedStyle(() => {
    const dist = Math.abs(tabProgress.value - index);
    const focus = Math.max(0, 1 - dist);
    const scale = interpolate(focus, [0, 1], [0.85, 1.09], Extrapolation.CLAMP);
    const translateY = interpolate(focus, [0, 1], [3, -2], Extrapolation.CLAMP);
    const delta = tabProgress.value - index;
    const rotate = interpolate(delta, [-0.6, 0, 0.6], [3, 0, -3], Extrapolation.CLAMP);
    const opacity = interpolate(focus, [0, 1], [0.82, 1], Extrapolation.CLAMP);
    return {
      opacity,
      transform: [{ translateY }, { scale: scale * pressScale.value }, { rotate: `${rotate}deg` }],
    };
  });

  const labelAnimStyle = useAnimatedStyle(() => {
    const dist = Math.abs(tabProgress.value - index);
    const focus = Math.max(0, 1 - dist);
    const opacity = interpolate(focus, [0, 1], [0.72, 1], Extrapolation.CLAMP);
    const scale = interpolate(focus, [0, 1], [0.96, 1.02], Extrapolation.CLAMP);
    return {
      opacity,
      transform: [{ scale }],
    };
  });

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={tab.label}
      onPress={() => {
        triggerSelectionHaptic();
        onPress();
      }}
      onPressIn={() => {
        pressScale.value = withSpring(0.95, { damping: 24, stiffness: 300 });
      }}
      onPressOut={() => {
        pressScale.value = withSpring(1, { damping: 22, stiffness: 260 });
      }}
      style={styles.tabSlot}
    >
      <Reanimated.View style={[styles.iconContainer, iconAnimStyle]}>
        <Image source={tab.image} style={styles.tabImg} resizeMode="contain" />
      </Reanimated.View>

      <Reanimated.Text
        style={[styles.tabLabel, active && styles.tabLabelBold, labelAnimStyle]}
        numberOfLines={1}
      >
        {tab.label}
      </Reanimated.Text>
    </Pressable>
  );
}

/**
 * Builds ONE continuous closed SVG path for the active curved folder tab using exact cubic Bézier
 * quarter-circles (C with KAPPA = 0.55228475) rather than elliptical arcs (A):
 * convex top-left/top-right corners + solid body + concave bottom-left/bottom-right fillets + bottom apron.
 * Eliminates Android Skia / react-native-svg elliptical-arc endpoint rounding artifacts at fractional DPRs
 * (2.625, 2.75, 3.5), while keeping every coordinate strictly inside [0, svgWidth] x [0, svgHeight].
 */
export function buildUnifiedFolderTabPath(slotWidth: number): string {
  const safeSlotWidth = Number.isFinite(slotWidth) ? Math.max(0, slotWidth) : 0;
  const f = FILLET_SIZE;
  const h = FOLDER_TAB_HEIGHT;
  const a = BOTTOM_BRIDGE_HEIGHT;
  const w = Number((safeSlotWidth + 2 * f).toFixed(3));
  const effectiveSlotWidth = Math.max(0, w - 2 * f);
  const r = Math.max(0, Math.min(FOLDER_TOP_RADIUS, effectiveSlotWidth / 2 - 2));
  const kf = f * KAPPA;
  const kr = r * KAPPA;

  const clampX = (v: number) => Math.max(0, Math.min(w, v)).toFixed(3);
  const clampY = (v: number) => Math.max(0, Math.min(h + a, v)).toFixed(3);

  const x0 = clampX(0);
  const xF = clampX(f);
  const xW = clampX(w);
  const xRightWall = clampX(w - f);

  const yBottom = clampY(h + a);
  const yBase = clampY(h);
  const yFilletTop = clampY(h - f);
  const yTop = clampY(0);
  const yTopArcEnd = clampY(r);

  // Bottom-left concave fillet: (0, h) -> (f, h - f), circle center (0, h - f)
  const blCp1X = clampX(kf);
  const blCp2Y = clampY(h - f + kf);

  // Top-left convex corner: (f, r) -> (f + r, 0), circle center (f + r, r)
  const tlCp1Y = clampY(r - kr);
  const tlCp2X = clampX(f + r - kr);
  const tlEndX = clampX(f + r);

  // Top-right convex corner: (w - f - r, 0) -> (w - f, r), circle center (w - f - r, r)
  const trStartX = clampX(w - f - r);
  const trCp1X = clampX(w - f - r + kr);
  const trCp2Y = clampY(r - kr);

  // Bottom-right concave fillet: (w - f, h - f) -> (w, h), circle center (w, h - f)
  const brCp1Y = clampY(h - f + kf);
  const brCp2X = clampX(w - kf);

  return [
    `M ${x0} ${yBottom}`,
    `L ${x0} ${yBase}`,
    `C ${blCp1X} ${yBase} ${xF} ${blCp2Y} ${xF} ${yFilletTop}`,
    `L ${xF} ${yTopArcEnd}`,
    `C ${xF} ${tlCp1Y} ${tlCp2X} ${yTop} ${tlEndX} ${yTop}`,
    `L ${trStartX} ${yTop}`,
    `C ${trCp1X} ${yTop} ${xRightWall} ${trCp2Y} ${xRightWall} ${yTopArcEnd}`,
    `L ${xRightWall} ${yFilletTop}`,
    `C ${xRightWall} ${brCp1Y} ${brCp2X} ${yBase} ${xW} ${yBase}`,
    `L ${xW} ${yBottom}`,
    'Z',
  ].join(' ');
}

function FolderTabColorLayer({
  fill,
  index,
  pathD,
  svgWidth,
  svgHeight,
  tabProgress,
}: {
  fill: string;
  index: number;
  pathD: string;
  svgWidth: number;
  svgHeight: number;
  tabProgress: SharedValue<number>;
}) {
  const maxIdx = TOP_HEADER_TABS.length - 1;
  const layerStyle = useAnimatedStyle(() => {
    const p = Math.max(0, Math.min(maxIdx, tabProgress.value));
    if (p <= index - 1 || p >= index + 0.9995) {
      return { opacity: 0 };
    }
    if (p < index) {
      return { opacity: p - (index - 1) };
    }
    return { opacity: 1 };
  });

  return (
    <Reanimated.View pointerEvents="none" style={[StyleSheet.absoluteFill, layerStyle]}>
      <Svg width={svgWidth} height={svgHeight} viewBox={`0 0 ${svgWidth} ${svgHeight}`}>
        <Path d={pathD} fill={fill} />
      </Svg>
    </Reanimated.View>
  );
}

/**
 * Single-path unified curved folder tab with 100% opaque bottom-left & bottom-right concave fillets.
 * Uses active-pair opacity gating so ONLY the active color layer draws at rest (zero anti-aliasing
 * fringe from lower layers) while remaining 100% opaque across every transition frame.
 */
function UnifiedSlidingFolderTab({
  slotWidth,
  tabProgress,
}: {
  slotWidth: number;
  tabProgress: SharedValue<number>;
}) {
  const safeSlotWidth = Number.isFinite(slotWidth) ? Math.max(0, slotWidth) : 0;
  const svgWidth = Number((safeSlotWidth + 2 * FILLET_SIZE).toFixed(3));
  const svgHeight = FOLDER_TAB_HEIGHT + BOTTOM_BRIDGE_HEIGHT;
  const pathD = useMemo(() => buildUnifiedFolderTabPath(safeSlotWidth), [safeSlotWidth]);
  const slotWidthSV = useSharedValue(safeSlotWidth);

  useEffect(() => {
    slotWidthSV.value = safeSlotWidth;
  }, [safeSlotWidth, slotWidthSV]);

  const slideStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tabProgress.value * slotWidthSV.value }],
  }));

  return (
    <Reanimated.View
      pointerEvents="none"
      style={[
        styles.slidingFolderShell,
        { width: svgWidth, height: svgHeight },
        slideStyle,
      ]}
    >
      {TOP_HEADER_TABS.map((tab, idx) => (
        <FolderTabColorLayer
          key={`folder-${tab.key}`}
          fill={tab.activeTabBg}
          index={idx}
          pathD={pathD}
          svgWidth={svgWidth}
          svgHeight={svgHeight}
          tabProgress={tabProgress}
        />
      ))}
    </Reanimated.View>
  );
}

/**
 * 2026 Swiggy-Style Curved Folder Header:
 * - Bottom of ALL category buttons is permanently welded flush to the search bar container top (zero gap on scroll up/down!)
 * - Only the top ETA/address row softly fades on scroll down; tabsRow never lifts off the bottom seam
 * - Calm, zero-wiggle ETA fade transition
 */
export function SwiggyHeaderBar({
  activeTabKey,
  tabProgress,
  onSelectTab,
  userName,
  city,
  area,
  onPressLocation,
  onPressProfile,
  scrollY,
}: {
  activeTabKey: TopCategoryTab['key'];
  tabProgress: SharedValue<number>;
  onSelectTab: (tabKey: TopCategoryTab['key']) => void;
  userName?: string;
  city: string;
  area: string;
  onPressLocation: () => void;
  onPressProfile: () => void;
  scrollY: SharedValue<number>;
}) {
  const insets = useSafeAreaInsets();
  const { width: windowWidth, gutter, rs, rf } = useResponsive();
  const [measuredRowWidth, setMeasuredRowWidth] = useState(0);
  const currentTab = TOP_HEADER_TABS.find((t) => t.key === activeTabKey) || TOP_HEADER_TABS[1]!;

  function handleTabsLayout(e: LayoutChangeEvent) {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - measuredRowWidth) > 0.5) {
      setMeasuredRowWidth(w);
    }
  }

  const rowWidth = measuredRowWidth > 0 ? measuredRowWidth : Math.max(0, windowWidth - 2 * FILLET_SIZE);
  const slotWidth = rowWidth > 0 ? rowWidth / TOP_HEADER_TABS.length : 0;

  const headerBgAnimStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(tabProgress.value, TAB_INDEX_INPUT, HEADER_BG_STOPS),
  }));

  const bottomBridgeAnimStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(tabProgress.value, TAB_INDEX_INPUT, ACTIVE_TAB_BG_STOPS),
  }));

  // Only fade top ETA/Location row smoothly on scroll down — NEVER translateY the tabsRow away from search bar!
  const topRowAnimStyle = useAnimatedStyle(() => {
    const opacity = interpolate(
      scrollY.value,
      [0, HEADER_BODY_HEIGHT * 0.55],
      [1, 0],
      Extrapolation.CLAMP,
    );
    const translateY = interpolate(
      scrollY.value,
      [0, HEADER_BODY_HEIGHT * 0.55],
      [0, -14],
      Extrapolation.CLAMP,
    );
    return {
      opacity,
      transform: [{ translateY }],
    };
  });

  return (
    <Reanimated.View
      style={[
        styles.wrapper,
        { paddingTop: Math.max(insets.top, 10) + 4 },
        headerBgAnimStyle,
      ]}
    >
      {/* Top Row: Calm, zero-wiggle ETA + Location + Flat Profile Circle */}
      <Reanimated.View style={[styles.topRow, { paddingHorizontal: gutter + 3 }, topRowAnimStyle]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Switch location, currently ${city}, ${area}`}
          onPress={() => {
            triggerSelectionHaptic();
            onPressLocation();
          }}
          style={styles.leftCol}
        >
          <View style={styles.etaLine}>
            <Reanimated.Text
              key={currentTab.eta}
              entering={FadeIn.duration(180).easing(Easing.out(Easing.cubic))}
              style={[styles.etaHeadline, { fontSize: rf(20) }]}
              numberOfLines={1}
            >
              {currentTab.eta}
            </Reanimated.Text>
          </View>
          <View style={styles.addressRow}>
            <Text style={[styles.toBold, { fontSize: rf(11.5) }]} numberOfLines={1}>
              To {userName ? userName.split(' ')[0] : 'You'}:{' '}
              <Text style={styles.addressRegular}>
                {area}, {city}
              </Text>
            </Text>
            <Ionicons name="chevron-down" size={13} color="rgba(255,255,255,0.9)" />
          </View>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open account"
          onPress={onPressProfile}
          style={({ pressed }) => [
            styles.profileCircle,
            { width: rs(34), height: rs(34), borderRadius: rs(17) },
            pressed && { opacity: 0.85 },
          ]}
        >
          <Ionicons name="person" size={rs(16)} color="#374151" />
        </Pressable>
      </Reanimated.View>

      {/* Attached Curved Folder Tabs — Zero Top Line, Non-Clipped 100% Solid Unified SVG Fillets */}
      <View style={styles.tabsOuter}>
        {/* Full-width 3dp active-color bottom weld so zero dark seam can ever appear above search bar */}
        <Reanimated.View
          pointerEvents="none"
          style={[styles.bottomBridgeStrip, bottomBridgeAnimStyle]}
        />

        {slotWidth > 0 && (
          <UnifiedSlidingFolderTab slotWidth={slotWidth} tabProgress={tabProgress} />
        )}

        <View style={styles.tabsRow} onLayout={handleTabsLayout}>
          {TOP_HEADER_TABS.map((tab, idx) => (
            <MorphingFolderTab
              key={tab.key}
              tab={tab}
              index={idx}
              tabProgress={tabProgress}
              active={tab.key === activeTabKey}
              onPress={() => onSelectTab(tab.key)}
            />
          ))}
        </View>
      </View>
    </Reanimated.View>
  );
}

function CrossFadeGradientLayer({
  tab,
  index,
  tabProgress,
}: {
  tab: TopCategoryTab;
  index: number;
  tabProgress: SharedValue<number>;
}) {
  const maxIdx = TOP_HEADER_TABS.length - 1;
  const layerStyle = useAnimatedStyle(() => {
    const p = Math.max(0, Math.min(maxIdx, tabProgress.value));
    if (p <= index - 1 || p >= index + 0.9995) {
      return { opacity: 0 };
    }
    if (p < index) {
      return { opacity: p - (index - 1) };
    }
    return { opacity: 1 };
  });

  return (
    <Reanimated.View pointerEvents="none" style={[StyleSheet.absoluteFill, layerStyle]}>
      <LinearGradient
        colors={tab.gradientColors}
        locations={GRADIENT_LOCATIONS}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
    </Reanimated.View>
  );
}

/**
 * Seamless Cross-Fading 9-Stop Gradient Hero connected flush under SwiggyHeaderBar.
 */
export function SwiggySeamlessGradientHero({
  activeTabKey,
  tabProgress,
  hasUserSelectedTab,
  city,
  area,
  onPressSearch,
  onPressVoice,
  onPressRides,
  children,
}: {
  activeTabKey: TopCategoryTab['key'];
  tabProgress: SharedValue<number>;
  hasUserSelectedTab: boolean;
  city: string;
  area: string;
  onPressSearch: () => void;
  onPressVoice?: () => void;
  onPressRides: () => void;
  children: React.ReactNode;
}) {
  const { gutter, rs, rf } = useResponsive();
  const currentTab = TOP_HEADER_TABS.find((t) => t.key === activeTabKey) || TOP_HEADER_TABS[1]!;
  const activeWords = hasUserSelectedTab ? currentTab.searchWords : DEFAULT_SEARCH_WORDS;
  const typedWord = useTypewriter(activeWords);

  const singleLinePlaceholder =
    currentTab.key === 'mobility'
      ? `${currentTab.searchPrefix}${typedWord}`
      : hasUserSelectedTab
        ? `${currentTab.searchPrefix}${typedWord}'`
        : `Search for ${typedWord}`;

  return (
    <View style={styles.seamlessGradientWrap}>
      {TOP_HEADER_TABS.map((tab, idx) => (
        <CrossFadeGradientLayer
          key={tab.key}
          tab={tab}
          index={idx}
          tabProgress={tabProgress}
        />
      ))}

      <View style={[styles.searchContainer, { paddingHorizontal: gutter }]}>
        {currentTab.key === 'mobility' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Enter pickup and dropoff for ride"
            onPress={onPressRides}
            style={({ pressed }) => [styles.ridesSearchCard, pressed && { opacity: 0.96 }]}
          >
            <View style={styles.ridesRow}>
              <View style={styles.pickupDot} />
              <Text style={[styles.ridesFromText, { fontSize: rf(12) }]} numberOfLines={1}>
                From: {area}, {city}
              </Text>
            </View>
            <View style={styles.ridesDivider} />
            <View style={styles.ridesRow}>
              <View style={styles.dropoffSq} />
              <Text style={[styles.ridesToText, { fontSize: rf(12.5) }]} numberOfLines={1}>
                {singleLinePlaceholder}
                <Text style={styles.cursor}>|</Text>
              </Text>
              <View style={styles.goArrow}>
                <Ionicons name="arrow-forward" size={13} color="#FFFFFF" />
              </View>
            </View>
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Search services"
            onPress={onPressSearch}
            style={({ pressed }) => [
              styles.searchPill,
              { height: rs(44) },
              pressed && { opacity: 0.96 },
            ]}
          >
            <Ionicons name="search" size={rs(17)} color={currentTab.activeTabBg} />
            <Text style={[styles.searchPlaceholder, { fontSize: rf(13) }]} numberOfLines={1} ellipsizeMode="tail">
              {singleLinePlaceholder}
              <Text style={styles.cursor}>|</Text>
            </Text>
            <View style={styles.searchDivider} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Voice search with Sutra AI"
              hitSlop={10}
              onPress={(e) => {
                e.stopPropagation();
                triggerSelectionHaptic();
                if (onPressVoice) {
                  onPressVoice();
                } else {
                  onPressSearch();
                }
              }}
            >
              <Ionicons name="mic-outline" size={rs(18)} color="#4B5563" />
            </Pressable>
          </Pressable>
        )}
      </View>

      <View style={[styles.gradientChildren, { paddingHorizontal: gutter }]}>{children}</View>
    </View>
  );
}

/**
 * Clean flat floating search bar (no drop shadows, crisp hairline border) revealing on upward scroll.
 */
export function FloatingRevealSearchBar({
  revealProgress,
  statusBgProgress,
  city,
  activeTabKey,
  onPressSearch,
  onPressLocation,
  onScrollToTop,
}: {
  revealProgress: SharedValue<number>;
  statusBgProgress: SharedValue<number>;
  city: string;
  activeTabKey: TopCategoryTab['key'];
  onPressSearch: () => void;
  onPressLocation: () => void;
  onScrollToTop: () => void;
}) {
  const insets = useSafeAreaInsets();
  const currentTab = TOP_HEADER_TABS.find((t) => t.key === activeTabKey) || TOP_HEADER_TABS[1]!;

  const safeShieldStyle = useAnimatedStyle(() => ({
    opacity: statusBgProgress.value,
  }));

  const pillBarStyle = useAnimatedStyle(() => {
    const translateY = interpolate(revealProgress.value, [0, 1], [-68, 0], Extrapolation.CLAMP);
    return {
      opacity: revealProgress.value,
      transform: [{ translateY }],
    };
  });

  return (
    <View pointerEvents="box-none" style={styles.floatingOverlayRoot}>
      <Reanimated.View
        pointerEvents="none"
        style={[
          styles.safeAreaShield,
          { height: Math.max(insets.top, 8) },
          safeShieldStyle,
        ]}
      />

      <Reanimated.View
        pointerEvents="box-none"
        style={[
          styles.floatingPillWrap,
          { top: Math.max(insets.top, 10) + 6 },
          pillBarStyle,
        ]}
      >
        <View style={styles.floatingPill}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Current city ${city}, tap to switch`}
            onPress={() => {
              triggerSelectionHaptic();
              onPressLocation();
            }}
            style={styles.floatingCityBtn}
          >
            <Ionicons name="location" size={14} color={currentTab.activeTabBg} />
            <Text style={styles.floatingCityText} numberOfLines={1}>
              {city}
            </Text>
          </Pressable>
          <View style={styles.floatingSep} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quick search"
            onPress={onPressSearch}
            style={styles.floatingSearchTap}
          >
            <Ionicons name="search" size={15} color="#646E7D" />
            <Text style={styles.floatingSearchText} numberOfLines={1}>
              Search food, movies, flights...
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Scroll to top"
            onPress={onScrollToTop}
            style={[styles.topJumpBtn, { backgroundColor: currentTab.accentTint }]}
          >
            <Ionicons name="arrow-up" size={14} color={currentTab.accentText} />
          </Pressable>
        </View>
      </Reanimated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: 0,
    paddingBottom: 0,
    zIndex: 5,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
    paddingHorizontal: 20,
  },
  leftCol: {
    flex: 1,
    gap: 2,
  },
  etaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 30,
  },
  etaHeadline: {
    fontSize: 22,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#FFFFFF',
    letterSpacing: -0.4,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  toBold: {
    fontSize: 12,
    fontFamily: 'Manrope_700Bold',
    color: '#FFFFFF',
    flexShrink: 1,
  },
  addressRegular: {
    fontFamily: 'Manrope_400Regular',
    color: 'rgba(255,255,255,0.82)',
  },
  profileCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabsOuter: {
    width: '100%',
    height: FOLDER_TAB_HEIGHT + BOTTOM_BRIDGE_HEIGHT,
    position: 'relative',
  },
  bottomBridgeStrip: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: BOTTOM_BRIDGE_HEIGHT,
    zIndex: 1,
  },
  slidingFolderShell: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 2,
  },
  tabsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginHorizontal: FILLET_SIZE,
    height: FOLDER_TAB_HEIGHT,
    position: 'relative',
    zIndex: 3,
  },
  tabSlot: {
    flex: 1,
    height: FOLDER_TAB_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 6,
    position: 'relative',
  },
  iconContainer: {
    width: 38,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabImg: {
    width: 35,
    height: 35,
  },
  tabLabel: {
    fontSize: 10.5,
    fontFamily: 'Manrope_600SemiBold',
    color: '#FFFFFF',
    letterSpacing: -0.1,
    marginTop: 2,
  },
  tabLabelBold: {
    fontFamily: 'Manrope_800ExtraBold',
  },
  seamlessGradientWrap: {
    marginTop: -2,
    paddingTop: 12,
    paddingBottom: 14,
    position: 'relative',
    backgroundColor: '#FFFFFF',
    zIndex: 2,
  },
  searchContainer: {
    paddingHorizontal: 14,
    marginBottom: 14,
    zIndex: 2,
  },
  gradientChildren: {
    paddingHorizontal: 16,
    zIndex: 2,
  },
  searchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.08)',
    paddingHorizontal: 14,
    height: 46,
    gap: 10,
  },
  searchPlaceholder: {
    flex: 1,
    fontSize: 13.5,
    fontFamily: 'Manrope_500Medium',
    color: '#4B5563',
  },
  searchDivider: {
    width: 1,
    height: 18,
    backgroundColor: '#E5E7EB',
  },
  cursor: {
    color: '#9CA3AF',
    fontFamily: 'Manrope_400Regular',
  },
  ridesSearchCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.08)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  ridesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pickupDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#0D8D5C',
  },
  dropoffSq: {
    width: 8,
    height: 8,
    backgroundColor: '#111418',
  },
  ridesDivider: {
    height: 1,
    backgroundColor: '#ECEEF2',
    marginLeft: 18,
  },
  ridesFromText: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: 'Manrope_600SemiBold',
    color: '#111418',
  },
  ridesToText: {
    flex: 1,
    fontSize: 13,
    fontFamily: 'Manrope_500Medium',
    color: '#4B5563',
  },
  goArrow: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#111418',
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingOverlayRoot: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 40,
  },
  safeAreaShield: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.98)',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(15, 23, 42, 0.08)',
  },
  floatingPillWrap: {
    position: 'absolute',
    left: 14,
    right: 14,
  },
  floatingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 99,
    borderWidth: 1,
    borderColor: '#DCE0E6',
    paddingLeft: 12,
    paddingRight: 6,
    height: 44,
    gap: 8,
  },
  floatingCityBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: 96,
  },
  floatingCityText: {
    fontSize: 12,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#111418',
  },
  floatingSep: {
    width: 1,
    height: 18,
    backgroundColor: '#E5E8ED',
  },
  floatingSearchTap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  floatingSearchText: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: 'Manrope_500Medium',
    color: '#646E7D',
  },
  topJumpBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
