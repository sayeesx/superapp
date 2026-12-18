import React, { useEffect, useState } from 'react';
import {
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatInrFromMinor, radii } from '@sutra/design-system';
import type { QuoteItemView } from '@sutra/contracts';
import { mobileApiRequest } from '../../src/lib/api';
import { BRAND_LOGOS, CATEGORY_3D_ICONS, FEATURED_KITCHENS, FOOD_CRAVINGS, getCompanyLogo, HOTEL_HERO_IMAGES } from '../../src/lib/media';
import { useSessionStore } from '../../src/store/session.store';
import { PrimaryButton } from '../../src/components/MobilePrimitives';
import { SutraLottie } from '../../src/components/SutraLottie';
import { CoverImage } from '../../src/components/CoverImage';
import { BookingSuccessModal, type TicketPassPayload } from '../../src/components/BookingSuccessModal';
import {
  SutraCashfreeCheckoutModal,
  type CashfreeCheckoutOrderRequest,
} from '../../src/components/SutraCashfreeCheckoutModal';
import { MoviesScreen } from '../../src/screens/MoviesScreen';
import { FlightsScreen } from '../../src/screens/FlightsScreen';
import { RidesScreen } from '../../src/screens/RidesScreen';
import { InstamartScreen } from '../../src/screens/InstamartScreen';
import { KochiMetroScreen } from '../../src/screens/KochiMetroScreen';
import { triggerImpactHaptic, triggerSelectionHaptic } from '../../src/lib/haptics';
import { useResponsive } from '../../src/lib/responsive';

interface CategoryHeaderMeta {
  title: string;
  subtitle: string;
  eta: string;
  headerBg: string;
  gradientColors: readonly [string, string, string, string, string, string, string, string];
  iconName: keyof typeof MaterialCommunityIcons.glyphMap;
  iconBg: string;
  iconColor: string;
}

const CAT_GRAD_STOPS = [0, 0.16, 0.34, 0.52, 0.68, 0.82, 0.92, 1] as const;

const CATEGORY_HEADERS: Record<string, CategoryHeaderMeta> = {
  travel_bus: {
    title: 'Intercity Bus',
    subtitle: 'Volvo Multi-Axle, AC Sleeper & EV coaches',
    eta: 'Instant e-Ticket',
    headerBg: '#0B2545',
    gradientColors: ['#0B2545', '#133766', '#215499', '#4A7BC0', '#87A9DB', '#BFD3EE', '#E1EAF6', '#F5F6F8'],
    iconName: 'bus-double-decker',
    iconBg: '#DBEAFE',
    iconColor: '#1E3A8A',
  },
  travel_hotel: {
    title: 'Hotels & Stays',
    subtitle: 'Curated stays with instant GST voucher confirmation',
    eta: 'Free Cancel',
    headerBg: '#2E1065',
    gradientColors: ['#2E1065', '#42198A', '#5E2DB6', '#8358CE', '#AE90E2', '#D3C3F1', '#EAE3F6', '#F5F6F8'],
    iconName: 'bed-king',
    iconBg: '#EDE9FE',
    iconColor: '#4C1D95',
  },
  travel_train: {
    title: 'Trains',
    subtitle: 'Express & Vande Bharat routes via authorised IRCTC handoff',
    eta: 'IRCTC Handoff',
    headerBg: '#451A03',
    gradientColors: ['#451A03', '#662A08', '#8D3F11', '#B5632D', '#D29263', '#E6BF9F', '#F1E2D5', '#F5F6F8'],
    iconName: 'train-variant',
    iconBg: '#FEF3C7',
    iconColor: '#92400E',
  },
  public_transit: {
    title: 'Metro & Water Metro',
    subtitle: 'Single-journey QR pass • Zero ticket counter queue',
    eta: 'Instant QR',
    headerBg: '#042E1D',
    gradientColors: ['#042E1D', '#07492E', '#0D6E48', '#299368', '#68BA97', '#A9DAC4', '#D7ECE2', '#F5F6F8'],
    iconName: 'subway-variant',
    iconBg: '#D1FAE5',
    iconColor: '#065F46',
  },
  shopping: {
    title: 'Instamart',
    subtitle: 'Fresh produce, dairy & daily essentials at your door',
    eta: '8 mins',
    headerBg: '#042E1D',
    gradientColors: ['#042E1D', '#07492E', '#0D6E48', '#299368', '#68BA97', '#A9DAC4', '#D7ECE2', '#F5F6F8'],
    iconName: 'basket',
    iconBg: '#D1FAE5',
    iconColor: '#065F46',
  },
  food: {
    title: 'Food Delivery',
    subtitle: 'Top-rated local kitchens & regional favourites',
    eta: '25 mins',
    headerBg: '#4A1403',
    gradientColors: ['#4A1403', '#752208', '#AA3810', '#D96432', '#EC986F', '#F4C4AA', '#F7E3D7', '#F5F6F8'],
    iconName: 'silverware-fork-knife',
    iconBg: '#FFEDD5',
    iconColor: '#9A3412',
  },
  mobility: {
    title: 'Rides',
    subtitle: 'Autos, cabs & airport transfers',
    eta: '3 mins',
    headerBg: '#0F172A',
    gradientColors: ['#0F172A', '#1E293B', '#334155', '#52627A', '#8392A7', '#B6C0CE', '#DCE1E8', '#F5F6F8'],
    iconName: 'car-hatchback',
    iconBg: '#D1FAE5',
    iconColor: '#065F46',
  },
};

const INSTAMART_CATS = ['All', 'Dairy', 'Fresh', 'Bakery', 'Coffee'] as const;

