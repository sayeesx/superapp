import React, { useRef, useState } from 'react';
import {
  Image,
  ImageBackground,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Reanimated, {
  Easing,
  interpolateColor,
  runOnJS,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { formatInrFromMinor, spacing } from '@sutra/design-system';
import { MOBILE_API_BASE, mobileApiRequest } from '../../src/lib/api';
import {
  CATEGORY_3D_ICONS,
  FEATURED_KITCHENS,
  FEATURED_MOVIES,
  FOOD_CRAVINGS,
  getAirlineTailAsset,
} from '../../src/lib/media';
import { useSessionStore } from '../../src/store/session.store';
import { PrimaryButton } from '../../src/components/MobilePrimitives';
import {
  FloatingRevealSearchBar,
  HEADER_BODY_HEIGHT,
  SwiggyHeaderBar,
  SwiggySeamlessGradientHero,
  TOP_HEADER_TABS,
  useAnimatedTabProgress,
  type TopCategoryTab,
} from '../../src/components/SwiggyHeaderBar';
import { SutraLottie, type SutraLottieName } from '../../src/components/SutraLottie';
import { triggerImpactHaptic } from '../../src/lib/haptics';

interface HomeData {
  environmentMode: string;
  categories: Array<{ code: string; name: string; description: string; primaryMode: string }>;
}

const CITY_THEMES: Record<
  string,
  {
    area: string;
    airportCode: string;
    tagline: string;
    accentBg: string;
    accentText: string;
    landmarks: Array<{
      id: string;
      name: string;
      sub: string;
      icon: keyof typeof MaterialCommunityIcons.glyphMap;
    }>;
  }
> = {
  Kochi: {
    area: 'MG Road, Ernakulam',
    airportCode: 'COK',
    tagline: 'Water Metro • Airport Cabs • Malabar Kitchens',
    accentBg: '#E6FAF0',
    accentText: '#007032',
    landmarks: [
      { id: 'cok', name: 'Cochin International Airport', sub: 'Nedumbassery • 28 min', icon: 'airplane-takeoff' },
      { id: 'lulu', name: 'LuLu International Mall', sub: 'Edappally • 14 min', icon: 'shopping-outline' },
    ],
  },
  Bengaluru: {
    area: 'Indiranagar, 100 Feet Rd',
    airportCode: 'BLR',
    tagline: 'Namma Metro • Airport Flyers • Filter Coffee',
    accentBg: '#EEF2FF',
    accentText: '#3730A3',
    landmarks: [
      { id: 'blr', name: 'Kempegowda International Airport', sub: 'Devanahalli • 48 min', icon: 'airplane-takeoff' },
      { id: 'kora', name: 'Koramangala 5th Block', sub: 'Tech & Dining • 18 min', icon: 'coffee-outline' },
    ],
  },
  Kozhikode: {
    area: 'Beach Road, SM Street',
    airportCode: 'CCJ',
    tagline: 'Malabar Biryani • Intercity Buses • Coastal Rides',
    accentBg: '#FFF3EB',
    accentText: '#C2410C',
    landmarks: [
      { id: 'ccj', name: 'Calicut International Airport', sub: 'Karipur • 38 min', icon: 'airplane-takeoff' },
      { id: 'hilite', name: 'HiLITE Mall', sub: 'Thondayad Bypass • 15 min', icon: 'shopping-outline' },
    ],
  },
  Mumbai: {
    area: 'Bandra West, Pali Hill',
    airportCode: 'BOM',
    tagline: 'Kaali-Peeli & Cabs • Local Trains • Late-Night Food',
    accentBg: '#FEF5E6',
    accentText: '#9A3412',
    landmarks: [
      { id: 'bom', name: 'Chhatrapati Shivaji Airport T2', sub: 'Andheri East • 24 min', icon: 'airplane-takeoff' },
      { id: 'bkc', name: 'Bandra Kurla Complex (BKC)', sub: 'Business District • 16 min', icon: 'office-building-outline' },
    ],
  },
  'Delhi NCR': {
    area: 'Connaught Place, Central Delhi',
    airportCode: 'DEL',
    tagline: 'Delhi Metro • Airport Express • North Indian Classics',
    accentBg: '#FDF2F8',
    accentText: '#9D174D',
    landmarks: [
      { id: 'del', name: 'Indira Gandhi International T3', sub: 'Aerocity • 32 min', icon: 'airplane-takeoff' },
      { id: 'cyber', name: 'DLF CyberHub', sub: 'Gurugram • 40 min', icon: 'office-building-outline' },
    ],
  },
  Chennai: {
    area: 'Anna Nagar, 2nd Avenue',
    airportCode: 'MAA',
    tagline: 'Chennai Metro • OMR Cabs • Classic South Indian',
    accentBg: '#ECFDF5',
    accentText: '#065F46',
    landmarks: [
      { id: 'maa', name: 'Chennai International Airport', sub: 'Meenambakkam • 26 min', icon: 'airplane-takeoff' },
      { id: 'tnagar', name: 'T. Nagar Pondy Bazaar', sub: 'Shopping Hub • 19 min', icon: 'shopping-outline' },
    ],
  },
};

const CITIES = Object.keys(CITY_THEMES);

const CAREEM_GRID_ITEMS = [
  { code: 'food', label: 'Food' },
  { code: 'shopping', label: 'Instamart' },
  { code: 'travel_hotel', label: 'Hotels' },
  { code: 'entertainment', label: 'Movies' },
  { code: 'travel_flight', label: 'Flights' },
  { code: 'mobility', label: 'Rides' },
  { code: 'travel_bus', label: 'Bus' },
  { code: 'public_transit', label: 'Metro' },
];

const LOTTIE_EXPRESS_BANNERS: Record<
  TopCategoryTab['key'],
  {
    lottie: SutraLottieName;
    eyebrow: string;
    title: string;
    subtitle: string;
    ctaLabel: string;
    targetCode: string;
    grad: readonly [string, string];
    pillBg: string;
    pillText: string;
  }
> = {
  shopping: {
    lottie: 'deliveryRider',
    eyebrow: 'SUTRA EXPRESS',
    title: 'Groceries at your door in 8 mins',
    subtitle: 'Fresh produce, dairy & daily essentials dispatched locally',
    ctaLabel: 'Shop Now',
    targetCode: 'shopping',
    grad: ['#ECFDF5', '#D1FAE5'],
    pillBg: '#047857',
    pillText: '#FFFFFF',
  },
  food: {
    lottie: 'deliveryRider',
    eyebrow: 'HOT KITCHEN DISPATCH',
    title: 'Zero delivery fee on first 3 orders',
    subtitle: 'Top Malabar, South Indian & street food kitchens near you',
    ctaLabel: 'Order Food',
    targetCode: 'food',
    grad: ['#FFF7ED', '#FFEDD5'],
    pillBg: '#EA580C',
    pillText: '#FFFFFF',
  },
  entertainment: {
    lottie: 'cinemaReel',
    eyebrow: 'CINEMA TICKETS',
    title: 'IMAX & Dolby Atmos seats live tonight',
    subtitle: 'Pick exact recliner seats & add popcorn combos in 1 tap',
    ctaLabel: 'Pick Seats',
    targetCode: 'entertainment',
    grad: ['#1E102B', '#3B0726'],
    pillBg: '#EC4899',
    pillText: '#FFFFFF',
  },
  mobility: {
    lottie: 'ridesAuto',
    eyebrow: 'AUTOS & AIRPORT CABS',
    title: 'Zero-surge ONDC Autos & Airport Sedans',
    subtitle: 'Upfront fares, verified drivers & instant Ride PIN',
    ctaLabel: 'Book Ride',
    targetCode: 'mobility',
    grad: ['#0F172A', '#1E293B'],
    pillBg: '#10B981',
    pillText: '#042E1D',
  },
};

const QUICK_FLIGHT_DEALS = [
  { id: 'f1', from: 'COK', to: 'BLR', cityTo: 'Bengaluru', duration: '1h 10m', stops: 'Non-stop', priceMinor: 349100, airline: 'Akasa Air' },
  { id: 'f2', from: 'BOM', to: 'DEL', cityTo: 'New Delhi', duration: '2h 05m', stops: 'Non-stop', priceMinor: 521100, airline: 'IndiGo' },
  { id: 'f3', from: 'COK', to: 'BOM', cityTo: 'Mumbai', duration: '2h 10m', stops: 'Non-stop', priceMinor: 647900, airline: 'Air India' },
];

const HEADER_BG_STOPS = TOP_HEADER_TABS.map((t) => t.headerBg);

export default function MobileHomeScreen() {
  const router = useRouter();
  const { user, city, setCity } = useSessionStore();
  const [activeHeaderTab, setActiveHeaderTab] = useState<TopCategoryTab['key']>('shopping');
  const [hasUserSelectedTab, setHasUserSelectedTab] = useState(false);
  const [headerCollapsed, setHeaderCollapsed] = useState(false);
  const [favKitchens, setFavKitchens] = useState<Record<string, boolean>>({});
  const scrollRef = useAnimatedRef<Reanimated.ScrollView>();

  // Smooth spring shared value synchronizing curved folder pocket, header color & gradient cross-fade
  const tabProgress = useAnimatedTabProgress(activeHeaderTab);

  const place = CITY_THEMES[city] || CITY_THEMES['Kochi']!;
  const currentTab = TOP_HEADER_TABS.find((t) => t.key === activeHeaderTab) || TOP_HEADER_TABS[1]!;
  const expressBanner = LOTTIE_EXPRESS_BANNERS[activeHeaderTab];
  const isDarkBanner = activeHeaderTab === 'entertainment' || activeHeaderTab === 'mobility';

  const scrollY = useSharedValue(0);
  const prevScrollY = useSharedValue(0);
  const revealProgress = useSharedValue(0);
  const statusBgProgress = useSharedValue(0);
  const lastCollapsedRef = useRef(false);

  const overscrollBgStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(tabProgress.value, [0, 1, 2, 3], HEADER_BG_STOPS),
  }));

  function syncStatusBarTheme(collapsed: boolean) {
    if (lastCollapsedRef.current !== collapsed) {
      lastCollapsedRef.current = collapsed;
      setHeaderCollapsed(collapsed);
    }
  }

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      const y = event.contentOffset.y;
      const dy = y - prevScrollY.value;
      scrollY.value = y;

      const collapsed = y > HEADER_BODY_HEIGHT - 12;
      statusBgProgress.value = withTiming(collapsed ? 1 : 0, {
        duration: 180,
        easing: Easing.out(Easing.cubic),
      });
      runOnJS(syncStatusBarTheme)(collapsed);

      if (y <= HEADER_BODY_HEIGHT + 40) {
        revealProgress.value = withTiming(0, { duration: 160, easing: Easing.out(Easing.cubic) });
      } else if (dy > 5) {
        revealProgress.value = withTiming(0, { duration: 180, easing: Easing.out(Easing.cubic) });
      } else if (dy < -8) {
        revealProgress.value = withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) });
      }

      prevScrollY.value = y;
    },
  });

  const { isLoading, isRefetching, error, refetch } = useQuery({
    queryKey: ['mobile-home', city],
    queryFn: () => mobileApiRequest<HomeData>(`/home?city=${encodeURIComponent(city)}`),
  });

  function cycleCity() {
    const idx = CITIES.indexOf(city);
    setCity(CITIES[(idx + 1) % CITIES.length] || 'Kochi');
  }

  function openCategory(code: string, movieId?: string) {
    triggerImpactHaptic('light');
    router.push({
      pathname: '/category/[code]',
      params: movieId ? { code, movieId } : { code },
    });
  }

  function handleHeaderTabSelect(tabKey: TopCategoryTab['key']) {
    setActiveHeaderTab(tabKey);
    setHasUserSelectedTab(true);
  }

  function scrollToTop() {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }

  return (
    <View style={styles.root}>
      <StatusBar style={headerCollapsed ? 'dark' : 'light'} animated />

      <FloatingRevealSearchBar
        revealProgress={revealProgress}
        statusBgProgress={statusBgProgress}
        city={city}
        activeTabKey={activeHeaderTab}
        onPressSearch={() => router.push('/search')}
        onPressLocation={cycleCity}
        onScrollToTop={scrollToTop}
      />

      <Reanimated.ScrollView
        ref={scrollRef}
        style={styles.screen}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={scrollHandler}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              void refetch();
            }}
            tintColor="#FFFFFF"
            progressBackgroundColor="#FFFFFF"
            colors={[currentTab.activeTabBg]}
          />
        }
      >
        <Reanimated.View style={[styles.overscrollCap, overscrollBgStyle]} />

        {/* 1. 2026 Swiggy Animated Sliding Folder Header */}
        <SwiggyHeaderBar
          activeTabKey={activeHeaderTab}
          tabProgress={tabProgress}
          onSelectTab={handleHeaderTabSelect}
          userName={user?.displayName}
          city={city}
          area={place.area}
          onPressLocation={cycleCity}
          onPressProfile={() => router.push('/(tabs)/profile')}
          scrollY={scrollY}
        />

        {/* 2. Synchronized Cross-Fading 9-Stop Seamless Gradient Hero */}
        <SwiggySeamlessGradientHero
          activeTabKey={activeHeaderTab}
          tabProgress={tabProgress}
          hasUserSelectedTab={hasUserSelectedTab}
          city={city}
          area={place.area}
          onPressSearch={() =>
            hasUserSelectedTab && activeHeaderTab !== 'food'
              ? openCategory(activeHeaderTab)
              : router.push('/search')
          }
          onPressRides={() => openCategory('mobility')}
        >
          <View style={styles.careemGrid}>
            {CAREEM_GRID_ITEMS.map((item) => (
              <Pressable
                key={item.code}
                accessibilityRole="button"
                accessibilityLabel={`Open ${item.label}`}
                onPress={() => openCategory(item.code)}
                style={({ pressed }) => [styles.careemCard, pressed && styles.pressed]}
              >
                <Image
                  source={CATEGORY_3D_ICONS[item.code]!}
                  style={styles.careemIcon}
                  resizeMode="contain"
                />
                <Text style={styles.careemLabel} numberOfLines={1}>
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </SwiggySeamlessGradientHero>

        {/* Main White Canvas Feed */}
        <View style={styles.feedBody}>
          {error && (
            <View style={styles.errorCard}>
              <View style={styles.errorRow}>
                <Ionicons name="wifi-outline" size={16} color="#9E1F1F" />
                <Text style={styles.errorTitle}>Unable to reach Sutra API</Text>
              </View>
              <Text style={styles.errorBody}>{error.message}</Text>
              <Text style={styles.errorMeta}>Target: {MOBILE_API_BASE}</Text>
              <PrimaryButton label="Retry" onPress={() => void refetch()} variant="talabat" />
            </View>
          )}

          {/* 3. Swiggy-Style 3D Animated Express Spotlight Card */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={expressBanner.title}
            onPress={() => openCategory(expressBanner.targetCode)}
            style={({ pressed }) => [styles.lottieBannerOuter, pressed && styles.pressed]}
          >
            <LinearGradient
              colors={expressBanner.grad}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.lottieBanner}
            >
              <View style={styles.lottieBannerLeft}>
                <Text
                  style={[
                    styles.lottieEyebrow,
                    { color: isDarkBanner ? 'rgba(255,255,255,0.75)' : currentTab.accentText },
                  ]}
                >
                  {expressBanner.eyebrow}
                </Text>
                <Text
                  style={[
                    styles.lottieTitle,
                    { color: isDarkBanner ? '#FFFFFF' : '#111418' },
                  ]}
                  numberOfLines={2}
                >
                  {expressBanner.title}
                </Text>
                <Text
                  style={[
                    styles.lottieSub,
                    { color: isDarkBanner ? 'rgba(255,255,255,0.78)' : '#47505E' },
                  ]}
                  numberOfLines={2}
                >
                  {expressBanner.subtitle}
                </Text>
                <View style={[styles.lottieCta, { backgroundColor: expressBanner.pillBg }]}>
                  <Text style={[styles.lottieCtaText, { color: expressBanner.pillText }]}>
                    {expressBanner.ctaLabel}
                  </Text>
                  <Ionicons name="arrow-forward" size={13} color={expressBanner.pillText} />
                </View>
              </View>
              <View style={styles.lottieArtWrap}>
                <SutraLottie name={expressBanner.lottie} width={118} height={100} loop autoPlay />
              </View>
            </LinearGradient>
          </Pressable>

          {/* 4. Swiggy "What's on your mind?" */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionRow}>
              <Text style={styles.sectionTitle}>What&apos;s on your mind?</Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.fullBleedScroll}
              contentContainerStyle={styles.plateRow}
            >
              {FOOD_CRAVINGS.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => openCategory('food')}
                  style={({ pressed }) => [styles.plateItem, pressed && styles.pressed]}
                >
                  <Image source={item.image} style={styles.plateImg} resizeMode="contain" />
                  <Text style={styles.plateLabel} numberOfLines={1}>
                    {item.name}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>

          {/* 5. Movies Now Showing Showcase (Real Dec 2026 Malayalam & Hollywood Posters) */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionRow}>
              <Text style={styles.sectionTitle}>Now Showing</Text>
              <Pressable onPress={() => openCategory('entertainment')}>
                <Text style={[styles.seeAll, { color: '#B81D6B' }]}>All shows →</Text>
              </Pressable>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.fullBleedScroll}
              contentContainerStyle={styles.movieRow}
            >
              {FEATURED_MOVIES.map((m) => (
                <Pressable
                  key={m.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Book tickets for ${m.title}`}
                  onPress={() => openCategory('entertainment', m.id)}
                  style={({ pressed }) => [styles.movieCardWrap, pressed && styles.pressed]}
                >
                  <View style={[styles.movieMiniCard, { backgroundColor: m.backdropAccent }]}>
                    <ImageBackground
                      source={{ uri: m.poster }}
                      style={styles.moviePoster}
                      imageStyle={{ borderRadius: 16 }}
                      resizeMode="cover"
                    >
                      <LinearGradient
                        colors={['rgba(11,11,17,0)', 'rgba(11,11,17,0)', 'rgba(11,11,17,0.82)']}
                        locations={[0, 0.7, 1]}
                        style={styles.moviePosterGrad}
                      >
                        <View style={styles.movieRatingRow}>
                          <Ionicons name="star" size={11} color="#FACC15" />
                          <Text style={styles.movieRatingText}>{m.rating}/10</Text>
                          <Text style={styles.movieVotesText}>{m.votes}</Text>
                        </View>
                      </LinearGradient>
                    </ImageBackground>
                  </View>
                  <View style={styles.movieInfoBelow}>
                    <Text style={styles.movieTitleBelow} numberOfLines={1}>
                      {m.title}
                    </Text>
                    <Text style={styles.movieSubBelow} numberOfLines={1}>
                      {m.industry} • {m.formats[0]}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </View>

          {/* 6. Flights from Active City */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionRow}>
              <Text style={styles.sectionTitle}>Flights from {place.airportCode}</Text>
              <Pressable onPress={() => openCategory('travel_flight')}>
                <Text style={[styles.seeAll, { color: '#0369A1' }]}>Compare →</Text>
              </Pressable>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.fullBleedScroll}
              contentContainerStyle={styles.flightStripRow}
            >
              {QUICK_FLIGHT_DEALS.map((f) => (
                <Pressable
                  key={f.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Explore flight ${f.from} to ${f.to}`}
                  onPress={() => openCategory('travel_flight')}
                  style={({ pressed }) => [styles.flightDealCard, pressed && styles.pressed]}
                >
                  <View style={styles.flightDealTop}>
                    <View style={styles.flightCodeRow}>
                      <Text style={styles.flightCode}>{f.from}</Text>
                      <Ionicons name="airplane" size={12} color="#0284C7" />
                      <Text style={styles.flightCode}>{f.to}</Text>
                    </View>
                    <Text style={styles.flightDealStops}>{f.stops}</Text>
                  </View>
                  <Text style={styles.flightDealCity} numberOfLines={1}>
                    {f.cityTo} • {f.duration}
                  </Text>
                  <View style={styles.flightDealBottom}>
                    <View style={styles.flightDealCarrierRow}>
                      <Image
                        source={getAirlineTailAsset(f.airline)}
                        style={styles.flightDealTail}
                        resizeMode="contain"
                      />
                      <Text style={styles.flightDealAirline}>{f.airline}</Text>
                    </View>
                    <Text style={styles.flightDealPrice}>{formatInrFromMinor(f.priceMinor)}</Text>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </View>

          {/* 7. Place-Themed Saved Destinations */}
          <View style={styles.savedCard}>
            <View style={[styles.placeHeaderStrip, { backgroundColor: place.accentBg }]}>
              <MaterialCommunityIcons name="map-marker-radius" size={14} color={place.accentText} />
              <Text style={[styles.placeHeaderText, { color: place.accentText }]} numberOfLines={1}>
                {city}: {place.tagline}
              </Text>
            </View>
            {place.landmarks.map((dest, idx) => (
              <Pressable
                key={dest.id}
                onPress={() => openCategory('mobility')}
                style={({ pressed }) => [
                  styles.savedRow,
                  idx > 0 && { borderTopWidth: 1, borderTopColor: '#ECEEF2' },
                  pressed && { backgroundColor: '#F1F5F9' },
                ]}
              >
                <View style={styles.savedIconCircle}>
                  <MaterialCommunityIcons name={dest.icon} size={16} color="#042E1D" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.savedTitle}>{dest.name}</Text>
                  <Text style={styles.savedSub}>{dest.sub}</Text>
                </View>
                <View style={styles.rideNowChip}>
                  <Text style={styles.rideNowChipText}>Ride</Text>
                </View>
              </Pressable>
            ))}
          </View>

          {/* 8. Top Restaurants in Active City */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionRow}>
              <Text style={styles.sectionTitle}>Top restaurants in {city}</Text>
              <Pressable onPress={() => openCategory('food')}>
                <Text style={styles.seeAll}>Explore →</Text>
              </Pressable>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.fullBleedScroll}
              contentContainerStyle={styles.kitchenRow}
            >
              {FEATURED_KITCHENS.map((k) => {
                const isFav = Boolean(favKitchens[k.id]);
                return (
                  <Pressable
                    key={k.id}
                    onPress={() => openCategory('food')}
                    style={({ pressed }) => [styles.kitchenCard, pressed && styles.pressed]}
                  >
                    <ImageBackground
                      source={{ uri: k.image }}
                      style={styles.kitchenImg}
                      imageStyle={{ borderTopLeftRadius: 18, borderTopRightRadius: 18 }}
                    >
                      <LinearGradient
                        colors={['rgba(0,0,0,0.05)', 'rgba(0,0,0,0.05)', 'rgba(15,23,42,0.78)']}
                        style={styles.kitchenImgGrad}
                      >
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Favorite ${k.name}`}
                          onPress={() => {
                            triggerImpactHaptic('light');
                            setFavKitchens((prev) => ({ ...prev, [k.id]: !prev[k.id] }));
                          }}
                          style={styles.favBtn}
                        >
                          <Ionicons
                            name={isFav ? 'heart' : 'heart-outline'}
                            size={15}
                            color={isFav ? '#EF4444' : '#FFFFFF'}
                          />
                        </Pressable>
                        <Text style={styles.kitchenOffer}>{k.offer}</Text>
                      </LinearGradient>
                    </ImageBackground>
                    <View style={styles.kitchenBody}>
                      <Text style={styles.kitchenName} numberOfLines={1}>
                        {k.name}
                      </Text>
                      <View style={styles.kitchenMetaRow}>
                        <View style={styles.ratingBadge}>
                          <Ionicons name="star" size={10} color="#FFFFFF" />
                          <Text style={styles.ratingText}>{k.rating}</Text>
                        </View>
                        <Text style={styles.kitchenEta}>• {k.eta}</Text>
                      </View>
                      <Text style={styles.kitchenCuisine} numberOfLines={1}>
                        {k.cuisines}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {isLoading && (
            <View style={styles.syncFooter}>
              <SutraLottie name="deliveryRider" width={54} height={44} loop autoPlay />
              <Text style={styles.loadingHint}>Syncing live catalog for {city}...</Text>
            </View>
          )}
        </View>
      </Reanimated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  screen: { flex: 1, backgroundColor: '#FFFFFF' },
  scrollContent: { paddingBottom: 34 },
  overscrollCap: {
    position: 'absolute',
    top: -420,
    left: 0,
    right: 0,
    height: 424,
  },
  feedBody: {
    paddingHorizontal: spacing[4],
    paddingTop: 6,
    gap: 20,
    backgroundColor: '#FFFFFF',
  },
  careemGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 11,
    paddingTop: 4,
  },
  careemCard: {
    width: '23.4%',
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.07)',
    paddingTop: 10,
    paddingBottom: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 88,
  },
  careemIcon: { width: 48, height: 42 },
  careemLabel: { fontSize: 11, fontFamily: 'Manrope_700Bold', color: '#111418', textAlign: 'center', marginTop: 3 },

  lottieBannerOuter: {
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.06)',
  },
  lottieBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 10,
    paddingVertical: 15,
    gap: 8,
  },
  lottieBannerLeft: { flex: 1, gap: 4 },
  lottieEyebrow: { fontSize: 9.5, fontFamily: 'Manrope_800ExtraBold', letterSpacing: 0.7 },
  lottieTitle: { fontSize: 15.5, fontFamily: 'Manrope_800ExtraBold', letterSpacing: -0.25, lineHeight: 20 },
  lottieSub: { fontSize: 11.5, fontFamily: 'Manrope_500Medium', lineHeight: 16 },
  lottieCta: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 99,
    paddingHorizontal: 12,
    paddingVertical: 6.5,
    marginTop: 5,
  },
  lottieCtaText: { fontSize: 11.5, fontFamily: 'Manrope_800ExtraBold' },
  lottieArtWrap: { width: 118, height: 100, alignItems: 'center', justifyContent: 'center' },

  sectionBlock: { gap: 10 },
  fullBleedScroll: { marginHorizontal: -16 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 16, fontFamily: 'Manrope_800ExtraBold', color: '#111418', letterSpacing: -0.25 },
  seeAll: { fontSize: 12, fontFamily: 'Manrope_700Bold', color: '#0D8D5C' },

  plateRow: { gap: 14, paddingHorizontal: 16, paddingVertical: 2 },
  plateItem: { alignItems: 'center', width: 76, gap: 5 },
  plateImg: { width: 72, height: 72 },
  plateLabel: { fontSize: 11.5, fontFamily: 'Manrope_600SemiBold', color: '#374151', textAlign: 'center' },

  movieRow: { gap: 12, paddingHorizontal: 16 },
  movieCardWrap: { width: 148, gap: 6 },
  movieMiniCard: {
    width: 148,
    height: 222,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#0B0B11',
  },
  moviePoster: { flex: 1, width: '100%', height: '100%' },
  moviePosterGrad: { flex: 1, paddingHorizontal: 9, paddingBottom: 8, justifyContent: 'flex-end' },
  movieRatingRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  movieRatingText: { color: '#FFFFFF', fontSize: 11, fontFamily: 'Manrope_800ExtraBold' },
  movieVotesText: { color: 'rgba(255,255,255,0.72)', fontSize: 10, fontFamily: 'Manrope_500Medium' },
  movieInfoBelow: { paddingHorizontal: 2, gap: 1 },
  movieTitleBelow: { color: '#111418', fontSize: 13.5, fontFamily: 'Manrope_800ExtraBold', letterSpacing: -0.2 },
  movieSubBelow: { color: '#64748B', fontSize: 11, fontFamily: 'Manrope_500Medium' },

  flightStripRow: { gap: 11, paddingHorizontal: 16 },
  flightDealCard: {
    width: 222,
    backgroundColor: '#F8FAFC',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 13,
    gap: 6,
  },
  flightDealTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  flightCodeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  flightCode: { fontSize: 16, fontFamily: 'Manrope_800ExtraBold', color: '#0F172A', letterSpacing: 0.4 },
  flightDealStops: { fontSize: 11, fontFamily: 'Manrope_600SemiBold', color: '#475569' },
  flightDealCity: { fontSize: 12, fontFamily: 'Manrope_600SemiBold', color: '#475569' },
  flightDealBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
    paddingTop: 7,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  flightDealCarrierRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  flightDealTail: { width: 28, height: 28 },
  flightDealAirline: { fontSize: 12, fontFamily: 'Manrope_700Bold', color: '#334155' },
  flightDealPrice: { fontSize: 15.5, fontFamily: 'Manrope_800ExtraBold', color: '#0F172A', fontVariant: ['tabular-nums'] },

  savedCard: {
    backgroundColor: '#F8F9FA',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#ECEEF2',
    overflow: 'hidden',
  },
  placeHeaderStrip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 13, paddingVertical: 8 },
  placeHeaderText: { fontSize: 11, fontFamily: 'Manrope_700Bold', flex: 1 },
  savedRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 13, paddingVertical: 12, gap: 10 },
  savedIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#ECEEF2',
  },
  savedTitle: { fontSize: 13.5, fontFamily: 'Manrope_700Bold', color: '#111418' },
  savedSub: { fontSize: 11.5, fontFamily: 'Manrope_400Regular', color: '#646E7D', marginTop: 1 },
  rideNowChip: { backgroundColor: '#111418', borderRadius: 99, paddingHorizontal: 11, paddingVertical: 5 },
  rideNowChipText: { color: '#FFFFFF', fontSize: 11, fontFamily: 'Manrope_700Bold' },

  kitchenRow: { gap: 12, paddingHorizontal: 16 },
  kitchenCard: {
    width: 218,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#ECEEF2',
    overflow: 'hidden',
  },
  kitchenImg: { width: '100%', height: 128 },
  kitchenImgGrad: { flex: 1, padding: 10, justifyContent: 'space-between' },
  favBtn: {
    alignSelf: 'flex-end',
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kitchenOffer: { color: '#FFFFFF', fontSize: 11, fontFamily: 'Manrope_800ExtraBold', letterSpacing: 0.4 },
  kitchenBody: { padding: 11, gap: 4 },
  kitchenName: { fontSize: 14, fontFamily: 'Manrope_800ExtraBold', color: '#111418' },
  kitchenMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#0D8D5C',
    borderRadius: 6,
    paddingHorizontal: 5.5,
    paddingVertical: 2,
  },
  ratingText: { color: '#FFFFFF', fontSize: 10.5, fontFamily: 'Manrope_800ExtraBold' },
  kitchenEta: { fontSize: 11.5, fontFamily: 'Manrope_600SemiBold', color: '#2E3540' },
  kitchenCuisine: { fontSize: 11.5, fontFamily: 'Manrope_400Regular', color: '#646E7D' },

  syncFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  loadingHint: { fontSize: 11.5, fontFamily: 'Manrope_600SemiBold', color: '#646E7D' },
  pressed: { opacity: 0.9, transform: [{ scale: 0.97 }] },
  errorCard: {
    backgroundColor: '#FDECEC',
    borderColor: '#F7B7B7',
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    gap: 6,
  },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  errorTitle: { fontSize: 13, fontFamily: 'Manrope_700Bold', color: '#9E1F1F' },
  errorBody: { fontSize: 11.5, fontFamily: 'Manrope_400Regular', color: '#9E1F1F' },
  errorMeta: { fontSize: 10.5, fontFamily: 'Manrope_600SemiBold', color: '#47505E' },
});
