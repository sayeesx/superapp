import React, { useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Reanimated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, formatInrFromMinor, radii } from '@sutra/design-system';
import { mobileApiRequest } from '../lib/api';
import { FEATURED_KITCHENS, FOOD_CRAVINGS, type RestaurantCardItem } from '../lib/media';
import { useSessionStore } from '../store/session.store';
import { SutraLottie } from '../components/SutraLottie';
import { CoverImage } from '../components/CoverImage';
import { BookingSuccessModal, type TicketPassPayload } from '../components/BookingSuccessModal';
import { useResponsive } from '../lib/responsive';

interface IntentItem {
  categoryCode: string;
  title: string;
  subtitle: string;
  mode: string;
}

const FOOD_FILTERS = ['All', 'Fast Delivery', 'Rating 4.5+', 'Pure Veg', 'Free Delivery'] as const;
const COLLAPSE_DISTANCE = 92;

export function SearchScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { gutter, rs, rf } = useResponsive();
  const { city } = useSessionStore();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<(typeof FOOD_FILTERS)[number]>('All');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<IntentItem[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<TicketPassPayload | null>(null);

  const scrollY = useSharedValue(0);
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollY.value = e.contentOffset.y;
    },
  });

  const headerAnimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, COLLAPSE_DISTANCE * 0.85], [1, 0], Extrapolation.CLAMP),
    transform: [
      { translateY: interpolate(scrollY.value, [0, COLLAPSE_DISTANCE], [0, -22], Extrapolation.CLAMP) },
    ],
  }));

  const safeShieldStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      scrollY.value,
      [COLLAPSE_DISTANCE * 0.65, COLLAPSE_DISTANCE],
      [0, 1],
      Extrapolation.CLAMP,
    ),
  }));

  async function runSearch(customQuery?: string) {
    const q = (customQuery ?? query).trim();
    if (!q) return;
    if (customQuery !== undefined) setQuery(customQuery);
    setLoading(true);
    setErr(null);
    try {
      const data = await mobileApiRequest<{ routedIntents: IntentItem[] }>(
        `/search/global?q=${encodeURIComponent(q)}`,
      );
      setResults(data.routedIntents || []);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Search failed');
    } finally {
      setLoading(false);
    }
  }

  const filteredKitchens = useMemo(() => {
    return FEATURED_KITCHENS.filter((k) => {
      if (filter === 'Pure Veg') return Boolean(k.pureVeg);
      if (filter === 'Rating 4.5+') return Number(k.rating) >= 4.5;
      if (filter === 'Fast Delivery') return k.eta.startsWith('18') || k.eta.startsWith('20');
      if (filter === 'Free Delivery') return k.offer.toUpperCase().includes('FREE');
      return true;
    });
  }, [filter]);

  function openCategoryCode(code: string) {
    router.push({ pathname: '/category/[code]', params: { code } });
  }

  function quickOrderSignatureDish(k: RestaurantCardItem) {
    setConfirmedOrder({
      kind: 'INSTAMART',
      mode: k.mode,
      headline: 'Kitchen Order Placed!',
      subheadline: `${k.signatureDish} from ${k.name}`,
      referenceCode: `FD-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      primaryBadge: k.eta.toUpperCase(),
      amountMinor: k.signaturePriceMinor,
      currency: 'INR',
      fields: [
        { label: 'Kitchen', value: k.name },
        { label: 'Dish', value: k.signatureDish },
        { label: 'ETA', value: k.eta },
        { label: 'Offer', value: k.offer },
      ],
      footerNote: 'Demo food order confirmation • Live partner menu integration pending ONDC F&B.',
    });
  }

  return (
    <View style={styles.root}>
      <StatusBar style="light" />

      <Reanimated.View
        pointerEvents="none"
        style={[styles.safeShield, { height: Math.max(insets.top, 8) }, safeShieldStyle]}
      />

      <Reanimated.ScrollView
        style={styles.screen}
        contentContainerStyle={{ paddingBottom: 34 }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={scrollHandler}
      >
        <LinearGradient
          colors={['#4A1403', '#9A3412', '#EA580C', '#FB923C', '#FED7AA', '#FFF7ED', '#F7F8FA']}
          locations={[0, 0.2, 0.42, 0.62, 0.78, 0.9, 1]}
          style={[
            styles.heroGrad,
            { paddingTop: Math.max(insets.top, 10) + 6, paddingHorizontal: gutter },
          ]}
        >
          <Reanimated.View style={headerAnimStyle}>
            <View style={styles.topRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Go back"
                onPress={() => router.back()}
                style={styles.backBtn}
              >
                <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
              </Pressable>
              <Text style={styles.headerEyebrow}>UNIVERSAL SEARCH &amp; FOOD</Text>
              <View style={{ width: 38 }} />
            </View>
            <View style={styles.headerRow}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.headerTitle, { fontSize: rf(21) }]}>Search in {city}</Text>
                <Text style={[styles.headerSub, { fontSize: rf(12) }]}>
                  Dishes, kitchens, movies, flights &amp; rides
                </Text>
              </View>
              <SutraLottie name="deliveryRider" width={rs(82)} height={rs(64)} loop autoPlay />
            </View>
          </Reanimated.View>

          <View style={styles.searchBox}>
            <Ionicons name="search" size={19} color="#EA580C" />
            <TextInput
              accessibilityLabel="Search restaurants, dishes, or services"
              value={query}
              onChangeText={setQuery}
              onSubmitEditing={() => void runSearch()}
              returnKeyType="search"
              placeholder="Search 'Biryani', 'Avengers', 'Flights'..."
              placeholderTextColor="#8F98A6"
              style={styles.input}
            />
            {query.length > 0 && (
              <Pressable onPress={() => void runSearch()} style={styles.goBtn}>
                <Text style={styles.goBtnText}>{loading ? '...' : 'Search'}</Text>
              </Pressable>
            )}
          </View>
        </LinearGradient>

        <View style={[styles.content, { paddingHorizontal: gutter }]}>
          {err && <Text style={styles.error}>{err}</Text>}

          {loading && (
            <View style={styles.loadingCard}>
              <SutraLottie name="deliveryRider" width={108} height={82} loop autoPlay />
              <Text style={styles.loadingText}>Searching kitchens &amp; services across {city}...</Text>
            </View>
          )}

          {!loading && results.length > 0 && (
            <View style={{ gap: 10 }}>
              <View style={styles.sectionRow}>
                <Text style={styles.sectionTitle}>Instant matches for &quot;{query}&quot;</Text>
                <Pressable onPress={() => setResults([])}>
                  <Text style={styles.clearLink}>Clear</Text>
                </Pressable>
              </View>
              {results.map((item) => (
                <Pressable
                  key={`${item.categoryCode}-${item.title}`}
                  onPress={() => openCategoryCode(item.categoryCode)}
                  style={({ pressed }) => [styles.resultCard, pressed && { opacity: 0.9 }]}
                >
                  <View style={styles.rowBetween}>
                    <Text style={styles.resultTitle}>{item.title}</Text>
                    <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
                  </View>
                  <Text style={styles.resultSub}>{item.subtitle}</Text>
                </Pressable>
              ))}
            </View>
          )}

          <Text style={styles.sectionTitle}>What&apos;s on your mind?</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.fullBleedScroll}
            contentContainerStyle={styles.cravingRow}
          >
            {FOOD_CRAVINGS.map((c) => (
              <Pressable
                key={c.id}
                onPress={() => void runSearch(c.query)}
                style={({ pressed }) => [styles.cravingItem, pressed && { opacity: 0.85 }]}
              >
                <Image source={c.image} style={styles.cravingImg} resizeMode="contain" />
                <Text style={styles.cravingLabel}>{c.name}</Text>
              </Pressable>
            ))}
          </ScrollView>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.fullBleedScroll}
            contentContainerStyle={styles.filterRow}
          >
            {FOOD_FILTERS.map((f) => {
              const active = f === filter;
              return (
                <Pressable
                  key={f}
                  onPress={() => setFilter(f)}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                >
                  <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                    {f}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.sectionRow}>
            <Text style={styles.sectionTitle}>Popular kitchens in {city}</Text>
          </View>

          {filteredKitchens.map((k) => (
            <View key={k.id} style={styles.restaurantCard}>
              <CoverImage
                source={{ uri: k.image }}
                style={styles.restaurantHero}
                imageStyle={{ borderTopLeftRadius: 20, borderTopRightRadius: 20 }}
              >
                <LinearGradient
                  colors={['rgba(0,0,0,0.04)', 'rgba(0,0,0,0.08)', 'rgba(17,20,24,0.82)']}
                  style={[styles.heroOverlay, { justifyContent: 'flex-end' }]}
                >
                  <Text style={styles.offerText}>{k.offer}</Text>
                </LinearGradient>
              </CoverImage>
              <View style={styles.restaurantBody}>
                <View style={styles.rowBetween}>
                  <Text style={styles.restaurantName}>{k.name}</Text>
                  <View style={styles.ratingPill}>
                    <Ionicons name="star" size={11} color="#FFFFFF" />
                    <Text style={styles.ratingVal}>{k.rating}</Text>
                    <Text style={styles.ratingCount}>({k.ratingCount})</Text>
                  </View>
                </View>
                <Text style={styles.restaurantMeta}>
                  {k.eta} • {k.distance} • {k.priceForTwo}
                </Text>
                <Text style={styles.restaurantCuisines}>{k.cuisines}</Text>

                <View style={styles.signatureStrip}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <View
                        style={{
                          width: 13,
                          height: 13,
                          borderRadius: 3,
                          borderWidth: 1.4,
                          borderColor: k.pureVeg ? '#047857' : '#B91C1C',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <View
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: 3,
                            backgroundColor: k.pureVeg ? '#047857' : '#B91C1C',
                          }}
                        />
                      </View>
                      <Text style={styles.sigLabel}>BESTSELLER</Text>
                    </View>
                    <Text style={styles.sigDish} numberOfLines={1}>
                      {k.signatureDish} • {formatInrFromMinor(k.signaturePriceMinor)}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => quickOrderSignatureDish(k)}
                    style={({ pressed }) => [styles.orderBtn, pressed && { opacity: 0.9 }]}
                  >
                    <Text style={styles.orderBtnText}>Quick Order</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ))}
        </View>
      </Reanimated.ScrollView>

      <BookingSuccessModal
        visible={Boolean(confirmedOrder)}
        ticket={confirmedOrder}
        onClose={() => setConfirmedOrder(null)}
        onViewBookings={() => router.push('/(tabs)/bookings')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F7F8FA' },
  safeShield: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 25,
    backgroundColor: 'rgba(255,255,255,0.96)',
  },
  screen: { flex: 1 },
  heroGrad: { paddingHorizontal: 16, paddingBottom: 16, gap: 12 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerEyebrow: { fontSize: 10, fontFamily: 'Manrope_800ExtraBold', color: '#FED7AA', letterSpacing: 0.8 },
  headerTitle: { fontSize: 24, fontFamily: 'Manrope_800ExtraBold', color: '#FFFFFF', letterSpacing: -0.4 },
  headerSub: { fontSize: 12, fontFamily: 'Manrope_500Medium', color: 'rgba(255,255,255,0.82)' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.08)',
    paddingHorizontal: 14,
    minHeight: 48,
    gap: 8,
  },
  input: { flex: 1, fontSize: 14.5, color: '#111418', fontFamily: 'Manrope_500Medium' },
  goBtn: { backgroundColor: '#EA580C', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 7 },
  goBtnText: { color: '#FFFFFF', fontSize: 12, fontFamily: 'Manrope_800ExtraBold' },

  content: { paddingHorizontal: 16, paddingTop: 6, gap: 15 },
  loadingCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E5E8ED',
    padding: 16,
    alignItems: 'center',
    gap: 4,
  },
  loadingText: { fontSize: 12.5, fontFamily: 'Manrope_700Bold', color: '#47505E' },

  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 16.5, fontFamily: 'Manrope_800ExtraBold', color: '#111418' },
  clearLink: { fontSize: 12, fontFamily: 'Manrope_700Bold', color: '#EA580C' },
  demoPill: {
    fontSize: 10,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#8C4E04',
    backgroundColor: '#FEF5E6',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  fullBleedScroll: { marginHorizontal: -16 },
  cravingRow: { gap: 16, paddingHorizontal: 16 },
  cravingItem: { alignItems: 'center', width: 78, gap: 6 },
  cravingImg: { width: 74, height: 74 },
  cravingLabel: { fontSize: 12, fontFamily: 'Manrope_600SemiBold', color: '#374151' },
  filterRow: { gap: 8, paddingHorizontal: 16 },
  filterChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE0E6',
    borderRadius: radii.pill,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  filterChipActive: { backgroundColor: '#111418', borderColor: '#111418' },
  filterChipText: { fontSize: 12, fontFamily: 'Manrope_700Bold', color: '#334155' },
  filterChipTextActive: { color: '#FFFFFF' },

  restaurantCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E5E8ED',
    overflow: 'hidden',
  },
  restaurantHero: { width: '100%', height: 158 },
  heroOverlay: { flex: 1, padding: 12, justifyContent: 'space-between' },
  vegPill: { backgroundColor: '#047857', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 },
  vegPillText: { color: '#FFFFFF', fontSize: 9.5, fontFamily: 'Manrope_800ExtraBold' },
  offerText: { color: '#FFFFFF', fontSize: 13.5, fontFamily: 'Manrope_800ExtraBold', letterSpacing: 0.3 },
  restaurantBody: { padding: 14, gap: 5 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  restaurantName: { fontSize: 16, fontFamily: 'Manrope_800ExtraBold', color: '#111418', flex: 1 },
  ratingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#008E3F',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  ratingVal: { color: '#FFFFFF', fontSize: 11.5, fontFamily: 'Manrope_800ExtraBold' },
  ratingCount: { color: 'rgba(255,255,255,0.85)', fontSize: 10, fontFamily: 'Manrope_600SemiBold' },
  restaurantMeta: { fontSize: 12, fontFamily: 'Manrope_700Bold', color: '#2E3540' },
  restaurantCuisines: { fontSize: 12, color: '#646E7D' },
  signatureStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  sigLabel: { fontSize: 9.5, fontFamily: 'Manrope_800ExtraBold', color: '#EA580C', letterSpacing: 0.6 },
  sigDish: { fontSize: 12.5, fontFamily: 'Manrope_700Bold', color: '#111418' },
  orderBtn: { backgroundColor: '#EA580C', borderRadius: radii.pill, paddingHorizontal: 14, paddingVertical: 8 },
  orderBtnText: { color: '#FFFFFF', fontSize: 12, fontFamily: 'Manrope_800ExtraBold' },
  resultCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E8ED',
    padding: 14,
    gap: 4,
  },
  resultTitle: { fontSize: 15, fontFamily: 'Manrope_800ExtraBold', color: '#111418' },
  resultSub: { fontSize: 12, color: '#646E7D' },
  error: { color: colors.semantic.dangerText, fontSize: 13, fontFamily: 'Manrope_600SemiBold' },
});