const INSTAMART_ITEMS = [
  { id: 'milk', cat: 'Dairy', name: 'Milma Fresh Toned Milk', weight: '500 ml', price: 2800, mrp: 3200, photo: 'https://images.unsplash.com/photo-1563636619-e9143da7973b?auto=format&fit=crop&w=400&q=80' },
  { id: 'parotta', cat: 'Bakery', name: 'Artisan Multigrain Loaf', weight: '400 g', price: 7500, mrp: 9500, photo: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=400&q=80' },
  { id: 'mango', cat: 'Fresh', name: 'Ratnagiri Alphonso Mango', weight: '1 kg', price: 34000, mrp: 42000, photo: 'https://images.unsplash.com/photo-1553279768-865429fa0078?auto=format&fit=crop&w=400&q=80' },
  { id: 'coffee', cat: 'Coffee', name: 'South Indian Filter Coffee', weight: '200 g', price: 16500, mrp: 19900, photo: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=400&q=80' },
  { id: 'eggs', cat: 'Dairy', name: 'Farm Fresh Brown Eggs', weight: '6 pcs', price: 6800, mrp: 8000, photo: 'https://images.unsplash.com/photo-1582722872445-44dc5f7e3c8f?auto=format&fit=crop&w=400&q=80' },
  { id: 'coconut', cat: 'Fresh', name: 'Tender Green Coconut', weight: '1 pc', price: 5500, mrp: 6500, photo: 'https://images.unsplash.com/photo-1580984969071-a8da5656c2fb?auto=format&fit=crop&w=400&q=80' },
];

const METRO_ROUTES = [
  { id: 'aluva-mg', line: 'Blue Line Metro', from: 'Aluva', via: 'Edappally • Kaloor', to: 'MG Road', duration: '24 min', stops: 11, fareMinor: 4000 },
  { id: 'vyttila-info', line: 'Water Metro Ferry', from: 'Vyttila Hub', via: 'Kakkanad Jetty', to: 'Infopark', duration: '18 min', stops: 3, fareMinor: 3000 },
  { id: 'edappally-kaloor', line: 'Blue Line Metro', from: 'Edappally', via: 'Palarivattom', to: 'Kaloor Stadium', duration: '11 min', stops: 4, fareMinor: 2000 },
];

const FREE_DELIVERY_THRESHOLD_MINOR = 19900;
const COLLAPSE_DISTANCE = 104;

export default function CategoryScreen() {
  const { code, movieId } = useLocalSearchParams<{ code: string; movieId?: string }>();
  const categoryCode = typeof code === 'string' ? code : 'shopping';

  if (categoryCode === 'entertainment') {
    return <MoviesScreen initialMovieId={typeof movieId === 'string' ? movieId : undefined} />;
  }
  if (categoryCode === 'travel_flight') return <FlightsScreen />;
  if (categoryCode === 'mobility') return <RidesScreen />;
  if (categoryCode === 'shopping') return <InstamartScreen />;
  if (categoryCode === 'public_transit') return <KochiMetroScreen />;

  return <StandardCategoryScreen categoryCode={categoryCode} />;
}

function StandardCategoryScreen({ categoryCode }: { categoryCode: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const meta = CATEGORY_HEADERS[categoryCode] || CATEGORY_HEADERS['shopping']!;
  const { user, city } = useSessionStore();

  const [quotes, setQuotes] = useState<QuoteItemView[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [routeIdx, setRouteIdx] = useState(0);
  const [selectedSeatsByQuote, setSelectedSeatsByQuote] = useState<Record<string, string>>({});
  const [expandedQuoteId, setExpandedQuoteId] = useState<string | null>(null);
  const [confirmedTicket, setConfirmedTicket] = useState<TicketPassPayload | null>(null);
  const [pendingCheckout, setPendingCheckout] = useState<{
    order: CashfreeCheckoutOrderRequest;
    onConfirmedPass: (verified: {
      clientReference: string;
      pnrOrVoucherCode?: string | null;
      gatewayOrderRef: string;
      gatewayPaymentRef?: string | null;
      amountMinor: number;
      currency: string;
    }) => TicketPassPayload;
  } | null>(null);

  // Hotel Nights & Wishlist state
  const [hotelNights, setHotelNights] = useState(1);
  const [savedHotels, setSavedHotels] = useState<Record<string, boolean>>({});

  // Instamart state
  const [martCat, setMartCat] = useState<(typeof INSTAMART_CATS)[number]>('All');
  const [cart, setCart] = useState<Record<string, number>>({});

  // Metro state
  const [selectedMetro, setSelectedMetro] = useState(METRO_ROUTES[0]!);
  const [metroPax, setMetroPax] = useState(1);

  const scrollY = useSharedValue(0);
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollY.value = e.contentOffset.y;
    },
  });

  const compactBarStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [COLLAPSE_DISTANCE * 0.5, COLLAPSE_DISTANCE], [0, 1], Extrapolation.CLAMP),
    transform: [
      {
        translateY: interpolate(
          scrollY.value,
          [COLLAPSE_DISTANCE * 0.5, COLLAPSE_DISTANCE],
          [-14, 0],
          Extrapolation.CLAMP,
        ),
      },
    ],
  }));

  const heroHeaderStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, COLLAPSE_DISTANCE * 0.85], [1, 0], Extrapolation.CLAMP),
    transform: [
      { translateY: interpolate(scrollY.value, [0, COLLAPSE_DISTANCE], [0, -24], Extrapolation.CLAMP) },
    ],
  }));

  const isQuoteCategory =
    categoryCode === 'travel_bus' ||
    categoryCode === 'travel_hotel' ||
    categoryCode === 'travel_train' ||
    categoryCode === 'mobility';
  const { gutter, rs, rf } = useResponsive();

  const presetRoutes =
    categoryCode === 'travel_bus'
      ? [
          { label: 'Kozhikode → Kochi', origin: 'Kozhikode', destination: 'Kochi' },
          { label: 'Bengaluru → Kochi', origin: 'Bengaluru', destination: 'Kochi' },
          { label: 'Chennai → Bengaluru', origin: 'Chennai', destination: 'Bengaluru' },
        ]
      : categoryCode === 'travel_hotel'
        ? [
            { label: 'Kochi Stays', origin: 'Kochi', destination: 'Kochi' },
            { label: 'Bengaluru Stays', origin: 'Bengaluru', destination: 'Bengaluru' },
            { label: 'Mumbai Stays', origin: 'Mumbai', destination: 'Mumbai' },
          ]
        : categoryCode === 'travel_train'
          ? [
              { label: 'Ernakulam → Bengaluru', origin: 'Ernakulam Jn', destination: 'KSR Bengaluru' },
              { label: 'Kozhikode → Ernakulam', origin: 'Kozhikode', destination: 'Ernakulam Jn' },
            ]
          : [{ label: 'MG Road → Airport', origin: 'MG Road, Kochi', destination: 'Cochin Airport' }];

  async function fetchCategoryQuotes(idx = routeIdx) {
    if (!isQuoteCategory) return;
    const preset = presetRoutes[idx] || presetRoutes[0]!;
    setLoading(true);
    setStatusMsg(null);
    try {
      const res = await mobileApiRequest<{ comparableQuotes: QuoteItemView[]; externalHandoffs?: QuoteItemView[] }>(
        '/searches',
        {
          method: 'POST',
          body: {
            categoryCode,
            origin: { name: preset.origin },
            destination: { name: preset.destination },
            passengers: 1,
          },
        },
      );
      setQuotes([...(res.comparableQuotes || []), ...(res.externalHandoffs || [])]);
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : 'Unable to fetch quotes');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (isQuoteCategory) {
      void fetchCategoryQuotes(0);
    }
  }, [categoryCode]);

  async function bookSandboxQuote(quote: QuoteItemView) {
    if (quote.mode === 'DEEPLINK' || !quote.supportsHostedCheckout) {
      if (quote.deepLinkUrl) {
        await Linking.openURL(quote.deepLinkUrl);
      } else {
        setStatusMsg(`External handoff to ${quote.providerName} — booking completes on partner site.`);
      }
      return;
    }
    setStatusMsg(null);
    const chosenSeat = selectedSeatsByQuote[quote.id] || 'L1';
    const isBus = categoryCode === 'travel_bus';

    setPendingCheckout({
      order: {
        title: quote.title,
        subtitle: isBus
          ? `Berth ${chosenSeat} • ${quote.providerName}`
          : `${hotelNights} Night${hotelNights > 1 ? 's' : ''} • ${quote.vehicleOrProductClass}`,
        providerName: quote.providerName,
        accentColor: meta.iconColor,
        previewAmountMinor: quote.amountMinor,
        currency: quote.currency,
        fareLines: quote.fareBreakdown?.map((f) => ({
          label: f.label,
          amountMinor: f.amountMinor,
        })),
        createServerBooking: async () => {
          const currentUser = useSessionStore.getState().user;
          if (!currentUser) throw new Error('Sign in required to confirm booking.');
          const booking = await mobileApiRequest<{
            booking: { id: string; clientReference: string; amountMinor: number; currency?: string };
          }>('/bookings', {
            method: 'POST',
            idempotencyKey: `cat-${quote.id.slice(0, 8)}-${Date.now()}`,
            body: {
              quoteId: quote.id,
              contactName: currentUser.displayName,
              contactPhone: currentUser.phoneE164,
              selectedSeats: isBus ? [chosenSeat] : undefined,
            },
          });
          return {
            bookingId: booking.booking.id,
            clientReference: booking.booking.clientReference,
            amountMinor: booking.booking.amountMinor,
            currency: booking.booking.currency || quote.currency,
          };
        },
      },
      onConfirmedPass: (verified) => ({
        kind: isBus ? 'BUS' : 'HOTEL',
        mode: quote.mode,
        headline: isBus ? 'Bus e-Ticket Confirmed!' : 'Hotel Voucher Issued!',
        subheadline: quote.title,
        referenceCode: verified.pnrOrVoucherCode || verified.clientReference,
        primaryBadge: isBus ? `Berth ${chosenSeat}` : `${hotelNights} Night${hotelNights > 1 ? 's' : ''}`,
        amountMinor: verified.amountMinor,
        currency: verified.currency,
        fields: isBus
          ? [
              { label: 'Route', value: `${String(quote.metadata['origin'] || 'Origin')} → ${String(quote.metadata['destination'] || 'Dest')}` },
              { label: 'Departure', value: String(quote.metadata['departureTime'] || '22:15') },
              { label: 'Berth / Seat', value: chosenSeat },
              { label: 'Payment Ref', value: verified.gatewayPaymentRef || verified.gatewayOrderRef },
            ]
          : [
              { label: 'Property', value: quote.title },
              { label: 'Room Plan', value: quote.vehicleOrProductClass },
              { label: 'Check-In', value: String(quote.metadata['checkIn'] || 'Tomorrow 14:00') },
              { label: 'Payment Ref', value: verified.gatewayPaymentRef || verified.gatewayOrderRef },
            ],
        footerNote: `Verified via Cashfree PG • Present reference at boarding/reception.`,
      }),
    });
  }

  const filteredMartItems =
    martCat === 'All' ? INSTAMART_ITEMS : INSTAMART_ITEMS.filter((i) => i.cat === martCat);
  const cartCount = Object.values(cart).reduce((a, b) => a + b, 0);
  const cartTotalMinor = INSTAMART_ITEMS.reduce((sum, item) => sum + (cart[item.id] || 0) * item.price, 0);
  const cartSavingsMinor = INSTAMART_ITEMS.reduce(
    (sum, item) => sum + (cart[item.id] || 0) * (item.mrp - item.price),
    0,
  );
  const remainingForFreeDelivery = Math.max(0, FREE_DELIVERY_THRESHOLD_MINOR - cartTotalMinor);
  const freeDeliveryPct = Math.min(100, Math.round((cartTotalMinor / FREE_DELIVERY_THRESHOLD_MINOR) * 100));

  function placeDemoInstamartOrder() {
    const itemsSummary = INSTAMART_ITEMS.filter((i) => (cart[i.id] || 0) > 0)
      .map((i) => `${i.name.split(' ')[0]} ×${cart[i.id]}`)
      .slice(0, 3)
      .join(', ');
    setConfirmedTicket({
      kind: 'INSTAMART',
      mode: 'DEMO',
      headline: 'Instamart Basket Packed!',
      subheadline: `Express delivery to ${city} in 8 mins`,
      referenceCode: `IM-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      primaryBadge: '8 MINS EXPRESS',
      amountMinor: cartTotalMinor,
      currency: 'INR',
      fields: [
        { label: 'Items', value: `${cartCount} item${cartCount > 1 ? 's' : ''}` },
        { label: 'You Saved', value: formatInrFromMinor(cartSavingsMinor) },
        { label: 'Basket', value: itemsSummary || 'Daily essentials' },
        { label: 'Hub', value: `${city} Micro-Fulfilment` },
      ],
      footerNote: 'Demo quick-commerce order • No payment charged.',
    });
    setCart({});
  }

  function issueDemoMetroPass() {
    const metroSnap = selectedMetro;
    const paxSnap = metroPax;
    setPendingCheckout({
      order: {
        title: `${metroSnap.from} → ${metroSnap.to}`,
        subtitle: `${metroSnap.line} • ${paxSnap} Passenger${paxSnap > 1 ? 's' : ''}`,
        providerName: 'Kochi Metro / Water Metro',
        accentColor: '#0D8D5C',
        previewAmountMinor: metroSnap.fareMinor * paxSnap,
        currency: 'INR',
        fareLines: [
          { label: `Single journey QR × ${paxSnap}`, amountMinor: metroSnap.fareMinor * paxSnap },
        ],
        createServerBooking: async () => {
          const currentUser = useSessionStore.getState().user;
          if (!currentUser) throw new Error('Sign in required to issue Metro QR Pass.');
          const searchRes = await mobileApiRequest<{
            comparableQuotes?: Array<{ id: string; supportsHostedCheckout?: boolean }>;
            externalHandoffs?: Array<{ id: string; supportsHostedCheckout?: boolean }>;
            hostedCheckoutQuotes?: Array<{ id: string; supportsHostedCheckout?: boolean }>;
          }>('/searches', {
            method: 'POST',
            body: {
              categoryCode: 'public_transit',
              origin: { name: metroSnap.from },
              destination: { name: metroSnap.to },
              passengers: paxSnap,
            },
          });
          const allMetroQuotes = [
            ...(searchRes.hostedCheckoutQuotes || []),
            ...(searchRes.comparableQuotes || []),
            ...(searchRes.externalHandoffs || []),
          ];
          const quoteId = allMetroQuotes.find((q) => q.supportsHostedCheckout !== false)?.id;
          if (!quoteId) throw new Error('Metro transit quote unavailable.');

          const booking = await mobileApiRequest<{
            booking: { id: string; clientReference: string; amountMinor: number; currency?: string };
          }>('/bookings', {
            method: 'POST',
            idempotencyKey: `mtr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            body: {
              quoteId,
              contactName: currentUser.displayName,
              contactPhone: currentUser.phoneE164,
              travellers: Array.from({ length: paxSnap }, (_, idx) => ({
                fullName: idx === 0 ? currentUser.displayName : `Passenger ${idx + 1}`,
              })),
            },
          });
          return {
            bookingId: booking.booking.id,
            clientReference: booking.booking.clientReference,
            amountMinor: booking.booking.amountMinor,
            currency: booking.booking.currency || 'INR',
          };
        },
      },
      onConfirmedPass: (verified) => ({
        kind: 'METRO',
        mode: 'SANDBOX',
        headline: 'Metro QR Pass Ready!',
        subheadline: `${metroSnap.from} → ${metroSnap.to} • ${metroSnap.line}`,
        referenceCode: verified.pnrOrVoucherCode || verified.clientReference,
        primaryBadge: `${paxSnap} PAX QR`,
        amountMinor: verified.amountMinor,
        currency: verified.currency,
        fields: [
          { label: 'Origin', value: metroSnap.from },
          { label: 'Destination', value: metroSnap.to },
          { label: 'Stops / ETA', value: `${metroSnap.stops} stops • ${metroSnap.duration}` },
          { label: 'Payment Ref', value: verified.gatewayPaymentRef || verified.gatewayOrderRef },
        ],
        footerNote: 'Verified via Cashfree PG • Tap QR directly on AFC entry gate reader.',
      }),
    });
  }

  return (
    <View style={styles.root}>
      <StatusBar style="light" />

      {/* Smooth Compact Sticky Header */}
      <Reanimated.View
        pointerEvents="box-none"
        style={[
          styles.stickyCompactBar,
          { backgroundColor: meta.headerBg, paddingTop: Math.max(insets.top, 10) + 4 },
          compactBarStyle,
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => router.back()}
          style={styles.compactBackBtn}
        >
          <Ionicons name="arrow-back" size={19} color="#FFFFFF" />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.compactTitle} numberOfLines={1}>{meta.title}</Text>
          <Text style={styles.compactSub} numberOfLines={1}>{city} • {meta.eta}</Text>
        </View>
        <View style={styles.etaPill}>
          <Text style={styles.etaPillText}>{meta.eta}</Text>
        </View>
      </Reanimated.View>

      <Reanimated.ScrollView
        style={styles.body}
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 20) + 104 }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={scrollHandler}
      >
        <LinearGradient
          colors={meta.gradientColors}
          locations={CAT_GRAD_STOPS}
          style={[
            styles.heroGrad,
            { paddingTop: Math.max(insets.top, 10) + 6, paddingHorizontal: gutter },
          ]}
        >
          <Reanimated.View style={heroHeaderStyle}>
            <View style={styles.headerTopRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Go back"
                onPress={() => router.back()}
                style={styles.backBtn}
              >
                <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
              </Pressable>
              <View style={styles.etaPill}>
                <Text style={styles.etaPillText}>{meta.eta}</Text>
              </View>
            </View>

            <View style={styles.headerMainRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.headerTitle, { fontSize: rf(22) }]}>{meta.title}</Text>
                <Text style={[styles.headerSub, { fontSize: rf(12) }]}>{meta.subtitle}</Text>
              </View>
              {categoryCode === 'shopping' || categoryCode === 'food' ? (
                <SutraLottie name="deliveryRider" width={rs(82)} height={rs(68)} loop autoPlay />
              ) : categoryCode === 'travel_bus' ? (
                <Image source={CATEGORY_3D_ICONS['travel_bus']!} style={{ width: rs(58), height: rs(58) }} resizeMode="contain" />
              ) : categoryCode === 'travel_hotel' ? (
                <Image source={CATEGORY_3D_ICONS['travel_hotel']!} style={{ width: rs(58), height: rs(58) }} resizeMode="contain" />
              ) : categoryCode === 'public_transit' ? (
                <Image source={CATEGORY_3D_ICONS['public_transit']!} style={{ width: rs(58), height: rs(58) }} resizeMode="contain" />
              ) : (
                <View style={[styles.headerIconBox, { backgroundColor: meta.iconBg }]}>
                  <MaterialCommunityIcons name={meta.iconName} size={rs(26)} color={meta.iconColor} />
                </View>
              )}
            </View>
          </Reanimated.View>
        </LinearGradient>

        <View style={[styles.bodyContent, { paddingHorizontal: gutter }]}>
          {/* 1. API-BACKED QUOTE CATEGORIES (Bus, Hotel, Train) */}
          {isQuoteCategory && (
            <>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginHorizontal: -16 }}
                contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
              >
                {presetRoutes.map((r, i) => (
                  <Pressable
                    key={r.label}
                    onPress={() => {
                      triggerSelectionHaptic();
                      setRouteIdx(i);
                      void fetchCategoryQuotes(i);
                    }}
                    style={[styles.routeChip, routeIdx === i && styles.routeChipActive]}
                  >
                    <Text style={[styles.routeChipText, routeIdx === i && styles.routeChipTextActive]}>
                      {r.label}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              {/* Airbnb-style Nights Bento Control for Hotels */}
              {categoryCode === 'travel_hotel' && (
                <View style={styles.nightsBar}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Ionicons name="moon-outline" size={16} color="#5B21B6" />
                    <Text style={styles.nightsLabel}>Length of Stay</Text>
                  </View>
                  <View style={styles.nightsStepper}>
                    <Pressable
                      onPress={() => {
                        triggerSelectionHaptic();
                        setHotelNights((n) => Math.max(1, n - 1));
                      }}
                      style={styles.nightsBtn}
                    >
                      <Text style={styles.nightsBtnTxt}>−</Text>
                    </Pressable>
                    <Text style={styles.nightsVal}>{hotelNights} Night{hotelNights > 1 ? 's' : ''}</Text>
                    <Pressable
                      onPress={() => {
                        triggerSelectionHaptic();
                        setHotelNights((n) => Math.min(7, n + 1));
                      }}
                      style={styles.nightsBtn}
                    >
                      <Text style={styles.nightsBtnTxt}>+</Text>
                    </Pressable>
                  </View>
                </View>
              )}

              {statusMsg && (
                <View style={styles.noticeCard}>
                  <Ionicons name="information-circle" size={18} color="#007032" />
                  <Text style={styles.noticeText}>{statusMsg}</Text>
                </View>
              )}

              {loading && quotes.length === 0 && (
                <View style={styles.loadingCard}>
                  <SutraLottie name="deliveryRider" width={104} height={82} loop autoPlay />
                  <Text style={styles.mutedCenter}>Fetching live {meta.title.toLowerCase()} quotes...</Text>
                </View>
              )}

              {/* BUS CARDS (RedBus 2026: Timeline + Visual Sleeper Deck Picker) */}
              {categoryCode === 'travel_bus' &&
                quotes.map((q) => {
                  const dep = String(q.metadata['departureTime'] || '22:15');
                  const arr = String(q.metadata['arrivalTime'] || '03:35');
                  const seatsLeft = Number(q.metadata['seatsLeft'] || 10);
                  const availSeats = Array.isArray(q.metadata['availableSeats'])
                    ? (q.metadata['availableSeats'] as string[])
                    : ['L1', 'L2', 'L4', 'U1', 'U2', 'U6'];
                  const pickedSeat = selectedSeatsByQuote[q.id] || availSeats[0] || 'L1';
                  const boarding = String(q.metadata['boardingPoint'] || 'Central Stand');
                  const expanded = expandedQuoteId === q.id;
                  const hrs = q.estimatedDurationMinutes ? Math.floor(q.estimatedDurationMinutes / 60) : 5;
                  const mins = q.estimatedDurationMinutes ? q.estimatedDurationMinutes % 60 : 15;

                  return (
                    <View key={q.id} style={styles.modernCard}>
                      <View style={styles.rowBetween}>
                        <View style={styles.providerLogoRow}>
                          <Image source={BRAND_LOGOS.redbus} style={styles.providerLogoRaw} resizeMode="contain" />
                          <Text style={styles.providerLabel}>{q.providerName}</Text>
                        </View>
                        <Text style={styles.seatsLeftMeta}>{seatsLeft} berths left</Text>
                      </View>

                      <View style={styles.busTimeline}>
                        <View>
                          <Text style={styles.bigTime}>{dep}</Text>
                          <Text style={styles.smallMuted}>{String(q.metadata['origin'] || 'Origin')}</Text>
                        </View>
                        <View style={styles.busDurCol}>
                          <Text style={styles.busDurText}>{hrs}h {mins}m</Text>
                          <View style={styles.busLineTrack}>
                            <View style={styles.busDot} />
                            <View style={styles.busDash} />
                            <MaterialCommunityIcons name="bus" size={14} color="#1D4ED8" />
                            <View style={styles.busDash} />
                            <View style={styles.busDot} />
                          </View>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={styles.bigTime}>{arr}</Text>
                          <Text style={styles.smallMuted}>{String(q.metadata['destination'] || 'Dest')}</Text>
                        </View>
                      </View>

                      <View style={{ gap: 2 }}>
                        <Text style={styles.cardTitle}>{q.title}</Text>
                        <Text style={styles.cardSub}>{q.vehicleOrProductClass} • {boarding}</Text>
                      </View>

                      {/* Bus Amenities Row */}
                      <View style={styles.busAmenityRow}>
                        {['Live GPS', 'USB-C', 'Blanket', 'Water'].map((a) => (
                          <View key={a} style={styles.busAmenityChip}>
                            <Text style={styles.busAmenityText}>{a}</Text>
                          </View>
                        ))}
                      </View>

                      {/* Visual Sleeper Coach Deck Layout */}
                      <View style={styles.coachDeck}>
                        <View style={styles.coachDeckHeader}>
                          <MaterialCommunityIcons name="steering" size={15} color="#475569" />
                          <Text style={styles.berthLabel}>Sleeper Deck • Berth {pickedSeat} selected</Text>
                        </View>
                        <View style={styles.berthDeckGrid}>
                          {availSeats.slice(0, 6).map((seat) => {
                            const active = pickedSeat === seat;
                            return (
                              <Pressable
                                key={seat}
                                onPress={() => {
                                  triggerSelectionHaptic();
                                  setSelectedSeatsByQuote((p) => ({ ...p, [q.id]: seat }));
                                }}
                                style={[styles.sleeperBerth, active && styles.sleeperBerthActive]}
                              >
                                <View style={[styles.berthPillow, active && { backgroundColor: '#BFDBFE' }]} />
                                <Text style={[styles.berthChipText, active && styles.berthChipTextActive]}>
                                  {seat}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>

                      <Pressable onPress={() => setExpandedQuoteId(expanded ? null : q.id)} style={styles.detailLink}>
                        <Text style={styles.detailLinkText}>
                          {expanded ? 'Hide fare breakdown ▲' : 'View GST & cancellation policy ▼'}
                        </Text>
                      </Pressable>

                      {expanded && (
                        <View style={styles.fareBox}>
                          {q.fareBreakdown.map((f) => (
                            <View key={f.code} style={styles.rowBetween}>
                              <Text style={styles.fareLabel}>{f.label}</Text>
                              <Text style={styles.fareVal}>{formatInrFromMinor(f.amountMinor, f.currency)}</Text>
                            </View>
                          ))}
                          <Text style={styles.policySmall}>{q.cancellationPolicy}</Text>
                        </View>
                      )}

                      <View style={styles.cardFooterRow}>
                        <View>
                          <Text style={styles.price}>{formatInrFromMinor(q.amountMinor, q.currency)}</Text>
                          <Text style={styles.priceHint}>Incl. GST &amp; berth {pickedSeat}</Text>
                        </View>
                        <Pressable
                          disabled={loading}
                          onPress={() => void bookSandboxQuote(q)}
                          style={({ pressed }) => [styles.primaryCtaPill, pressed && { opacity: 0.9 }]}
                        >
                          <Text style={styles.primaryCtaText}>Book {pickedSeat}</Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })}

              {/* HOTEL CARDS (Airbnb 2026: Guest Favourite + Wishlist Heart + Nights Total) */}
              {categoryCode === 'travel_hotel' &&
                quotes.map((q, idx) => {
                  const rating = String(q.metadata['rating'] || '4.6');
                  const amenities = Array.isArray(q.metadata['amenities'])
                    ? (q.metadata['amenities'] as string[])
                    : ['Wi-Fi', 'Breakfast'];
                  const imgUri = HOTEL_HERO_IMAGES[idx % HOTEL_HERO_IMAGES.length]!;
                  const isSaved = Boolean(savedHotels[q.id]);
                  const stayTotalMinor = q.amountMinor * hotelNights;

                  return (
                    <View key={q.id} style={styles.hotelCard}>
                      <CoverImage
                        source={{ uri: imgUri }}
                        style={styles.hotelHero}
                        imageStyle={{ borderTopLeftRadius: 22, borderTopRightRadius: 22 }}
                      >
                        <LinearGradient
                          colors={['rgba(15,23,42,0.18)', 'rgba(15,23,42,0.06)', 'rgba(15,23,42,0.8)']}
                          style={styles.hotelHeroGrad}
                        >
                          <View style={styles.rowBetween}>
                            <View style={styles.guestFavPill}>
                              <Ionicons name="ribbon" size={11} color="#111418" />
                              <Text style={styles.guestFavText}>Guest Favourite</Text>
                            </View>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <View style={styles.hotelRatingPill}>
                                <Ionicons name="star" size={11} color="#FACC15" />
                                <Text style={styles.hotelRatingText}>{rating}</Text>
                              </View>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`Save ${q.title}`}
                                onPress={() => {
                                  triggerImpactHaptic('light');
                                  setSavedHotels((p) => ({ ...p, [q.id]: !p[q.id] }));
                                }}
                                style={styles.wishlistBtn}
                              >
                                <Ionicons
                                  name={isSaved ? 'heart' : 'heart-outline'}
                                  size={16}
                                  color={isSaved ? '#F43F5E' : '#FFFFFF'}
                                />
                              </Pressable>
                            </View>
                          </View>
                          <View style={styles.rowBetween}>
                            <Text style={styles.hotelRoomBadge}>{q.vehicleOrProductClass}</Text>
                          </View>
                        </LinearGradient>
                      </CoverImage>

                      <View style={styles.hotelBody}>
                        <Text style={styles.cardTitle}>{q.title}</Text>
                        <Text style={styles.cardSub}>{q.subtitle}</Text>
                        <View style={styles.amenityRow}>
                          {amenities.map((a) => (
                            <View key={a} style={styles.hotelAmenity}>
                              <Ionicons name="checkmark-circle" size={12} color="#6D28D9" />
                              <Text style={styles.hotelAmenityText}>{a}</Text>
                            </View>
                          ))}
                        </View>
                        <View style={styles.cardFooterRow}>
                          <View>
                            <Text style={styles.price}>{formatInrFromMinor(stayTotalMinor, q.currency)}</Text>
                            <Text style={styles.priceHint}>
                              Total for {hotelNights} night{hotelNights > 1 ? 's' : ''} incl. 12% GST
                            </Text>
                          </View>
                          <Pressable
                            disabled={loading}
                            onPress={() => void bookSandboxQuote(q)}
                            style={({ pressed }) => [
                              styles.primaryCtaPill,
                              { backgroundColor: '#5B21B6' },
                              pressed && { opacity: 0.9 },
                            ]}
                          >
                            <Text style={styles.primaryCtaText}>Reserve Stay</Text>
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  );
                })}

              {/* TRAINS / OTHER HANDOFFS */}
              {categoryCode !== 'travel_bus' &&
                categoryCode !== 'travel_hotel' &&
                quotes.map((q) => {
                  const isExternal = q.mode === 'DEEPLINK' || !q.supportsHostedCheckout;
                  return (
                    <View key={q.id} style={styles.modernCard}>
                      <View style={styles.rowBetween}>
                        <View style={styles.providerLogoRow}>
                          <Image
                            source={getCompanyLogo(q.providerName)}
                            style={styles.providerLogoRaw}
                            resizeMode="contain"
                          />
                          <Text style={styles.providerLabel}>{q.providerName}</Text>
                        </View>
                        <Text style={styles.price}>
                          {isExternal ? 'Live on partner' : formatInrFromMinor(q.amountMinor, q.currency)}
                        </Text>
                      </View>
                      <Text style={styles.cardTitle}>{q.title}</Text>
                      <Text style={styles.cardSub}>{q.subtitle}</Text>
                      <PrimaryButton
                        label={isExternal ? `Open ${q.providerName} ↗` : 'Continue'}
                        onPress={() => void bookSandboxQuote(q)}
                        disabled={loading}
                        variant={isExternal ? 'outline' : 'careem'}
                      />
                    </View>
                  );
                })}
            </>
          )}

          {/* 2. INSTAMART (Blinkit / Swiggy Instamart 2026: 3D Product Assets + Free Delivery Progress) */}
          {categoryCode === 'shopping' && (
            <>
              <View style={styles.freeDeliveryCard}>
                <Text style={styles.expressTitle}>
                  {remainingForFreeDelivery === 0
                    ? 'Free Express Delivery Unlocked!'
                    : `Add ${formatInrFromMinor(remainingForFreeDelivery)} for FREE delivery`}
                </Text>
                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${freeDeliveryPct}%` }]} />
                </View>
                <Text style={styles.expressSub}>
                  Dispatched from {city} dark store in 8 mins • Fresh stock guaranteed
                </Text>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginHorizontal: -16 }}
                contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
              >
                {INSTAMART_CATS.map((cat) => (
                  <Pressable
                    key={cat}
                    onPress={() => {
                      triggerSelectionHaptic();
                      setMartCat(cat);
                    }}
                    style={[styles.routeChip, martCat === cat && styles.martChipActive]}
                  >
                    <Text style={[styles.routeChipText, martCat === cat && styles.routeChipTextActive]}>
                      {cat}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              <View style={styles.martGrid}>
                {filteredMartItems.map((item) => {
                  const qty = cart[item.id] || 0;
                  const pctOff = Math.round(((item.mrp - item.price) / item.mrp) * 100);
                  return (
                    <View key={item.id} style={styles.martCard}>
                      <View style={styles.martIconWrap}>
                        <View style={styles.discountTag}>
                          <Text style={styles.discountTagText}>{pctOff}% OFF</Text>
                        </View>
                        <Image
                          source={{ uri: item.photo }}
                          style={styles.martPhoto}
                          resizeMode="cover"
                        />
                      </View>
                      <Text style={styles.martName} numberOfLines={2}>{item.name}</Text>
                      <Text style={styles.martWeight}>{item.weight}</Text>
                      <View style={styles.martBottom}>
                        <View>
                          <Text style={styles.martPrice}>{formatInrFromMinor(item.price)}</Text>
                          <Text style={styles.martMrp}>{formatInrFromMinor(item.mrp)}</Text>
                        </View>
                        {qty === 0 ? (
                          <Pressable
                            onPress={() => {
                              triggerSelectionHaptic();
                              setCart((c) => ({ ...c, [item.id]: 1 }));
                            }}
                            style={styles.addBtn}
                          >
                            <Text style={styles.addBtnText}>ADD</Text>
                          </Pressable>
                        ) : (
                          <View style={styles.stepper}>
                            <Pressable
                              onPress={() => {
                                triggerSelectionHaptic();
                                setCart((c) => ({ ...c, [item.id]: Math.max(0, qty - 1) }));
                              }}
                            >
                              <Text style={styles.stepperBtn}>−</Text>
                            </Pressable>
                            <Text style={styles.stepperVal}>{qty}</Text>
                            <Pressable
                              onPress={() => {
                                triggerSelectionHaptic();
                                setCart((c) => ({ ...c, [item.id]: qty + 1 }));
                              }}
                            >
                              <Text style={styles.stepperBtn}>+</Text>
                            </Pressable>
                          </View>
                        )}
                      </View>
                    </View>
                  );
                })}
              </View>
            </>
          )}

          {/* 3. METRO & WATER METRO QR */}
          {categoryCode === 'public_transit' && (
            <>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>{city} Metro &amp; Water Metro</Text>
              </View>

              {METRO_ROUTES.map((r) => {
                const active = selectedMetro.id === r.id;
                return (
                  <Pressable
                    key={r.id}
                    onPress={() => {
                      triggerSelectionHaptic();
                      setSelectedMetro(r);
                    }}
                    style={[styles.modernCard, active && styles.cardSelected]}
                  >
                    <View style={styles.rowBetween}>
                      <View style={styles.metroLogoLine}>
                        <Image
                          source={r.line.toLowerCase().includes('water') ? BRAND_LOGOS.watermetro : BRAND_LOGOS.kochimetro}
                          style={styles.metroLogoRaw}
                          resizeMode="contain"
                        />
                        <Text style={styles.metroLineText}>{r.line}</Text>
                      </View>
                      <Text style={styles.price}>{formatInrFromMinor(r.fareMinor)}</Text>
                    </View>
                    <View style={styles.metroDiagram}>
                      <View style={styles.metroNode} />
                      <View style={styles.metroConnector} />
                      <Text style={styles.metroVia}>{r.via}</Text>
                      <View style={styles.metroConnector} />
                      <View style={[styles.metroNode, { backgroundColor: '#111418' }]} />
                    </View>
                    <Text style={styles.cardTitle}>{r.from} → {r.to}</Text>
                    <Text style={styles.cardSub}>{r.duration} • {r.stops} stops • Gate AFC QR</Text>
                  </Pressable>
                );
              })}

              <View style={styles.metroPaxCard}>
                <View>
                  <Text style={styles.cardTitle}>Passengers</Text>
                  <Text style={styles.cardSub}>Single journey QR valid 120 mins</Text>
                </View>
                <View style={styles.stepper}>
                  <Pressable onPress={() => setMetroPax((p) => Math.max(1, p - 1))}>
                    <Text style={styles.stepperBtn}>−</Text>
                  </Pressable>
                  <Text style={styles.stepperVal}>{metroPax}</Text>
                  <Pressable onPress={() => setMetroPax((p) => Math.min(6, p + 1))}>
                    <Text style={styles.stepperBtn}>+</Text>
                  </Pressable>
                </View>
              </View>

              <PrimaryButton
                label={`Issue Metro QR Pass • ${formatInrFromMinor(selectedMetro.fareMinor * metroPax)}`}
                onPress={issueDemoMetroPass}
              />
            </>
          )}

          {/* 4. FOOD DELIVERY */}
          {categoryCode === 'food' && (
            <>
              <Text style={styles.sectionTitle}>What&apos;s on your mind?</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginHorizontal: -16 }}
                contentContainerStyle={{ gap: 16, paddingHorizontal: 16 }}
              >
                {FOOD_CRAVINGS.map((c) => (
                  <View key={c.id} style={{ alignItems: 'center', width: 78, gap: 6 }}>
                    <Image source={c.image} style={{ width: 74, height: 74 }} resizeMode="contain" />
                    <Text style={{ fontSize: 12, fontFamily: 'Manrope_600SemiBold', color: '#4B5563' }}>{c.name}</Text>
                  </View>
                ))}
              </ScrollView>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Top kitchens in {city}</Text>
              </View>
              {FEATURED_KITCHENS.map((k) => (
                <View key={k.id} style={styles.hotelCard}>
                  <CoverImage
                    source={{ uri: k.image }}
                    style={styles.hotelHero}
                    imageStyle={{ borderTopLeftRadius: 22, borderTopRightRadius: 22 }}
                  >
                    <LinearGradient
                      colors={['rgba(0,0,0,0.08)', 'rgba(0,0,0,0.08)', 'rgba(17,20,24,0.82)']}
                      style={styles.hotelHeroGrad}
                    >
                      <View style={[styles.rowBetween, { justifyContent: 'flex-end' }]}>
                        <View style={styles.hotelRatingPill}>
                          <Ionicons name="star" size={11} color="#FACC15" />
                          <Text style={styles.hotelRatingText}>{k.rating}</Text>
                        </View>
                      </View>
                      <Text style={styles.hotelRoomBadge}>{k.offer}</Text>
                    </LinearGradient>
                  </CoverImage>
                  <View style={styles.hotelBody}>
                    <Text style={styles.cardTitle}>{k.name}</Text>
                    <Text style={styles.cardSub}>{k.eta} • {k.distance} • {k.priceForTwo}</Text>
                    <Text style={styles.providerLabel}>{k.cuisines}</Text>
                  </View>
                </View>
              ))}
            </>
          )}
        </View>
      </Reanimated.ScrollView>

      {/* Sticky Instamart Cart Bar with Live Savings */}
      {categoryCode === 'shopping' && cartCount > 0 && (
        <View style={[styles.cartBarWrap, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          {cartSavingsMinor > 0 && (
            <View style={styles.savingsRibbon}>
              <Ionicons name="sparkles" size={13} color="#065F46" />
              <Text style={styles.savingsText}>
                You&apos;re saving {formatInrFromMinor(cartSavingsMinor)} on this Instamart basket!
              </Text>
            </View>
          )}
          <Pressable
            onPress={placeDemoInstamartOrder}
            style={({ pressed }) => [styles.cartBar, pressed && { opacity: 0.92 }]}
          >
            <View>
              <Text style={styles.cartBarCount}>
                {cartCount} item{cartCount > 1 ? 's' : ''} • {formatInrFromMinor(cartTotalMinor)}
              </Text>
              <Text style={styles.cartBarSub}>Arriving in 8 mins • Demo checkout</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
              <Text style={styles.cartBarCta}>Place Order</Text>
              <Ionicons name="chevron-forward" size={14} color="#FFFFFF" />
            </View>
          </Pressable>
        </View>
      )}

      <SutraCashfreeCheckoutModal
        visible={Boolean(pendingCheckout)}
        order={pendingCheckout?.order ?? null}
        onClose={() => setPendingCheckout(null)}
        onSuccess={(verified) => {
          const buildPass = pendingCheckout?.onConfirmedPass;
          setPendingCheckout(null);
          if (buildPass) {
            setConfirmedTicket(buildPass(verified));
          }
        }}
      />

      <BookingSuccessModal
        visible={Boolean(confirmedTicket)}
        ticket={confirmedTicket}
        onClose={() => setConfirmedTicket(null)}
        onViewBookings={() => router.push('/(tabs)/bookings')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5F6F8' },
  stickyCompactBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 30,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingBottom: 10,
  },
  compactBackBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactTitle: { color: '#FFFFFF', fontSize: 15, fontFamily: 'Manrope_800ExtraBold' },
  compactSub: { color: 'rgba(255,255,255,0.78)', fontSize: 11.5, fontFamily: 'Manrope_500Medium' },

  heroGrad: { paddingHorizontal: 16, paddingBottom: 24 },
  headerTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  etaPill: { backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: radii.pill, paddingHorizontal: 12, paddingVertical: 5 },
  etaPillText: { color: '#FFFFFF', fontSize: 11.5, fontFamily: 'Manrope_800ExtraBold' },
  headerMainRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerTitle: { fontSize: 25, fontFamily: 'Manrope_800ExtraBold', color: '#FFFFFF', letterSpacing: -0.4 },
  headerSub: { fontSize: 12.5, color: 'rgba(255,255,255,0.86)', marginTop: 3, lineHeight: 17 },
  headerIconBox: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1 },
  bodyContent: { paddingHorizontal: 16, paddingTop: 4, gap: 14 },

  routeChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE0E6',
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  routeChipActive: { backgroundColor: '#111418', borderColor: '#111418' },
  martChipActive: { backgroundColor: '#0D8D5C', borderColor: '#0D8D5C' },
  routeChipText: { fontSize: 12.5, fontFamily: 'Manrope_700Bold', color: '#111418' },
  routeChipTextActive: { color: '#FFFFFF' },

  nightsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E8ED',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  nightsLabel: { fontSize: 13.5, fontFamily: 'Manrope_800ExtraBold', color: '#111418' },
  nightsStepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  nightsBtn: { width: 28, height: 28, borderRadius: 9, backgroundColor: '#F3E8FF', alignItems: 'center', justifyContent: 'center' },
  nightsBtnTxt: { color: '#5B21B6', fontSize: 16, fontFamily: 'Manrope_800ExtraBold' },
  nightsVal: { fontSize: 13, fontFamily: 'Manrope_800ExtraBold', color: '#111418' },

  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 17, fontFamily: 'Manrope_800ExtraBold', color: '#111418' },
  modernCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E5E8ED',
    padding: 15,
    gap: 11,
  },
  cardSelected: { borderColor: '#008E3F', borderWidth: 1.5, backgroundColor: '#F3FCF7' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 15.5, fontFamily: 'Manrope_800ExtraBold', color: '#111418', flexShrink: 1 },
  cardSub: { fontSize: 12.5, color: '#47505E', fontFamily: 'Manrope_500Medium' },
  providerLabel: { fontSize: 12, fontFamily: 'Manrope_600SemiBold', color: '#646E7D', flexShrink: 1 },
  providerLogoRow: { flexDirection: 'row', alignItems: 'center', gap: 9, flex: 1 },
  providerLogoRaw: { width: 38, height: 26 },
  metroLogoLine: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  metroLogoRaw: { width: 42, height: 24 },
  price: { fontSize: 17, fontFamily: 'Manrope_800ExtraBold', color: '#111418', fontVariant: ['tabular-nums'] },
  priceHint: { fontSize: 10.5, fontFamily: 'Manrope_500Medium', color: '#646E7D' },

  // Bus Timeline & Coach Deck
  seatsLeftMeta: { color: '#475569', fontSize: 11.5, fontFamily: 'Manrope_700Bold' },
  busTimeline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  bigTime: { fontSize: 17, fontFamily: 'Manrope_800ExtraBold', color: '#0F172A', fontVariant: ['tabular-nums'] },
  smallMuted: { fontSize: 11.5, fontFamily: 'Manrope_600SemiBold', color: '#64748B' },
  busDurCol: { flex: 1, alignItems: 'center', gap: 4, paddingHorizontal: 10 },
  busDurText: { fontSize: 11, fontFamily: 'Manrope_700Bold', color: '#334155' },
  busLineTrack: { flexDirection: 'row', alignItems: 'center', width: '100%', gap: 4 },
  busDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#94A3B8' },
  busDash: { flex: 1, height: 1.5, backgroundColor: '#CBD5E1' },
  busAmenityRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  busAmenityChip: { backgroundColor: '#EFF6FF', borderRadius: 7, paddingHorizontal: 8, paddingVertical: 3 },
  busAmenityText: { fontSize: 10.5, fontFamily: 'Manrope_700Bold', color: '#1E40AF' },
  coachDeck: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 11,
    gap: 8,
  },
  coachDeckHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  berthLabel: { fontSize: 11.5, fontFamily: 'Manrope_700Bold', color: '#475569' },
  berthDeckGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sleeperBerth: {
    width: '30.5%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1.3,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
  },
  sleeperBerthActive: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
  berthPillow: { width: 10, height: 14, borderRadius: 3, backgroundColor: '#E2E8F0' },
  berthChipText: { fontSize: 12, fontFamily: 'Manrope_800ExtraBold', color: '#334155' },
  berthChipTextActive: { color: '#FFFFFF' },
  detailLink: { alignSelf: 'flex-start' },
  detailLinkText: { fontSize: 11.5, fontFamily: 'Manrope_700Bold', color: '#1D4ED8' },
  fareBox: { backgroundColor: '#F8FAFC', borderRadius: 12, padding: 10, gap: 5 },
  fareLabel: { fontSize: 11.5, color: '#475569' },
  fareVal: { fontSize: 11.5, fontFamily: 'Manrope_700Bold', color: '#0F172A', fontVariant: ['tabular-nums'] },
  policySmall: { fontSize: 10.5, color: '#64748B', marginTop: 4 },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  primaryCtaPill: {
    backgroundColor: '#1D4ED8',
    borderRadius: 13,
    paddingHorizontal: 18,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryCtaText: { color: '#FFFFFF', fontSize: 13.5, fontFamily: 'Manrope_800ExtraBold' },

  // Hotel Cards
  hotelCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E5E8ED',
    overflow: 'hidden',
  },
  hotelHero: { width: '100%', height: 170 },
  hotelHeroGrad: { flex: 1, padding: 12, justifyContent: 'space-between' },
  guestFavPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 99,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  guestFavText: { color: '#111418', fontSize: 10.5, fontFamily: 'Manrope_800ExtraBold' },
  hotelRatingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(15,23,42,0.78)',
    borderRadius: 99,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  hotelRatingText: { color: '#FFFFFF', fontSize: 11.5, fontFamily: 'Manrope_800ExtraBold' },
  wishlistBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(15,23,42,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hotelRoomBadge: { color: '#FFFFFF', fontSize: 12.5, fontFamily: 'Manrope_800ExtraBold' },
  hotelBody: { padding: 14, gap: 8 },
  amenityRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  hotelAmenity: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#F5F3FF', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  hotelAmenityText: { fontSize: 11, fontFamily: 'Manrope_700Bold', color: '#5B21B6' },

  // Instamart 3D Cards + Progress Bar
  freeDeliveryCard: {
    backgroundColor: '#ECFDF5',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    padding: 13,
    gap: 7,
  },
  progressTrack: { height: 7, borderRadius: 4, backgroundColor: '#D1FAE5', overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4, backgroundColor: '#059669' },
  expressTitle: { fontSize: 13.5, fontFamily: 'Manrope_800ExtraBold', color: '#064E3B', flex: 1 },
  expressSub: { fontSize: 11, fontFamily: 'Manrope_500Medium', color: '#047857' },
  martGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  martCard: {
    width: '48.2%',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E5E8ED',
    padding: 11,
    gap: 6,
  },
  martIconWrap: { height: 102, borderRadius: 14, overflow: 'hidden', backgroundColor: '#F1F5F9', position: 'relative' },
  martPhoto: { width: '100%', height: '100%' },
  discountTag: { position: 'absolute', top: 6, left: 6, backgroundColor: '#047857', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, zIndex: 2 },
  discountTagText: { color: '#FFFFFF', fontSize: 9, fontFamily: 'Manrope_800ExtraBold' },
  martName: { fontSize: 13, fontFamily: 'Manrope_800ExtraBold', color: '#111418', minHeight: 34 },
  martWeight: { fontSize: 11, fontFamily: 'Manrope_600SemiBold', color: '#646E7D' },
  martBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  martPrice: { fontSize: 15, fontFamily: 'Manrope_800ExtraBold', color: '#111418', fontVariant: ['tabular-nums'] },
  martMrp: { fontSize: 10.5, color: '#94A3B8', textDecorationLine: 'line-through', fontVariant: ['tabular-nums'] },
  addBtn: { borderWidth: 1.5, borderColor: '#008E3F', backgroundColor: '#E6FAF0', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 6 },
  addBtnText: { fontSize: 12, fontFamily: 'Manrope_800ExtraBold', color: '#007032' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#008E3F', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5 },
  stepperBtn: { color: '#FFFFFF', fontSize: 15, fontFamily: 'Manrope_800ExtraBold' },
  stepperVal: { color: '#FFFFFF', fontSize: 13, fontFamily: 'Manrope_800ExtraBold' },

  // Metro Line Diagram
  metroLineBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#ECFDF5', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  metroLineText: { fontSize: 11, fontFamily: 'Manrope_800ExtraBold', color: '#065F46' },
  metroDiagram: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metroNode: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#0D8D5C' },
  metroConnector: { flex: 1, height: 2, backgroundColor: '#A7F3D0' },
  metroVia: { fontSize: 10.5, fontFamily: 'Manrope_700Bold', color: '#047857' },
  metroPaxCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E5E8ED',
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  cartBarWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 8,
    backgroundColor: 'rgba(255,255,255,0.97)',
    borderTopWidth: 1,
    borderTopColor: '#ECEEF2',
    gap: 7,
  },
  savingsRibbon: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: '#ECFDF5', borderRadius: 10, paddingVertical: 5 },
  savingsText: { fontSize: 11.5, fontFamily: 'Manrope_700Bold', color: '#065F46' },
  cartBar: {
    backgroundColor: '#0D8D5C',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cartBarCount: { color: '#FFFFFF', fontSize: 15, fontFamily: 'Manrope_800ExtraBold', fontVariant: ['tabular-nums'] },
  cartBarSub: { color: 'rgba(255,255,255,0.85)', fontSize: 11, fontFamily: 'Manrope_600SemiBold' },
  cartBarCta: { color: '#FFFFFF', fontSize: 14, fontFamily: 'Manrope_800ExtraBold' },

  noticeCard: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#E6FAF0', borderRadius: 14, padding: 12 },
  noticeText: { flex: 1, fontSize: 12, fontFamily: 'Manrope_700Bold', color: '#007032' },
  loadingCard: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 20, alignItems: 'center', gap: 6 },
  mutedCenter: { textAlign: 'center', fontSize: 13, fontFamily: 'Manrope_600SemiBold', color: '#646E7D' },
});
