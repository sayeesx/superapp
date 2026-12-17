import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, radii } from '@sutra/design-system';
import { useSessionStore } from '../../src/store/session.store';
import { triggerImpactHaptic, triggerSelectionHaptic } from '../../src/lib/haptics';

type OfferCategory = 'All' | 'Flights' | 'Movies' | 'Food' | 'Instamart' | 'Hotels' | 'Rides';

interface OfferItem {
  id: string;
  category: Exclude<OfferCategory, 'All'>;
  categoryCode: string;
  code: string;
  badge: string;
  title: string;
  subtitle: string;
  validUntil: string;
  accentBg: string;
  accentText: string;
  iconName: keyof typeof MaterialCommunityIcons.glyphMap;
}

const OFFER_FILTERS: OfferCategory[] = [
  'All',
  'Flights',
  'Movies',
  'Food',
  'Instamart',
  'Hotels',
  'Rides',
];

const OFFERS_CATALOG: OfferItem[] = [
  {
    id: 'sutrafly',
    category: 'Flights',
    categoryCode: 'travel_flight',
    code: 'SUTRAFLY',
    badge: 'FLAT ₹350 OFF',
    title: 'Domestic Flight Instant Saver',
    subtitle: 'Valid on IndiGo, Air India, Akasa Air, Air India Express & SpiceJet demo bookings.',
    validUntil: 'Valid till 31 Dec 2026',
    accentBg: '#EFF6FF',
    accentText: '#1D4ED8',
    iconName: 'airplane',
  },
  {
    id: 'dunesday',
    category: 'Movies',
    categoryCode: 'entertainment',
    code: 'DECIMAX150',
    badge: '₹150 OFF IMAX',
    title: 'December Blockbuster IMAX Pass',
    subtitle: 'Save ₹150 on 2+ tickets for Avengers: Doomsday, Dune: Part Three, Mayan & Athimanoharam.',
    validUntil: 'Valid till 31 Dec 2026',
    accentBg: '#FDF2F8',
    accentText: '#BE185D',
    iconName: 'movie-open-outline',
  },
  {
    id: 'malabar120',
    category: 'Food',
    categoryCode: 'food',
    code: 'MALABAR120',
    badge: '₹120 OFF FOOD',
    title: 'Top Kitchens Festive Feast',
    subtitle: 'Flat ₹120 off on orders above ₹299 from Malabar Spice Kitchen, Ghee Roast & more.',
    validUntil: 'No min item count',
    accentBg: '#FFF7ED',
    accentText: '#C2410C',
    iconName: 'silverware-fork-knife',
  },
  {
    id: 'insta8',
    category: 'Instamart',
    categoryCode: 'shopping',
    code: 'INSTAFREE',
    badge: 'FREE DELIVERY',
    title: 'Zero Delivery Fee on 8-Min Basket',
    subtitle: 'Complimentary express delivery on fresh produce, milk, coffee & bakery essentials.',
    validUntil: 'On baskets ₹199+',
    accentBg: '#ECFDF5',
    accentText: '#047857',
    iconName: 'basket-outline',
  },
  {
    id: 'stay15',
    category: 'Hotels',
    categoryCode: 'travel_hotel',
    code: 'STAYDEC15',
    badge: '15% OFF STAYS',
    title: 'Holiday Weekend Stays & Resorts',
    subtitle: 'Save up to ₹1,200 on GST-verified boutique stays with free cancellation.',
    validUntil: 'Valid till 31 Dec 2026',
    accentBg: '#F5F3FF',
    accentText: '#6D28D9',
    iconName: 'bed-king-outline',
  },
  {
    id: 'autosaver',
    category: 'Rides',
    categoryCode: 'mobility',
    code: 'ONDCZERO',
    badge: 'ZERO SURGE',
    title: 'Upfront Airport Cabs & ONDC Autos',
    subtitle: 'Guaranteed upfront fare with zero peak surge on airport drops & city rides.',
    validUntil: 'Valid daily in all cities',
    accentBg: '#F1F5F9',
    accentText: '#0F172A',
    iconName: 'car-hatchback',
  },
];

const OFFERS_GRADIENT = [
  '#4A1403',
  '#782008',
  '#B2340C',
  '#DC581C',
  '#EE844E',
  '#F5AE87',
  '#F9D2BC',
  '#FBEADF',
  '#F5F6F8',
] as const;

const GRADIENT_STOPS = [0, 0.14, 0.28, 0.43, 0.58, 0.72, 0.84, 0.93, 1] as const;

