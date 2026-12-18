import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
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
  withTiming,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import { formatInrFromMinor, radii } from '@sutra/design-system';
import type { QuoteItemView } from '@sutra/contracts';
import { mobileApiRequest } from '../lib/api';
import { AIRPORT_LOGOS, CATEGORY_3D_ICONS, getAirlineTailAsset } from '../lib/media';
import { useSessionStore } from '../store/session.store';
import { BookingSuccessModal, type TicketPassPayload } from '../components/BookingSuccessModal';
import {
  SutraCashfreeCheckoutModal,
  type CashfreeCheckoutOrderRequest,
} from '../components/SutraCashfreeCheckoutModal';
import { triggerImpactHaptic, triggerSelectionHaptic } from '../lib/haptics';
import { useResponsive } from '../lib/responsive';

interface AirportOption {
  code: string;
  city: string;
  airport: string;
}

const INDIAN_AIRPORTS: AirportOption[] = [
  { code: 'COK', city: 'Kochi', airport: 'Cochin International (T1)' },
  { code: 'BLR', city: 'Bengaluru', airport: 'Kempegowda International (T2)' },
  { code: 'TRV', city: 'Thiruvananthapuram', airport: 'Trivandrum International (T2)' },
  { code: 'CCJ', city: 'Kozhikode', airport: 'Calicut International' },
  { code: 'CNN', city: 'Kannur', airport: 'Kannur International' },
  { code: 'BOM', city: 'Mumbai', airport: 'Chhatrapati Shivaji (T2)' },
  { code: 'DEL', city: 'New Delhi', airport: 'Indira Gandhi International (T3)' },
  { code: 'HYD', city: 'Hyderabad', airport: 'Rajiv Gandhi International' },
  { code: 'MAA', city: 'Chennai', airport: 'Chennai International (T4)' },
  { code: 'GOI', city: 'Goa', airport: 'Manohar International (Mopa)' },
];

type FareLevel = 'LOW' | 'MEDIUM' | 'HIGH';

interface DateFareItem {
  iso: string;
  dow: string;
  dateShort: string;
  fareMinor: number;
  level: FareLevel;
}

const DOW_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MON_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

function buildUpcomingFareCalendar(): DateFareItem[] {
  const today = new Date();
  const baseUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const out: DateFareItem[] = [];
  for (let i = 0; i < 10; i += 1) {
    const d = new Date(baseUtc + (i + 1) * 86_400_000);
    const iso = d.toISOString().slice(0, 10);
    const dowIdx = d.getUTCDay();
    const isWeekend = dowIdx === 0 || dowIdx === 6;
    const isShoulder = dowIdx === 1 || dowIdx === 5;
    out.push({
      iso,
      dow: DOW_LABELS[dowIdx] || 'Fri',
      dateShort: `${String(d.getUTCDate()).padStart(2, '0')} ${MON_LABELS[d.getUTCMonth()] || 'Dec'}`,
      fareMinor: isWeekend ? 451000 : isShoulder ? 392700 : 349100,
      level: isWeekend ? 'HIGH' : isShoulder ? 'MEDIUM' : 'LOW',
    });
  }
  return out;
}

const FARE_CALENDAR: DateFareItem[] = buildUpcomingFareCalendar();

