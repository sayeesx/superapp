import React, { useEffect, useRef, useState } from 'react';
import {
  Image,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import type { SectionAdBanner } from '../lib/media';
import { triggerImpactHaptic } from '../lib/haptics';
import { useResponsive } from '../lib/responsive';

const CARD_GAP = 10;

/**
 * Swiggy / Noon style horizontal peek-ahead glossy ad banner carousel.
 * Pure full-bleed studio artwork banners with zero overlaid buttons.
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
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const draggingRef = useRef(false);

  // Peek-ahead width cleanly proportioned across 340dp–440dp+ mobile viewports
  const cardWidth = Math.max(244, Math.min(334, windowWidth - gutter * 2 - 22));
  const cardHeight = Math.round(cardWidth * (410 / 800));
  const snapStep = cardWidth + CARD_GAP;

  useEffect(() => {
    setActiveIndex(0);
    scrollRef.current?.scrollTo({ x: 0, animated: false });
  }, [sectionKey]);

  useEffect(() => {
    if (banners.length <= 1) return;
    const timer = setInterval(() => {
      if (draggingRef.current) return;
      setActiveIndex((prev) => {
        const next = (prev + 1) % banners.length;
        scrollRef.current?.scrollTo({ x: next * snapStep, animated: true });
        return next;
      });
    }, 4400);
    return () => clearInterval(timer);
  }, [banners.length, snapStep, sectionKey]);

  function handleScrollEnd(e: NativeSyntheticEvent<NativeScrollEvent>) {
    draggingRef.current = false;
    const offsetX = e.nativeEvent.contentOffset.x;
    const idx = Math.max(0, Math.min(banners.length - 1, Math.round(offsetX / snapStep)));
    setActiveIndex(idx);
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
          draggingRef.current = true;
        }}
        onMomentumScrollEnd={handleScrollEnd}
        onScrollEndDrag={(e) => {
          const vx = Math.abs(e.nativeEvent.velocity?.x ?? 0);
          if (vx < 0.05) {
            handleScrollEnd(e);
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
              styles.card,
              { width: cardWidth, height: cardHeight },
              pressed && styles.cardPressed,
            ]}
          >
            <Image
              source={banner.image}
              style={styles.bannerImg}
              resizeMode="cover"
            />
          </Pressable>
        ))}
      </ScrollView>

      {banners.length > 1 && (
        <View style={styles.dotsRow}>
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
    gap: CARD_GAP,
  },
  card: {
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.06)',
  },
  cardPressed: {
    opacity: 0.94,
    transform: [{ scale: 0.985 }],
  },
  bannerImg: {
    width: '100%',
    height: '100%',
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