export default function MobileOffersScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { city } = useSessionStore();
  const [selectedCat, setSelectedCat] = useState<OfferCategory>('All');
  const [appliedCodes, setAppliedCodes] = useState<Record<string, boolean>>({});
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const scrollY = useSharedValue(0);
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollY.value = e.contentOffset.y;
    },
  });

  const headerStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, 76], [1, 0], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(scrollY.value, [0, 76], [0, -14], Extrapolation.CLAMP) }],
  }));

  const filteredOffers = useMemo(() => {
    if (selectedCat === 'All') return OFFERS_CATALOG;
    return OFFERS_CATALOG.filter((o) => o.category === selectedCat);
  }, [selectedCat]);

  function toggleApplyCode(offer: OfferItem) {
    triggerImpactHaptic('light');
    const nextVal = !appliedCodes[offer.code];
    setAppliedCodes((prev) => ({ ...prev, [offer.code]: nextVal }));
    setToastMsg(
      nextVal
        ? `Code ${offer.code} saved for ${offer.category} (Demo promo)`
        : `Removed code ${offer.code}`,
    );
  }

  function openOfferCategory(categoryCode: string) {
    triggerSelectionHaptic();
    router.push({ pathname: '/category/[code]', params: { code: categoryCode } });
  }

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <Reanimated.ScrollView
        style={styles.screen}
        contentContainerStyle={{ paddingBottom: 34 }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={scrollHandler}
      >
        <View style={styles.overscrollCap} />

        {/* Seamless 9-Stop Warm Coral-Orange Gradient Blending Into #F5F6F8 */}
        <LinearGradient
          colors={OFFERS_GRADIENT}
          locations={GRADIENT_STOPS}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[styles.heroGrad, { paddingTop: Math.max(insets.top, 12) + 8 }]}
        >
          <Reanimated.View style={[styles.headerInner, headerStyle]}>
            <Text style={styles.eyebrow}>OFFERS &amp; COUPONS • {city.toUpperCase()}</Text>
            <Text style={styles.heroTitle}>Deals &amp; Cashback</Text>
            <Text style={styles.heroSub}>
              Verified promo codes across flights, December IMAX movies, food &amp; express baskets
            </Text>
          </Reanimated.View>

          {/* Highlight Banner Inside Smooth Gradient */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Explore Sutra Flight Saver Offer"
            onPress={() => openOfferCategory('travel_flight')}
            style={({ pressed }) => [styles.featuredDealCard, pressed && { opacity: 0.94 }]}
          >
            <View style={styles.featuredLeft}>
              <Text style={styles.featuredEyebrow}>DOMESTIC FLIGHTS</Text>
              <Text style={styles.featuredTitle}>Flat ₹350 off Domestic Flights</Text>
              <Text style={styles.featuredSub}>
                Use code SUTRAFLY on IndiGo, Air India &amp; Akasa Air
              </Text>
            </View>
            <View style={styles.featuredArrow}>
              <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
            </View>
          </Pressable>
        </LinearGradient>

        <View style={styles.content}>
          {toastMsg && (
            <View style={styles.toastBanner}>
              <Ionicons name="checkmark-circle" size={16} color="#047857" />
              <Text style={styles.toastText}>{toastMsg}</Text>
              <Pressable onPress={() => setToastMsg(null)} accessibilityLabel="Dismiss message">
                <Ionicons name="close" size={16} color="#047857" />
              </Pressable>
            </View>
          )}

          {/* Category Filter Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.fullBleed}
            contentContainerStyle={styles.filterRow}
          >
            {OFFER_FILTERS.map((cat) => {
              const active = cat === selectedCat;
              return (
                <Pressable
                  key={cat}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    triggerSelectionHaptic();
                    setSelectedCat(cat);
                  }}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                >
                  <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                    {cat}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Coupon Cards (Flat, Zero Shadows) */}
          {filteredOffers.map((offer) => {
            const isApplied = Boolean(appliedCodes[offer.code]);
            return (
              <View key={offer.id} style={styles.offerCard}>
                <View style={styles.offerTop}>
                  <View style={styles.offerIconBox}>
                    <MaterialCommunityIcons
                      name={offer.iconName}
                      size={21}
                      color="#1E293B"
                    />
                  </View>
                  <View style={{ flex: 1, gap: 3 }}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.offerBadgeText}>{offer.badge}</Text>
                      <Text style={styles.validText}>{offer.validUntil}</Text>
                    </View>
                    <Text style={styles.offerTitle}>{offer.title}</Text>
                    <Text style={styles.offerSub}>{offer.subtitle}</Text>
                  </View>
                </View>

                <View style={styles.dashedDivider} />

                <View style={styles.offerFooter}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Apply promo code ${offer.code}`}
                    onPress={() => toggleApplyCode(offer)}
                    style={[styles.codePill, isApplied && styles.codePillApplied]}
                  >
                    <Ionicons
                      name={isApplied ? 'checkmark-circle' : 'pricetag-outline'}
                      size={13}
                      color={isApplied ? '#047857' : '#334155'}
                    />
                    <Text style={[styles.codeText, isApplied && styles.codeTextApplied]}>
                      {isApplied ? `${offer.code} • SAVED` : offer.code}
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Use ${offer.code} on ${offer.category}`}
                    onPress={() => openOfferCategory(offer.categoryCode)}
                    style={({ pressed }) => [styles.useOfferBtn, pressed && { opacity: 0.88 }]}
                  >
                    <Text style={styles.useOfferText}>Use Offer →</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      </Reanimated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.neutral[50] },
  screen: { flex: 1 },
  overscrollCap: {
    position: 'absolute',
    top: -420,
    left: 0,
    right: 0,
    height: 424,
    backgroundColor: '#4A1403',
  },
  heroGrad: { paddingHorizontal: 16, paddingBottom: 18, gap: 14 },
  headerInner: { gap: 4 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  eyebrow: { color: '#FED7AA', fontSize: 10, fontFamily: 'Manrope_800ExtraBold', letterSpacing: 1 },
  heroTitle: { color: '#FFFFFF', fontSize: 25, fontFamily: 'Manrope_800ExtraBold', letterSpacing: -0.4 },
  heroSub: { color: 'rgba(255,255,255,0.86)', fontSize: 12.5, fontFamily: 'Manrope_500Medium', marginTop: 2 },

  featuredDealCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#111418',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    padding: 15,
  },
  featuredLeft: { flex: 1, gap: 3 },
  featuredEyebrow: { color: '#FED7AA', fontSize: 9.5, fontFamily: 'Manrope_800ExtraBold', letterSpacing: 0.8 },
  featuredTitle: { color: '#FFFFFF', fontSize: 15.5, fontFamily: 'Manrope_800ExtraBold' },
  featuredSub: { color: '#CBD5E1', fontSize: 11.5, fontFamily: 'Manrope_500Medium' },
  featuredArrow: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  content: { paddingHorizontal: 16, gap: 13 },
  fullBleed: { marginHorizontal: -16 },
  filterRow: { paddingHorizontal: 16, gap: 8 },
  filterChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE0E6',
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  filterChipActive: { backgroundColor: '#111418', borderColor: '#111418' },
  filterChipText: { fontSize: 12, fontFamily: 'Manrope_700Bold', color: '#334155' },
  filterChipTextActive: { color: '#FFFFFF' },

  toastBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  toastText: { flex: 1, fontSize: 12, fontFamily: 'Manrope_700Bold', color: '#047857' },

  offerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E5E8ED',
    padding: 14,
    gap: 11,
  },
  offerTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
  offerIconBox: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: '#F4F5F7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  offerBadgeText: { fontSize: 10.5, fontFamily: 'Manrope_800ExtraBold', color: '#C2410C', letterSpacing: 0.4 },
  validText: { fontSize: 10.5, fontFamily: 'Manrope_500Medium', color: '#64748B' },
  offerTitle: { fontSize: 14.5, fontFamily: 'Manrope_800ExtraBold', color: '#111418' },
  offerSub: { fontSize: 12, fontFamily: 'Manrope_500Medium', color: '#475569', lineHeight: 17 },

  dashedDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    borderStyle: 'dashed',
  },
  offerFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  codePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderStyle: 'dashed',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  codePillApplied: {
    backgroundColor: '#ECFDF5',
    borderColor: '#34D399',
    borderStyle: 'solid',
  },
  codeText: { fontSize: 11.5, fontFamily: 'Manrope_800ExtraBold', color: '#1E293B', letterSpacing: 0.4 },
  codeTextApplied: { color: '#047857' },
  useOfferBtn: {
    backgroundColor: '#111418',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  useOfferText: { color: '#FFFFFF', fontSize: 12, fontFamily: 'Manrope_800ExtraBold' },
});