function computeReturnIso(departIso: string, offsetDays = 3): string {
  const base = new Date(`${departIso}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return '2026-12-20';
  base.setUTCDate(base.getUTCDate() + offsetDays);
  return base.toISOString().slice(0, 10);
}

const FARE_PRICE_COLOR: Record<FareLevel, string> = {
  LOW: '#15803D',
  MEDIUM: '#334155',
  HIGH: '#B91C1C',
};

const FARE_TIERS = [
  { id: 'SAVER', name: 'Saver', extraMinor: 0, perks: '7kg Cabin • 15kg Bag' },
  { id: 'FLEXI', name: 'Flexi Plus', extraMinor: 65000, perks: 'Zero Date Fee • Free Seat' },
  { id: 'SUPER', name: 'Super Flex', extraMinor: 140000, perks: 'Meal + Priority Boarding' },
] as const;

const CABIN_ROWS = [
  { row: 1, tag: 'EXTRA LEGROOM', occupied: ['1B', '1E'] },
  { row: 12, tag: 'STANDARD FRONT', occupied: ['12C', '12D'] },
  { row: 14, tag: 'QUIET WINDOW ZONE', occupied: ['14B', '14F'] },
];

const SORT_OPTIONS = ['CHEAPEST', 'FASTEST', 'MORNING', 'EVENING'] as const;
const CABIN_CLASSES = ['Economy', 'Prem Eco', 'Business'] as const;

function getCleanAirlineName(q: QuoteItemView): string {
  const fromMeta = typeof q.metadata['airlineName'] === 'string' ? q.metadata['airlineName'] : '';
  if (fromMeta) return fromMeta;
  return (q.title.split('•')[0] || 'Airline').replace(/\(Demo Fixture\)/i, '').trim();
}

function formatDuration(mins: number | null): string {
  if (!mins || mins <= 0) return '1h 20m';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

const COLLAPSE_DISTANCE = 112;

export function FlightsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { user } = useSessionStore();
  const requestSeqRef = useRef(0);

  const [tripType, setTripType] = useState<'ONE_WAY' | 'ROUND_TRIP'>('ONE_WAY');
  const [origin, setOrigin] = useState<AirportOption>(INDIAN_AIRPORTS[0]!);
  const [destination, setDestination] = useState<AirportOption>(INDIAN_AIRPORTS[1]!);
  const [pickerTarget, setPickerTarget] = useState<'ORIGIN' | 'DEST' | null>(null);
  const [airportQuery, setAirportQuery] = useState('');

  const [selectedDateIso, setSelectedDateIso] = useState(FARE_CALENDAR[0]!.iso);
  const [passengers, setPassengers] = useState(1);
  const [cabin, setCabin] = useState<(typeof CABIN_CLASSES)[number]>('Economy');
  const [sortBy, setSortBy] = useState<(typeof SORT_OPTIONS)[number]>('CHEAPEST');

  const [quotes, setQuotes] = useState<QuoteItemView[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [selectedTierByQuote, setSelectedTierByQuote] = useState<
    Record<string, (typeof FARE_TIERS)[number]['id']>
  >({});

  // Cabin seat picker before booking
  const [seatModalQuote, setSeatModalQuote] = useState<QuoteItemView | null>(null);
  const [pickedSeat, setPickedSeat] = useState('14A');
  const [bookingBusy, setBookingBusy] = useState(false);
  const [confirmedPass, setConfirmedPass] = useState<TicketPassPayload | null>(null);
  const [pendingCheckout, setPendingCheckout] = useState<{
    order: CashfreeCheckoutOrderRequest;
    meta: {
      quote: QuoteItemView;
      tierName: string;
      hasTierPreviewAddon: boolean;
      dep: string;
      arr: string;
      flightNo: string;
      seat: string;
    };
  } | null>(null);

  const swapRot = useSharedValue(0);
  const scrollY = useSharedValue(0);
  const { width, gutter, rs, rf } = useResponsive();
  const planeSeatSize = Math.max(30, Math.min(37, Math.floor((width - 102) / 6) - 4));

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollY.value = e.contentOffset.y;
    },
  });

  const compactBarStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      scrollY.value,
      [COLLAPSE_DISTANCE * 0.55, COLLAPSE_DISTANCE],
      [0, 1],
      Extrapolation.CLAMP,
    ),
    transform: [
      {
        translateY: interpolate(
          scrollY.value,
          [COLLAPSE_DISTANCE * 0.55, COLLAPSE_DISTANCE],
          [-16, 0],
          Extrapolation.CLAMP,
        ),
      },
    ],
  }));

  const heroHeaderStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, COLLAPSE_DISTANCE * 0.85], [1, 0], Extrapolation.CLAMP),
    transform: [
      {
        translateY: interpolate(
          scrollY.value,
          [0, COLLAPSE_DISTANCE],
          [0, -24],
          Extrapolation.CLAMP,
        ),
      },
    ],
  }));

  const swapBtnAnimStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${swapRot.value}deg` }],
  }));

  async function loadFlights() {
    const reqId = ++requestSeqRef.current;
    setLoading(true);
    setErrorMsg(null);
    const returnDate = tripType === 'ROUND_TRIP' ? computeReturnIso(selectedDateIso, 3) : undefined;
    try {
      const res = await mobileApiRequest<{ comparableQuotes: QuoteItemView[] }>('/searches', {
        method: 'POST',
        body: {
          categoryCode: 'travel_flight',
          query: cabin,
          origin: { name: `${origin.code} (${origin.city})` },
          destination: { name: `${destination.code} (${destination.city})` },
          date: selectedDateIso,
          ...(returnDate ? { returnDate } : {}),
          passengers,
        },
      });
      if (reqId !== requestSeqRef.current) return;
      setQuotes(res.comparableQuotes || []);
    } catch (e) {
      if (reqId !== requestSeqRef.current) return;
      setQuotes([]);
      setErrorMsg(e instanceof Error ? e.message : 'Unable to fetch flights');
    } finally {
      if (reqId === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    void loadFlights();
  }, [origin.code, destination.code, selectedDateIso, passengers, cabin, tripType]);

  const resolvedFareCalendar = useMemo<DateFareItem[]>(() => {
    const rawServer = quotes[0]?.metadata['dateFares'];
    if (Array.isArray(rawServer) && rawServer.length > 0) {
      const byIso = new Map<string, { fareMinor: number; level: FareLevel }>();
      for (const item of rawServer) {
        if (
          item &&
          typeof item === 'object' &&
          typeof (item as { iso?: unknown }).iso === 'string' &&
          typeof (item as { fareMinor?: unknown }).fareMinor === 'number'
        ) {
          const lvl = (item as { level?: unknown }).level;
          const safeLevel: FareLevel = lvl === 'HIGH' || lvl === 'MEDIUM' ? lvl : 'LOW';
          byIso.set((item as { iso: string }).iso, {
            fareMinor: (item as { fareMinor: number }).fareMinor,
            level: safeLevel,
          });
        }
      }
      return FARE_CALENDAR.map((d) => {
        const matched = byIso.get(d.iso);
        return matched ? { ...d, fareMinor: matched.fareMinor, level: matched.level } : d;
      });
    }
    const cabinMult = cabin === 'Business' ? 2.15 : cabin === 'Prem Eco' ? 1.38 : 1;
    const tripMult = tripType === 'ROUND_TRIP' ? 1.92 : 1;
    return FARE_CALENDAR.map((d) => ({
      ...d,
      fareMinor: Math.round((d.fareMinor * cabinMult * tripMult * passengers) / 100) * 100,
    }));
  }, [quotes, cabin, tripType, passengers]);

  const sortedQuotes = useMemo(() => {
    const list = [...quotes];
    if (sortBy === 'CHEAPEST') return list.sort((a, b) => a.amountMinor - b.amountMinor);
    if (sortBy === 'FASTEST') {
      return list.sort(
        (a, b) => (a.estimatedDurationMinutes ?? 999) - (b.estimatedDurationMinutes ?? 999),
      );
    }
    if (sortBy === 'MORNING') {
      return list.sort((a, b) =>
        String(a.metadata['departure'] || '').localeCompare(String(b.metadata['departure'] || '')),
      );
    }
    return list.sort((a, b) =>
      String(b.metadata['departure'] || '').localeCompare(String(a.metadata['departure'] || '')),
    );
  }, [quotes, sortBy]);

  const selectedDateObj =
    resolvedFareCalendar.find((d) => d.iso === selectedDateIso) || resolvedFareCalendar[0]!;

  const filteredAirports = useMemo(() => {
    const q = airportQuery.trim().toLowerCase();
    if (!q) return INDIAN_AIRPORTS;
    return INDIAN_AIRPORTS.filter(
      (a) =>
        a.code.toLowerCase().includes(q) ||
        a.city.toLowerCase().includes(q) ||
        a.airport.toLowerCase().includes(q),
    );
  }, [airportQuery]);

  function handleSwapAirports() {
    triggerImpactHaptic('medium');
    swapRot.value = withTiming(swapRot.value + 180, { duration: 240 });
    const prevOrigin = origin;
    setOrigin(destination);
    setDestination(prevOrigin);
  }

  function handlePickAirport(ap: AirportOption) {
    triggerSelectionHaptic();
    if (pickerTarget === 'ORIGIN') {
      if (ap.code === destination.code) setDestination(origin);
      setOrigin(ap);
    } else if (pickerTarget === 'DEST') {
      if (ap.code === origin.code) setOrigin(destination);
      setDestination(ap);
    }
    setPickerTarget(null);
    setAirportQuery('');
  }

  async function finalizeFlightBooking() {
    const quote = seatModalQuote;
    if (!quote) return;
    if (quote.mode === 'DEEPLINK' || !quote.supportsHostedCheckout) {
      if (quote.deepLinkUrl) await Linking.openURL(quote.deepLinkUrl);
      setSeatModalQuote(null);
      return;
    }

    const tierId = selectedTierByQuote[quote.id] || 'SAVER';
    const tierObj = FARE_TIERS.find((t) => t.id === tierId) || FARE_TIERS[0]!;
    const hasTierPreviewAddon = tierObj.extraMinor > 0;
    const dep = String(quote.metadata['departure'] || '07:10');
    const arr = String(quote.metadata['arrival'] || '08:25');
    const flightNo = String(quote.metadata['flightNo'] || '6E-412');
    const seatChoice = pickedSeat;

    setErrorMsg(null);
    setSeatModalQuote(null);
    setBookingBusy(false);

    setPendingCheckout({
      order: {
        title: `${origin.code} ${tripType === 'ROUND_TRIP' ? '⇄' : '→'} ${destination.code} • ${flightNo}`,
        subtitle: `${cabin} • Seat ${seatChoice} • ${passengers} Traveller${passengers > 1 ? 's' : ''}`,
        providerName: quote.providerName,
        accentColor: '#0284C7',
        previewAmountMinor: quote.amountMinor,
        currency: quote.currency,
        fareLines: quote.fareBreakdown?.map((f) => ({
          label: f.label,
          amountMinor: f.amountMinor,
        })),
        createServerBooking: async () => {
          const currentUser = useSessionStore.getState().user;
          if (!currentUser) throw new Error('Sign in required to create flight booking.');
          const booking = await mobileApiRequest<{
            booking: { id: string; clientReference: string; amountMinor: number; currency?: string };
          }>('/bookings', {
            method: 'POST',
            idempotencyKey: `flt-${quote.id.slice(0, 8)}-${Date.now()}`,
            body: {
              quoteId: quote.id,
              contactName: currentUser.displayName,
              contactPhone: currentUser.phoneE164,
              selectedSeats: [seatChoice],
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
      meta: {
        quote,
        tierName: tierObj.name,
        hasTierPreviewAddon,
        dep,
        arr,
        flightNo,
        seat: seatChoice,
      },
    });
  }

  return (
    <View style={styles.root}>
      <StatusBar style="light" />

      {/* Smoothly Appearing Compact Sticky Route Bar */}
      <Reanimated.View
        pointerEvents="box-none"
        style={[
          styles.stickyCompactBar,
          { paddingTop: Math.max(insets.top, 10) + 4 },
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
          <Text style={styles.compactTitle}>
            {origin.code} → {destination.code} • {selectedDateObj.dateShort}
          </Text>
          <Text style={styles.compactSub}>
            {passengers} Adult{passengers > 1 ? 's' : ''} • {cabin} • {sortedQuotes.length} flights
          </Text>
        </View>
        <View style={styles.compactTripBadge}>
          <Text style={styles.compactTripText}>
            {tripType === 'ONE_WAY' ? 'One Way' : 'Return'}
          </Text>
        </View>
      </Reanimated.View>

      <Reanimated.ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 24) + 34 }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={scrollHandler}
      >
        {/* Seamless 7-Stop Aviation Hero Blending Into Soft Cool Canvas */}
        <LinearGradient
          colors={['#06152B', '#0A2547', '#0E4474', '#317DB4', '#92C7E7', '#D9EEF9', '#F4F7FB']}
          locations={[0, 0.2, 0.42, 0.62, 0.78, 0.9, 1]}
          style={[
            styles.heroGradient,
            { paddingTop: Math.max(insets.top, 10) + 4, paddingHorizontal: gutter },
          ]}
        >
          <Reanimated.View style={heroHeaderStyle}>
            <View style={styles.topBar}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Go back"
                onPress={() => router.back()}
                style={styles.backBtn}
              >
                <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
              </Pressable>
              <View style={styles.tripSeg}>
                <Pressable
                  onPress={() => {
                    triggerSelectionHaptic();
                    setTripType('ONE_WAY');
                  }}
                  style={[styles.tripSegBtn, tripType === 'ONE_WAY' && styles.tripSegBtnActive]}
                >
                  <Text
                    style={[styles.tripSegText, tripType === 'ONE_WAY' && styles.tripSegTextActive]}
                  >
                    One Way
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    triggerSelectionHaptic();
                    setTripType('ROUND_TRIP');
                  }}
                  style={[styles.tripSegBtn, tripType === 'ROUND_TRIP' && styles.tripSegBtnActive]}
                >
                  <Text
                    style={[
                      styles.tripSegText,
                      tripType === 'ROUND_TRIP' && styles.tripSegTextActive,
                    ]}
                  >
                    Round Trip
                  </Text>
                </Pressable>
              </View>
              <View style={{ width: 38 }} />
            </View>

            {/* Clean Header with Studio Plane Image Only */}
            <View style={styles.heroTitleRow}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.eyebrow}>DOMESTIC FLIGHTS</Text>
                <Text style={[styles.heroTitle, { fontSize: rf(22) }]}>Find Your Flight</Text>
              </View>
              <Image
                source={CATEGORY_3D_ICONS['travel_flight']!}
                style={{ width: rs(126), height: rs(42) }}
                resizeMode="contain"
              />
            </View>
          </Reanimated.View>

          {/* Flat Bento Airport Search Card */}
          <View style={styles.searchCard}>
            <View style={styles.airportRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Choose departure airport"
                onPress={() => {
                  triggerSelectionHaptic();
                  setPickerTarget('ORIGIN');
                }}
                style={styles.airportBox}
              >
                <Text style={styles.airportMicro}>FROM • TAP TO CHANGE</Text>
                <Text style={[styles.airportCode, { fontSize: rf(23) }]}>{origin.code}</Text>
                <Text style={styles.airportCity} numberOfLines={1}>
                  {origin.city}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Swap origin and destination airports"
                onPress={handleSwapAirports}
                style={styles.swapBtn}
              >
                <Reanimated.View style={swapBtnAnimStyle}>
                  <Ionicons name="swap-horizontal" size={18} color="#0369A1" />
                </Reanimated.View>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Choose destination airport"
                onPress={() => {
                  triggerSelectionHaptic();
                  setPickerTarget('DEST');
                }}
                style={[styles.airportBox, { alignItems: 'flex-end' }]}
              >
                <Text style={styles.airportMicro}>TO • TAP TO CHANGE</Text>
                <Text style={[styles.airportCode, { fontSize: rf(23) }]}>{destination.code}</Text>
                <Text style={styles.airportCity} numberOfLines={1}>
                  {destination.city}
                </Text>
              </Pressable>
            </View>

            <View style={styles.paxCabinRow}>
              <View style={styles.paxControl}>
                <Ionicons name="people-outline" size={15} color="#475569" />
                <Text style={styles.paxLabel}>Pax</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Decrease passengers"
                  onPress={() => {
                    triggerSelectionHaptic();
                    setPassengers((p) => Math.max(1, p - 1));
                  }}
                  style={styles.paxStepBtn}
                >
                  <Text style={styles.paxStepTxt}>−</Text>
                </Pressable>
                <Text style={styles.paxVal}>{passengers}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Increase passengers"
                  onPress={() => {
                    triggerSelectionHaptic();
                    setPassengers((p) => Math.min(6, p + 1));
                  }}
                  style={styles.paxStepBtn}
                >
                  <Text style={styles.paxStepTxt}>+</Text>
                </Pressable>
              </View>

              <View style={styles.cabinPills}>
                {CABIN_CLASSES.map((cls) => (
                  <Pressable
                    key={cls}
                    onPress={() => {
                      triggerSelectionHaptic();
                      setCabin(cls);
                    }}
                    style={[styles.cabinPill, cabin === cls && styles.cabinPillActive]}
                  >
                    <Text style={[styles.cabinPillText, cabin === cls && styles.cabinPillTextActive]}>
                      {cls}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </View>
        </LinearGradient>

        {/* Body Content */}
        <View style={[styles.bodyWrap, { paddingHorizontal: gutter }]}>
          {/* Compact Ixigo-Style Date Fare Strip */}
          <View style={styles.dateFareCard}>
            <View style={styles.dateFareHeader}>
              <Text style={styles.dateFareMonth}>December 2026</Text>
              <Text style={styles.dateFareSub}>{origin.code} → {destination.code}</Text>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.dateFareStrip}
            >
              {resolvedFareCalendar.map((d) => {
                const active = d.iso === selectedDateIso;
                const priceColor = FARE_PRICE_COLOR[d.level];
                const displayRupees = Math.round(d.fareMinor / 100);
                return (
                  <Pressable
                    key={d.iso}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`${d.dow} ${d.dateShort}, fare ₹${displayRupees}`}
                    onPress={() => {
                      triggerSelectionHaptic();
                      setSelectedDateIso(d.iso);
                    }}
                    style={[styles.dateFareCell, active && styles.dateFareCellActive]}
                  >
                    <Text
                      style={[
                        styles.dateFareDay,
                        active && { color: '#0770E3', fontFamily: 'Manrope_800ExtraBold' },
                      ]}
                    >
                      {d.dow}, {d.dateShort.split(' ')[0]}
                    </Text>
                    <Text
                      style={[styles.dateFarePrice, { color: priceColor }]}
                      numberOfLines={1}
                    >
                      ₹{displayRupees.toLocaleString('en-IN')}
                    </Text>
                    {active && <View style={styles.dateActiveBar} />}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* Sort Pills */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.fullBleed}
            contentContainerStyle={styles.sortRow}
          >
            {SORT_OPTIONS.map((opt) => {
              const active = opt === sortBy;
              const label =
                opt === 'CHEAPEST'
                  ? 'Cheapest'
                  : opt === 'FASTEST'
                    ? 'Fastest'
                    : opt === 'MORNING'
                      ? 'Early Departure'
                      : 'Late Departure';
              return (
                <Pressable
                  key={opt}
                  onPress={() => {
                    triggerSelectionHaptic();
                    setSortBy(opt);
                  }}
                  style={[styles.sortChip, active && styles.sortChipActive]}
                >
                  <Text style={[styles.sortChipText, active && styles.sortChipTextActive]}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {errorMsg && (
            <View style={styles.errCard}>
              <Ionicons name="alert-circle" size={17} color="#9E1F1F" />
              <Text style={styles.errText}>{errorMsg}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Retry flight search"
                onPress={() => void loadFlights()}
                style={styles.retryBtn}
              >
                <Text style={styles.retryBtnText}>Retry</Text>
              </Pressable>
            </View>
          )}

          {loading && (
            <View style={styles.loadingCard}>
              <Image
                source={CATEGORY_3D_ICONS['travel_flight']!}
                style={styles.loadingPlaneImg}
                resizeMode="contain"
              />
              <ActivityIndicator size="small" color="#0770E3" />
              <Text style={styles.loadingTitle}>
                Searching {origin.code} → {destination.code} flights for {selectedDateObj.dateShort}...
              </Text>
              <Text style={styles.loadingSub}>
                Comparing fares across IndiGo, Air India, Akasa Air, Air India Express &amp; SpiceJet
              </Text>
            </View>
          )}

          {!loading && !errorMsg && sortedQuotes.length === 0 && (
            <View style={styles.loadingCard}>
              <Image
                source={CATEGORY_3D_ICONS['travel_flight']!}
                style={styles.loadingPlaneImg}
                resizeMode="contain"
              />
              <Text style={styles.loadingTitle}>No flights found for this date</Text>
              <Text style={styles.loadingSub}>
                Try another December date or swap airports to refresh available carriers.
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Refresh flights"
                onPress={() => void loadFlights()}
                style={styles.ixigoBookBtn}
              >
                <Text style={styles.ixigoBookBtnText}>Refresh Flights</Text>
              </Pressable>
            </View>
          )}

          {/* Ixigo-Style Flight Search Result Cards with Large Real Aeroplane Tail Fins */}
          {!loading &&
            sortedQuotes.map((q) => {
              const airlineName = getCleanAirlineName(q);
              const remoteLogo =
                typeof q.metadata['airlineLogoUrl'] === 'string' &&
                !/\.svg($|\?)/i.test(q.metadata['airlineLogoUrl'])
                  ? { uri: q.metadata['airlineLogoUrl'] }
                  : null;
              const tailImg = remoteLogo ?? getAirlineTailAsset(`${airlineName} ${q.title}`);
              const dep = String(q.metadata['departure'] || '07:10');
              const arr = String(q.metadata['arrival'] || '08:25');
              const stops = String(q.metadata['stops'] || 'Non-stop');
              const flightNo = String(q.metadata['flightNo'] || '6E-412');
              const cabinBag = String(q.metadata['cabinBag'] || '7 kg');
              const checkBag = String(q.metadata['checkBag'] || '15 kg');
              const expanded = expandedId === q.id;
              const activeTierId = selectedTierByQuote[q.id] || 'SAVER';
              const activeTier = FARE_TIERS.find((t) => t.id === activeTierId) || FARE_TIERS[0]!;
              const hasTierPreviewAddon = activeTier.extraMinor > 0;
              const displayTotalMinor = user
                ? q.amountMinor
                : q.amountMinor + activeTier.extraMinor * passengers;

              return (
                <LinearGradient
                  key={q.id}
                  colors={['#FFFFFF', '#FAFBFD']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.ixigoCard}
                >
                  {/* Top Row: Large Real Aeroplane Tail (Zero Container Box) + Airline Name & Flight Code */}
                  <View style={styles.ixigoTopRow}>
                    <View style={styles.ixigoCarrierLeft}>
                      <Image
                        source={tailImg}
                        style={{ width: rs(48), height: rs(48) }}
                        resizeMode="contain"
                        accessibilityLabel={`${airlineName} aircraft tail`}
                      />
                      <View style={{ gap: 2 }}>
                        <Text style={styles.ixigoAirlineName} numberOfLines={1}>
                          {airlineName}
                        </Text>
                        <Text style={styles.ixigoFlightCode}>
                          {flightNo} • {cabin}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* Ixigo Signature 4-Column Schedule + Right-Aligned Price Grid */}
                  <View style={styles.ixigoScheduleRow}>
                    <View style={styles.ixigoTimeCol}>
                      <Text style={[styles.ixigoTimeBig, { fontSize: rf(16) }]} numberOfLines={1}>
                        {dep}
                      </Text>
                      <Text style={styles.ixigoAirportCode}>{origin.code}</Text>
                    </View>

                    <View style={styles.ixigoDurCol}>
                      <Text style={styles.ixigoDurText} numberOfLines={1}>
                        {formatDuration(q.estimatedDurationMinutes)}
                      </Text>
                      <View style={styles.ixigoLineWrap}>
                        <View style={styles.ixigoLineDot} />
                        <View style={styles.ixigoLineTrack} />
                        <View style={styles.ixigoLineDot} />
                      </View>
                      <Text style={styles.ixigoStopsText} numberOfLines={1}>
                        {stops}
                      </Text>
                    </View>

                    <View style={styles.ixigoTimeCol}>
                      <Text style={[styles.ixigoTimeBig, { fontSize: rf(16) }]} numberOfLines={1}>
                        {arr}
                      </Text>
                      <Text style={styles.ixigoAirportCode}>{destination.code}</Text>
                    </View>

                    <View style={styles.ixigoPriceCol}>
                      <Text
                        style={[styles.ixigoPrice, { fontSize: rf(16) }]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.78}
                      >
                        {formatInrFromMinor(displayTotalMinor, q.currency)}
                      </Text>
                      <Text style={styles.ixigoPriceHint} numberOfLines={1}>
                        {hasTierPreviewAddon
                          ? user
                            ? `Base • ${activeTier.name}`
                            : activeTier.name
                          : tripType === 'ROUND_TRIP'
                            ? `return • ${passengers} pax`
                            : passengers > 1
                              ? `${passengers} adults`
                              : 'per adult'}
                      </Text>
                    </View>
                  </View>

                  {/* Expandable Ixigo Fare Families & Tax Breakdown */}
                  {expanded && (
                    <View style={styles.expandedPanel}>
                      <Text style={styles.tierHeading}>Fare Options</Text>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{ gap: 8 }}
                      >
                        {FARE_TIERS.map((tier) => {
                          const selected = activeTierId === tier.id;
                          return (
                            <Pressable
                              key={tier.id}
                              onPress={() => {
                                triggerSelectionHaptic();
                                setSelectedTierByQuote((p) => ({ ...p, [q.id]: tier.id }));
                              }}
                              style={[styles.fareFamilyCard, selected && styles.fareFamilyCardActive]}
                            >
                              <Text style={[styles.ffName, selected && { color: '#0770E3' }]}>
                                {tier.name}
                              </Text>
                              <Text style={styles.ffPrice}>
                                {formatInrFromMinor(q.amountMinor + tier.extraMinor * passengers)}
                              </Text>
                              <Text style={styles.ffPerks}>{tier.perks}</Text>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                      <Text style={styles.tierPreviewNote}>
                        Flexi Plus &amp; Super Flex add-ons are demo UI previews; verified bookings settle the server base fare.
                      </Text>

                      <View style={styles.fareTable}>
                        {q.fareBreakdown.map((f) => (
                          <View key={f.code} style={styles.rowBetween}>
                            <Text style={styles.fareRowLabel}>{f.label}</Text>
                            <Text style={styles.fareRowVal}>
                              {formatInrFromMinor(f.amountMinor, f.currency)}
                            </Text>
                          </View>
                        ))}
                      </View>
                      <Text style={styles.policyNote}>{q.cancellationPolicy}</Text>
                    </View>
                  )}

                  {/* Ixigo Bottom Action Footer */}
                  <View style={styles.ixigoFooter}>
                    <View style={styles.baggageGroup}>
                      <View style={styles.bagChip}>
                        <Ionicons name="briefcase-outline" size={11} color="#475569" />
                        <Text style={styles.bagText}>{cabinBag}</Text>
                      </View>
                      <View style={styles.bagChip}>
                        <MaterialCommunityIcons
                          name="bag-suitcase-outline"
                          size={12}
                          color="#475569"
                        />
                        <Text style={styles.bagText}>{checkBag}</Text>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          triggerSelectionHaptic();
                          setExpandedId(expanded ? null : q.id);
                        }}
                        style={styles.viewFaresBtn}
                      >
                        <Text style={styles.viewFaresText}>
                          {expanded ? 'Hide Fares' : 'View Fares'}
                        </Text>
                        <Ionicons
                          name={expanded ? 'chevron-up' : 'chevron-down'}
                          size={13}
                          color="#0770E3"
                        />
                      </Pressable>
                    </View>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Book ${airlineName} ${flightNo}`}
                      onPress={() => {
                        triggerImpactHaptic('light');
                        setPickedSeat('14A');
                        setSeatModalQuote(q);
                      }}
                      style={({ pressed }) => [styles.ixigoBookBtn, pressed && { opacity: 0.88 }]}
                    >
                      <Text style={styles.ixigoBookBtnText}>Book</Text>
                    </Pressable>
                  </View>
                </LinearGradient>
              );
            })}
        </View>
      </Reanimated.ScrollView>

      {/* Searchable Indian Airport Picker Modal */}
      <Modal
        visible={Boolean(pickerTarget)}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setPickerTarget(null)}
      >
        <View style={styles.modalSheet}>
          <View style={[styles.modalHeader, { paddingTop: Math.max(insets.top, 14) }]}>
            <Text style={styles.modalTitle}>
              Select {pickerTarget === 'ORIGIN' ? 'Departure' : 'Destination'} Airport
            </Text>
            <Pressable onPress={() => setPickerTarget(null)} style={styles.modalCloseBtn}>
              <Ionicons name="close" size={20} color="#0F172A" />
            </Pressable>
          </View>
          <View style={styles.airportSearchWrap}>
            <Ionicons name="search" size={17} color="#64748B" />
            <TextInput
              value={airportQuery}
              onChangeText={setAirportQuery}
              placeholder="Search city or IATA code (e.g. COK, BLR, BOM)"
              placeholderTextColor="#94A3B8"
              style={styles.airportSearchInput}
              autoFocus
            />
          </View>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 8 }}>
            {filteredAirports.map((ap) => (
              <Pressable
                key={ap.code}
                onPress={() => handlePickAirport(ap)}
                style={({ pressed }) => [
                  styles.airportItemRow,
                  pressed && { backgroundColor: '#EFF6FF' },
                ]}
              >
                <Image
                  source={AIRPORT_LOGOS[ap.code]!}
                  style={styles.airportLogoRaw}
                  resizeMode="contain"
                  accessibilityLabel={`${ap.airport} logo`}
                />
                <View style={{ flex: 1 }}>
                  <View style={styles.airportItemTop}>
                    <Text style={styles.airportItemCity}>{ap.city}</Text>
                    <Text style={styles.airportCodeInline}>{ap.code}</Text>
                  </View>
                  <Text style={styles.airportItemName}>{ap.airport}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Modal>

      {/* Interactive Aircraft Cabin Seat Picker Modal */}
      <Modal
        visible={Boolean(seatModalQuote)}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setSeatModalQuote(null)}
      >
        <View style={styles.cabinModalRoot}>
          <View style={[styles.cabinHeader, { paddingTop: Math.max(insets.top, 14) }]}>
            <Pressable onPress={() => setSeatModalQuote(null)} style={styles.backBtn}>
              <Ionicons name="close" size={20} color="#FFFFFF" />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text style={styles.cabinTitle}>
                Pick Aircraft Seat • {origin.code} → {destination.code}
              </Text>
              <Text style={styles.cabinSub}>
                {seatModalQuote ? getCleanAirlineName(seatModalQuote) : ''} • Seat {pickedSeat}{' '}
                selected
              </Text>
            </View>
          </View>

          <ScrollView contentContainerStyle={styles.cabinScroll} showsVerticalScrollIndicator={false}>
            <View style={styles.fuselage}>
              <View style={styles.cockpitNose}>
                <Ionicons
                  name="airplane"
                  size={22}
                  color="#38BDF8"
                  style={{ transform: [{ rotate: '-90deg' }] }}
                />
                <Text style={styles.cockpitText}>FRONT OF CABIN • A320neo</Text>
              </View>

              <View style={styles.colHeaders}>
                {['A', 'B', 'C', '', 'D', 'E', 'F'].map((col, idx) => (
                  <Text
                    key={`${col}-${idx}`}
                    style={[styles.colLetter, { width: col === '' ? 22 : planeSeatSize }]}
                  >
                    {col}
                  </Text>
                ))}
              </View>

              {CABIN_ROWS.map((r) => (
                <View key={r.row} style={styles.cabinRowBlock}>
                  <Text style={styles.cabinRowTag}>{r.tag}</Text>
                  <View style={styles.cabinSeatsLine}>
                    {['A', 'B', 'C', 'AISLE', 'D', 'E', 'F'].map((col) => {
                      if (col === 'AISLE') {
                        return (
                          <Text key="aisle" style={[styles.aisleNum, { width: 22 }]}>
                            {r.row}
                          </Text>
                        );
                      }
                      const seatId = `${r.row}${col}`;
                      const occ = r.occupied.includes(seatId);
                      const picked = pickedSeat === seatId;
                      return (
                        <Pressable
                          key={seatId}
                          disabled={occ}
                          onPress={() => {
                            triggerSelectionHaptic();
                            setPickedSeat(seatId);
                          }}
                          style={[
                            styles.planeSeat,
                            { width: planeSeatSize, height: planeSeatSize + 2 },
                            occ && styles.planeSeatOcc,
                            picked && styles.planeSeatPicked,
                          ]}
                        >
                          <Text
                            style={[
                              styles.planeSeatTxt,
                              occ && { color: '#475569' },
                              picked && { color: '#FFFFFF' },
                            ]}
                          >
                            {col}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ))}
            </View>
          </ScrollView>

          <View style={[styles.cabinFooter, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cabinFootLabel}>SELECTED SEAT</Text>
              <Text style={styles.cabinFootVal}>
                {pickedSeat} (
                {pickedSeat.endsWith('A') || pickedSeat.endsWith('F')
                  ? 'Window'
                  : pickedSeat.endsWith('C') || pickedSeat.endsWith('D')
                    ? 'Aisle'
                    : 'Middle'}
                )
              </Text>
              {seatModalQuote && (() => {
                const modalTier =
                  FARE_TIERS.find(
                    (t) => t.id === (selectedTierByQuote[seatModalQuote.id] || 'SAVER'),
                  ) || FARE_TIERS[0]!;
                return (
                  <>
                    <Text style={styles.cabinFootFare} numberOfLines={1}>
                      {user
                        ? `Verified base fare: ${formatInrFromMinor(seatModalQuote.amountMinor, seatModalQuote.currency)}`
                        : `Demo preview: ${formatInrFromMinor(
                            seatModalQuote.amountMinor + modalTier.extraMinor * passengers,
                            seatModalQuote.currency,
                          )}`}
                    </Text>
                    {user && modalTier.extraMinor > 0 && (
                      <Text style={styles.cabinFootPreviewHint} numberOfLines={1}>
                        {modalTier.name} add-on is a demo UI preview
                      </Text>
                    )}
                  </>
                );
              })()}
            </View>
            <Pressable
              disabled={bookingBusy}
              onPress={() => void finalizeFlightBooking()}
              style={({ pressed }) => [styles.confirmFlightBtn, pressed && { opacity: 0.9 }]}
            >
              <Text style={styles.confirmFlightTxt}>
                {bookingBusy ? 'Issuing Pass...' : 'Issue Boarding Pass'}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Custom Cashfree Element Checkout */}
      <SutraCashfreeCheckoutModal
        visible={Boolean(pendingCheckout)}
        order={pendingCheckout?.order ?? null}
        onClose={() => setPendingCheckout(null)}
        onSuccess={(verified) => {
          const meta = pendingCheckout?.meta;
          setPendingCheckout(null);
          void queryClient.invalidateQueries({ queryKey: ['mobile-bookings'] });
          if (!meta) return;
          const returnDateLabel =
            tripType === 'ROUND_TRIP'
              ? ` • Ret ${computeReturnIso(selectedDateIso, 3).slice(8)} Dec`
              : '';
          const currentUser = useSessionStore.getState().user;
          setConfirmedPass({
            kind: 'FLIGHT',
            mode: meta.quote.mode,
            headline: 'Boarding Pass Issued!',
            subheadline: `${origin.code} ${tripType === 'ROUND_TRIP' ? '⇄' : '→'} ${destination.code} • ${meta.flightNo} • ${meta.tierName}`,
            referenceCode: verified.pnrOrVoucherCode || verified.clientReference,
            primaryBadge: `${origin.code} ✈ ${destination.code}`,
            amountMinor: verified.amountMinor,
            currency: verified.currency,
            fields: [
              {
                label: 'Passenger',
                value: `${currentUser?.displayName || 'Traveller'}${passengers > 1 ? ` +${passengers - 1}` : ''}`,
              },
              { label: 'Flight / Class', value: `${meta.flightNo} • ${cabin}` },
              {
                label: 'Travel Date',
                value: `${selectedDateObj.dow}, ${selectedDateObj.dateShort} 2026${returnDateLabel}`,
              },
              { label: 'Timing', value: `${meta.dep} → ${meta.arr}` },
              { label: 'Seat & Gate', value: `${meta.seat} • Gate G07` },
              {
                label: 'Payment Ref',
                value: verified.gatewayPaymentRef || verified.gatewayOrderRef,
              },
            ],
            footerNote: `Verified via Cashfree PG • Saved in Passbook. Carry valid Govt ID.`,
          });
        }}
      />

      {/* Apple-Wallet Digital Boarding Pass */}
      <BookingSuccessModal
        visible={Boolean(confirmedPass)}
        ticket={confirmedPass}
        onClose={() => setConfirmedPass(null)}
        onViewBookings={() => router.push('/(tabs)/bookings')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F4F7FB' },
  scroll: { flex: 1 },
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
    backgroundColor: 'rgba(6, 21, 43, 0.97)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  compactBackBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactTitle: { color: '#FFFFFF', fontSize: 14, fontFamily: 'Manrope_800ExtraBold' },
  compactSub: { color: '#BAE6FD', fontSize: 11.5, fontFamily: 'Manrope_500Medium' },
  compactTripBadge: {
    backgroundColor: 'rgba(56, 189, 248, 0.2)',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  compactTripText: { color: '#7DD3FC', fontSize: 10.5, fontFamily: 'Manrope_800ExtraBold' },

  heroGradient: { paddingHorizontal: 16, paddingBottom: 16, gap: 14 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tripSeg: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: radii.pill,
    padding: 3,
  },
  tripSegBtn: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: radii.pill },
  tripSegBtnActive: { backgroundColor: '#FFFFFF' },
  tripSegText: { color: 'rgba(255,255,255,0.85)', fontSize: 11.5, fontFamily: 'Manrope_700Bold' },
  tripSegTextActive: { color: '#06152B' },

  heroTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  eyebrow: { color: '#7DD3FC', fontSize: 10, fontFamily: 'Manrope_800ExtraBold', letterSpacing: 0.9 },
  heroTitle: { color: '#FFFFFF', fontSize: 26, fontFamily: 'Manrope_800ExtraBold', letterSpacing: -0.5 },
  heroPlaneImg: { width: 142, height: 48 },

  searchCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 12,
  },
  airportRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  airportBox: { flex: 1, gap: 1 },
  airportMicro: {
    fontSize: 8.5,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#0284C7',
    letterSpacing: 0.6,
  },
  airportCode: {
    fontSize: 27,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#0F172A',
    letterSpacing: 0.4,
  },
  airportCity: { fontSize: 12, fontFamily: 'Manrope_600SemiBold', color: '#475569' },
  swapBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#E0F2FE',
    borderWidth: 1,
    borderColor: '#BAE6FD',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 8,
  },

  paxCabinRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 8,
  },
  paxControl: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  paxLabel: { fontSize: 12, fontFamily: 'Manrope_700Bold', color: '#475569' },
  paxStepBtn: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  paxStepTxt: { fontSize: 15, fontFamily: 'Manrope_800ExtraBold', color: '#0F172A' },
  paxVal: { fontSize: 13.5, fontFamily: 'Manrope_800ExtraBold', color: '#0F172A', minWidth: 16, textAlign: 'center' },
  cabinPills: { flexDirection: 'row', gap: 5 },
  cabinPill: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  cabinPillActive: { backgroundColor: '#EFF6FF', borderColor: '#0770E3' },
  cabinPillText: { fontSize: 10.5, fontFamily: 'Manrope_700Bold', color: '#64748B' },
  cabinPillTextActive: { color: '#0770E3' },

  bodyWrap: { paddingHorizontal: 14, gap: 12 },
  fullBleed: { marginHorizontal: -14 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },

  // Compact Ixigo Date Fare Strip
  dateFareCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingTop: 9,
    paddingBottom: 9,
    gap: 7,
  },
  dateFareHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    gap: 8,
  },
  dateFareMonth: { fontSize: 12, fontFamily: 'Manrope_800ExtraBold', color: '#0F172A' },
  dateFareSub: { fontSize: 11, fontFamily: 'Manrope_600SemiBold', color: '#64748B' },
  dateFareStrip: { paddingHorizontal: 12, gap: 7 },
  dateFareCell: {
    minWidth: 68,
    alignItems: 'center',
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    gap: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  dateFareCellActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#0770E3',
    borderWidth: 1.5,
  },
  dateFareDay: { fontSize: 10.5, fontFamily: 'Manrope_700Bold', color: '#475569' },
  dateFarePrice: {
    fontSize: 12,
    fontFamily: 'Manrope_800ExtraBold',
    fontVariant: ['tabular-nums'],
  },
  dateActiveBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 2.5,
    backgroundColor: '#0770E3',
  },

  sortRow: { paddingHorizontal: 14, gap: 8 },
  sortChip: {
    backgroundColor: '#FFFFFF',
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  sortChipActive: { backgroundColor: '#0F172A', borderColor: '#0F172A' },
  sortChipText: { fontSize: 12, fontFamily: 'Manrope_700Bold', color: '#334155' },
  sortChipTextActive: { color: '#FFFFFF' },

  errCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FDECEC',
    borderRadius: 14,
    padding: 12,
  },
  errText: { flex: 1, fontSize: 12.5, fontFamily: 'Manrope_700Bold', color: '#9E1F1F' },
  retryBtn: {
    backgroundColor: '#9E1F1F',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  retryBtnText: { color: '#FFFFFF', fontSize: 11.5, fontFamily: 'Manrope_800ExtraBold' },

  loadingCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  loadingPlaneImg: { width: 112, height: 38 },
  loadingTitle: {
    color: '#0F172A',
    fontSize: 14,
    fontFamily: 'Manrope_800ExtraBold',
    textAlign: 'center',
  },
  loadingSub: {
    color: '#64748B',
    fontSize: 11.5,
    fontFamily: 'Manrope_500Medium',
    textAlign: 'center',
  },

  // Ixigo Search Result Flight Card (Flat, Zero Shadows, Real Aeroplane Tail)
  ixigoCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E3E9F2',
    padding: 14,
    gap: 11,
  },
  ixigoTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  ixigoCarrierLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    flex: 1,
  },
  tailFrame: {
    width: 56,
    height: 56,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#ECEFF4',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    padding: 2,
  },
  tailImg: { width: 50, height: 50 },
  ixigoAirlineName: { fontSize: 14.5, fontFamily: 'Manrope_800ExtraBold', color: '#0F172A' },
  ixigoFlightCode: { fontSize: 11.5, fontFamily: 'Manrope_500Medium', color: '#64748B' },

  ixigoScheduleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 5,
  },
  ixigoTimeCol: { minWidth: 50 },
  ixigoTimeBig: {
    fontSize: 17.5,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#0F172A',
    fontVariant: ['tabular-nums'],
  },
  ixigoAirportCode: { fontSize: 11.5, fontFamily: 'Manrope_600SemiBold', color: '#64748B' },
  ixigoDurCol: { flex: 1, alignItems: 'center', gap: 3, paddingHorizontal: 3, minWidth: 66 },
  ixigoDurText: { fontSize: 11, fontFamily: 'Manrope_600SemiBold', color: '#475569' },
  ixigoLineWrap: { flexDirection: 'row', alignItems: 'center', width: '100%' },
  ixigoLineDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: '#94A3B8' },
  ixigoLineTrack: { flex: 1, height: 1.5, backgroundColor: '#CBD5E1' },
  ixigoStopsText: { fontSize: 10.5, fontFamily: 'Manrope_700Bold', color: '#15803D' },
  ixigoPriceCol: { alignItems: 'flex-end', minWidth: 78, maxWidth: 108 },
  ixigoPrice: {
    fontSize: 17.5,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#0F172A',
    fontVariant: ['tabular-nums'],
  },
  ixigoPriceHint: { fontSize: 10, fontFamily: 'Manrope_500Medium', color: '#64748B' },

  expandedPanel: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 11,
    gap: 9,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tierHeading: { fontSize: 11.5, fontFamily: 'Manrope_800ExtraBold', color: '#334155' },
  fareFamilyCard: {
    width: 128,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 9,
    gap: 3,
  },
  fareFamilyCardActive: { borderColor: '#0770E3', backgroundColor: '#EFF6FF' },
  ffName: { fontSize: 12, fontFamily: 'Manrope_800ExtraBold', color: '#0F172A' },
  ffPrice: {
    fontSize: 13.5,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#0F172A',
    fontVariant: ['tabular-nums'],
  },
  ffPerks: { fontSize: 10, fontFamily: 'Manrope_500Medium', color: '#64748B' },
  tierPreviewNote: { fontSize: 10.5, fontFamily: 'Manrope_500Medium', color: '#64748B', lineHeight: 14 },
  fareTable: { borderTopWidth: 1, borderTopColor: '#E2E8F0', paddingTop: 8, gap: 5 },
  fareRowLabel: { fontSize: 11.5, fontFamily: 'Manrope_500Medium', color: '#475569' },
  fareRowVal: {
    fontSize: 11.5,
    fontFamily: 'Manrope_700Bold',
    color: '#0F172A',
    fontVariant: ['tabular-nums'],
  },
  policyNote: { fontSize: 11, fontFamily: 'Manrope_500Medium', color: '#64748B', lineHeight: 15 },

  ixigoFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 8,
  },
  baggageGroup: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, flexWrap: 'wrap' },
  bagChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#F1F5F9',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 3.5,
  },
  bagText: { fontSize: 10.5, fontFamily: 'Manrope_600SemiBold', color: '#475569' },
  viewFaresBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 3, paddingHorizontal: 4 },
  viewFaresText: { fontSize: 11.5, fontFamily: 'Manrope_700Bold', color: '#0770E3' },
  ixigoBookBtn: {
    backgroundColor: '#EC5B24',
    borderRadius: 10,
    paddingHorizontal: 22,
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ixigoBookBtnText: { color: '#FFFFFF', fontSize: 13.5, fontFamily: 'Manrope_800ExtraBold' },

  // Airport Picker Modal
  modalSheet: { flex: 1, backgroundColor: '#FFFFFF' },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  modalTitle: { fontSize: 17, fontFamily: 'Manrope_800ExtraBold', color: '#0F172A' },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  airportSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 12,
    backgroundColor: '#F1F5F9',
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 46,
  },
  airportSearchInput: { flex: 1, fontSize: 14, fontFamily: 'Manrope_600SemiBold', color: '#0F172A' },
  airportItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  airportLogoRaw: {
    width: 50,
    height: 36,
  },
  airportItemTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  airportCodeInline: { fontSize: 12, fontFamily: 'Manrope_800ExtraBold', color: '#0369A1' },
  airportItemCity: { fontSize: 14.5, fontFamily: 'Manrope_800ExtraBold', color: '#0F172A' },
  airportItemName: { fontSize: 11.5, fontFamily: 'Manrope_500Medium', color: '#64748B' },

  // Cabin Seat Modal
  cabinModalRoot: { flex: 1, backgroundColor: '#06152B' },
  cabinHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  cabinTitle: { color: '#FFFFFF', fontSize: 16, fontFamily: 'Manrope_800ExtraBold' },
  cabinSub: { color: '#94A3B8', fontSize: 12, fontFamily: 'Manrope_500Medium' },
  cabinScroll: { padding: 18, alignItems: 'center' },
  fuselage: {
    width: '100%',
    backgroundColor: '#0E2444',
    borderTopLeftRadius: 96,
    borderTopRightRadius: 96,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    borderWidth: 1.5,
    borderColor: 'rgba(125, 211, 252, 0.25)',
    paddingTop: 28,
    paddingBottom: 24,
    paddingHorizontal: 16,
    gap: 16,
  },
  cockpitNose: { alignItems: 'center', gap: 6, marginBottom: 4 },
  cockpitText: {
    color: '#7DD3FC',
    fontSize: 10,
    fontFamily: 'Manrope_800ExtraBold',
    letterSpacing: 1.2,
  },
  colHeaders: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 6 },
  colLetter: {
    width: 36,
    textAlign: 'center',
    color: '#94A3B8',
    fontSize: 12,
    fontFamily: 'Manrope_800ExtraBold',
  },
  cabinRowBlock: { gap: 8 },
  cabinRowTag: {
    color: '#38BDF8',
    fontSize: 9.5,
    fontFamily: 'Manrope_800ExtraBold',
    textAlign: 'center',
    letterSpacing: 0.7,
  },
  cabinSeatsLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  aisleNum: {
    width: 28,
    textAlign: 'center',
    color: '#64748B',
    fontSize: 12,
    fontFamily: 'Manrope_800ExtraBold',
  },
  planeSeat: {
    width: 38,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#16355F',
    borderWidth: 1.4,
    borderColor: '#38BDF8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  planeSeatOcc: { backgroundColor: '#0A1930', borderColor: '#1E293B', opacity: 0.45 },
  planeSeatPicked: { backgroundColor: '#0284C7', borderColor: '#BAE6FD' },
  planeSeatTxt: { color: '#E0F2FE', fontSize: 12, fontFamily: 'Manrope_800ExtraBold' },
  cabinFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 14,
    backgroundColor: '#0B1E3B',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  cabinFootLabel: {
    color: '#7DD3FC',
    fontSize: 9.5,
    fontFamily: 'Manrope_800ExtraBold',
    letterSpacing: 0.6,
  },
  cabinFootVal: { color: '#FFFFFF', fontSize: 14.5, fontFamily: 'Manrope_800ExtraBold' },
  cabinFootFare: {
    color: '#BAE6FD',
    fontSize: 11.5,
    fontFamily: 'Manrope_600SemiBold',
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  cabinFootPreviewHint: {
    color: '#94A3B8',
    fontSize: 10,
    fontFamily: 'Manrope_500Medium',
    marginTop: 1,
  },
  confirmFlightBtn: {
    backgroundColor: '#EC5B24',
    borderRadius: 14,
    paddingHorizontal: 20,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmFlightTxt: { color: '#FFFFFF', fontSize: 14, fontFamily: 'Manrope_800ExtraBold' },
});
