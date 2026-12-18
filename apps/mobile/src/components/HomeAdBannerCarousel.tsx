import React, { useEffect, useRef, useState } from 'react';
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import type { SectionAdBanner } from '../lib/media';
import { triggerImpactHaptic } from '../lib/haptics';
import {
  BANNER_CARD_GAP,
  computeActiveBannerIndex,
  computeBannerCardDimensions,
} from '../lib/posterGeometry';
import { useReducedMotion } from '../lib/useReducedMotion';
import { useResponsive } from '../lib/responsive';
import { EditorialPosterCard } from './EditorialPosterCard';

/**
 * Horizontal peek-ahead editorial poster banner carousel.
 * Renders crisp flat graphic posters + isolated real product cutouts
 * with zero drop shadows, zero AI-slop stock images, and zero overlaid buttons.
 */
export function HomeAdBannerCarousel({
  sectionKey,
  banners,
  onPressBanner,
}: {
  sectionKey: string;
  banners: SectionAdBanner[];
  onPressBanner: (banner: SectionAdBanner) => void;
}) {
  const { width: windowWidth, gutter } = useResponsive();
  const reduceMotion = useReducedMotion();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [dwellNonce, setDwellNonce] = useState(0);
  const activeIndexRef = useRef(0);
  const draggingRef = useRef(false);
  const dragFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { cardWidth, cardHeight, snapStep } = computeBannerCardDimensions(windowWidth, gutter);

  function clearDragFallback() {
    if (dragFallbackTimerRef.current !== null) {
      clearTimeout(dragFallbackTimerRef.current);
      dragFallbackTimerRef.current = null;
    }
  }

  useEffect(() => {
    return () => {
      clearDragFallback();
    };
  }, []);

  useEffect(() => {
    clearDragFallback();
    draggingRef.current = false;
    activeIndexRef.current = 0;
    setActiveIndex(0);
    setDwellNonce((n) => n + 1);
    scrollRef.current?.scrollTo({ x: 0, animated: false });
  }, [sectionKey, banners.length]);

  useEffect(() => {
    if (activeIndexRef.current > 0) {
      scrollRef.current?.scrollTo({ x: activeIndexRef.current * snapStep, animated: false });
    }
  }, [snapStep]);

  useEffect(() => {
    if (banners.length <= 1 || reduceMotion) return;
    const timer = setTimeout(() => {
      if (draggingRef.current) return;
      const next = (activeIndexRef.current + 1) % banners.length;
      activeIndexRef.current = next;
      setActiveIndex(next);
      scrollRef.current?.scrollTo({ x: next * snapStep, animated: true });
    }, 4600);
    return () => clearTimeout(timer);
  }, [activeIndex, dwellNonce, banners.length, snapStep, sectionKey, reduceMotion]);

  if (banners.length === 0) {
    return null;
  }

  function settleScroll(offsetX: number, contentWidth?: number, viewportWidth?: number) {
    clearDragFallback();
    draggingRef.current = false;
    const idx = computeActiveBannerIndex(
      offsetX,
      snapStep,
      banners.length,
      contentWidth,
      viewportWidth,
    );
    activeIndexRef.current = idx;
    setActiveIndex(idx);
    setDwellNonce((n) => n + 1);
  }

  function handleMomentumScrollEnd(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    settleScroll(contentOffset.x, contentSize.width, layoutMeasurement.width);
  }

  return (
    <View style={[styles.wrap, { marginHorizontal: -gutter }]}>
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={snapStep}
        snapToAlignment="start"
        disableIntervalMomentum
        onScrollBeginDrag={() => {
          clearDragFallback();
          draggingRef.current = true;
        }}
        onMomentumScrollBegin={() => {
          clearDragFallback();
        }}
        onMomentumScrollEnd={handleMomentumScrollEnd}
        onScrollEndDrag={(e) => {
          const { contentOffset, contentSize, layoutMeasurement, velocity } = e.nativeEvent;
          const offsetX = contentOffset.x;
          const contentW = contentSize.width;
          const viewportW = layoutMeasurement.width;
          const vx = Math.abs(velocity?.x ?? 0);
          if (vx < 0.05) {
            settleScroll(offsetX, contentW, viewportW);
          } else {
            clearDragFallback();
            dragFallbackTimerRef.current = setTimeout(() => {
              settleScroll(offsetX, contentW, viewportW);
            }, 180);
          }
        }}
        contentContainerStyle={[styles.scrollContent, { paddingHorizontal: gutter }]}
      >
        {banners.map((banner) => (
          <Pressable
            key={banner.id}
            accessibilityRole="button"
            accessibilityLabel={banner.label}
            onPress={() => {
              triggerImpactHaptic('light');
              onPressBanner(banner);
            }}
            style={({ pressed }) => [
              styles.cardTouch,
              { width: cardWidth, height: cardHeight },
              pressed && styles.cardPressed,
            ]}
          >
            <EditorialPosterCard banner={banner} width={cardWidth} height={cardHeight} />
          </Pressable>
        ))}
      </ScrollView>

      {banners.length > 1 && (
        <View style={styles.dotsRow} accessible={false}>
          {banners.map((b, idx) => (
            <View
              key={b.id}
              style={[styles.dot, idx === activeIndex && styles.dotActive]}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 8,
  },
  scrollContent: {
    gap: BANNER_CARD_GAP,
  },
  cardTouch: {
    borderRadius: 18,
    overflow: 'hidden',
  },
  cardPressed: {
    opacity: 0.94,
    transform: [{ scale: 0.985 }],
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#CBD5E1',
  },
  dotActive: {
    width: 16,
    backgroundColor: '#111418',
  },
});
