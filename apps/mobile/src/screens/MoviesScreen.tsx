import React, { useEffect, useMemo, useState } from 'react';
import {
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
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient as SvgGrad, Path, Stop } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatInrFromMinor, radii } from '@sutra/design-system';
import type { QuoteItemView } from '@sutra/contracts';
import { BRAND_LOGOS, FEATURED_MOVIES, getCompanyLogo } from '../lib/media';
import {
  fetchLiveMoviesForMobile,
  type EnrichedMovieItem,
} from '../lib/tmdbMovies';
import { mobileApiRequest } from '../lib/api';
import { useSessionStore } from '../store/session.store';
import { BookingSuccessModal, type TicketPassPayload } from '../components/BookingSuccessModal';
import {
  SutraCashfreeCheckoutModal,
  type CashfreeCheckoutOrderRequest,
} from '../components/SutraCashfreeCheckoutModal';
import { CoverImage } from '../components/CoverImage';
import { triggerImpactHaptic, triggerSelectionHaptic } from '../lib/haptics';
import { useResponsive } from '../lib/responsive';

const MODE_SEGMENTS = ['All', 'Malayalam', 'Hollywood', 'IMAX', '4K ATMOS'] as const;

const UPCOMING_DATES = [
  { key: 'today', dow: 'THU', day: '17', mon: 'DEC', label: 'Today' },
  { key: 'fri', dow: 'FRI', day: '18', mon: 'DEC', label: 'Tomorrow' },
  { key: 'sat', dow: 'SAT', day: '19', mon: 'DEC', label: 'Sat, 19 Dec' },
  { key: 'sun', dow: 'SUN', day: '20', mon: 'DEC', label: 'Sun, 20 Dec' },
  { key: 'mon', dow: 'MON', day: '21', mon: 'DEC', label: 'Mon, 21 Dec' },
];

const SNACK_COMBOS = [
  {
    id: 'popcorn-combo',
    name: 'Caramel Popcorn + Cola',
    sub: 'Regular Tub • 250ml',
    priceMinor: 24000,
    photo: 'https://images.unsplash.com/photo-1585647347384-2593bc35786b?auto=format&fit=crop&w=240&q=80',
  },
  {
    id: 'coffee-combo',
    name: 'Artisan Cold Brew & Muffin',
    sub: 'Lounge Special',
    priceMinor: 19000,
    photo: 'https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=240&q=80',
  },
];

interface SeatTier {
  tier: string;
  priceMinor: number;
  rows: Array<{ label: string; seats: number[]; sold: number[] }>;
}

const SEAT_TIERS: SeatTier[] = [
  {
    tier: 'RECLINER LOUNGE',
    priceMinor: 48000,
    rows: [{ label: 'A', seats: [1, 2, 3, 4, 5, 6], sold: [3, 4] }],
  },
  {
    tier: 'PRIME CENTER',
    priceMinor: 31000,
    rows: [
      { label: 'D', seats: [1, 2, 3, 4, 5, 6, 7, 8], sold: [4, 5] },
      { label: 'E', seats: [1, 2, 3, 4, 5, 6, 7, 8], sold: [2, 7] },
    ],
  },
  {
    tier: 'CLASSIC',
    priceMinor: 22000,
    rows: [
      { label: 'G', seats: [1, 2, 3, 4, 5, 6, 7, 8], sold: [1, 8] },
      { label: 'H', seats: [1, 2, 3, 4, 5, 6, 7, 8], sold: [3, 4, 5] },
    ],
  },
];

const MOVIE_EDITORIAL: Record<string, { likedPct: string; audioSpec: string; synopsis: string }> = {
  'avengers-doomsday': {
    likedPct: '96% Liked',
    audioSpec: 'IMAX 3D • 12-Ch Laser',
    synopsis: 'When Doctor Doom triggers a catastrophic multiversal collapse, the Avengers, Fantastic Four & X-Men unite in December 2026’s biggest IMAX spectacle.',
  },
  'mayan-chapter-1': {
    likedPct: '93% Liked',
    audioSpec: 'Dolby Atmos • 4K Laser',
    synopsis: 'Jayasurya stars as a sharp police investigator drawn into ancient occult shadows across rural Kerala in this acclaimed December 2026 Malayalam thriller.',
  },
  'dune-part-three': {
    likedPct: '97% Liked',
    audioSpec: 'IMAX 2D • Filmed for IMAX',
    synopsis: 'Denis Villeneuve concludes the epic Arrakis trilogy as Emperor Paul Atreides confronts shifting prophecies, political conspiracies & desert insurgencies.',
  },
  athimanoharam: {
    likedPct: '95% Liked',
    audioSpec: 'Dolby Atmos • Malayalam',
    synopsis: 'Mohanlal and Meera Jasmine reunite under Tharun Moorthy’s direction in a heartfelt Kerala Christmas 2026 police procedural family drama.',
  },
  'jumanji-open-world': {
    likedPct: '90% Liked',
    audioSpec: 'IMAX 3D • Dolby Atmos',
    synopsis: 'The game escapes the console into the real world as Dwayne Johnson, Jack Black, Kevin Hart & Karen Gillan race to save reality this holiday season.',
  },
  'many-many-happy-returns': {
    likedPct: '89% Liked',
    audioSpec: 'Dolby 7.1 • Malayalam',
    synopsis: 'Kalidas Jayaram and Lal headline Ahammed Khabeer’s warm, crowd-pleasing December 2026 Malayalam comedy drama set in Kochi.',
  },
};

interface ActiveShowtimeSelection {
  movie: EnrichedMovieItem;
  cinemaName: string;
  time: string;
  format: string;
  baseSlotPriceMinor: number;
}

const COLLAPSE_DISTANCE = 92;

export function MoviesScreen({ initialMovieId }: { initialMovieId?: string } = {}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, gutter, rf } = useResponsive();
  const { city, user } = useSessionStore();

  const posterW = Math.round(Math.min(140, width * 0.36));
  const posterH = Math.round(posterW * 1.5);
  const showtimeTileW = Math.floor((width - gutter * 2 - 28 - 16) / 3);
  const cinemaSeatW = Math.max(25, Math.min(31, Math.floor((width - 78) / 8) - 5));
  const reclinerSeatW = Math.max(33, Math.min(40, Math.floor((width - 72) / 6) - 6));

  const [formatFilter, setFormatFilter] = useState<(typeof MODE_SEGMENTS)[number]>('All');
  const [searchOpen, setSearchOpen] = useState(false);
  const [movieQuery, setMovieQuery] = useState('');
  const [moviesCatalog, setMoviesCatalog] = useState<EnrichedMovieItem[]>(FEATURED_MOVIES);
  const [tmdbAttribution, setTmdbAttribution] = useState(
    'This product uses the TMDB API but is not endorsed or certified by TMDB.',
  );
  const [moviesLoading, setMoviesLoading] = useState(false);
  const [selectedDateKey, setSelectedDateKey] = useState(UPCOMING_DATES[0]!.key);
  const [selectedMovieId, setSelectedMovieId] = useState(
    initialMovieId || FEATURED_MOVIES[0]!.id,
  );

  useEffect(() => {
    if (initialMovieId) {
      setSelectedMovieId(initialMovieId);
      setFormatFilter('All');
    }
  }, [initialMovieId]);

  // Fetch live Malayalam & Hollywood movies (plus debounced live TMDB search)
  useEffect(() => {
    let active = true;
    const trimmed = movieQuery.trim();
    const delay = trimmed.length >= 2 ? 320 : 0;
    const timer = setTimeout(() => {
      setMoviesLoading(true);
      fetchLiveMoviesForMobile({ query: trimmed.length >= 2 ? trimmed : undefined })
        .then((res) => {
          if (!active) return;
          setMoviesCatalog(res.movies);
          setTmdbAttribution(res.attribution);
          setSelectedMovieId((prev) =>
            res.movies.some((m) => m.id === prev) ? prev : res.movies[0]?.id || prev,
          );
        })
        .finally(() => {
          if (active) setMoviesLoading(false);
        });
    }, delay);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [movieQuery]);

  const [apiQuotes, setApiQuotes] = useState<QuoteItemView[]>([]);
  const [externalHandoffs, setExternalHandoffs] = useState<QuoteItemView[]>([]);

  // Seat Picker Modal state
  const [activeSlot, setActiveSlot] = useState<ActiveShowtimeSelection | null>(null);
  const [selectedSeats, setSelectedSeats] = useState<Array<{ code: string; priceMinor: number; tier: string }>>([]);
  const [snackCart, setSnackCart] = useState<Record<string, number>>({});
  const [bookingBusy, setBookingBusy] = useState(false);
  const [confirmedTicket, setConfirmedTicket] = useState<TicketPassPayload | null>(null);
  const [pendingCheckout, setPendingCheckout] = useState<{
    order: CashfreeCheckoutOrderRequest;
    meta: {
      movieTitle: string;
      format: string;
      cinemaName: string;
      dateLabel: string;
      time: string;
      seatCodes: string[];
      snackCount: number;
    };
  } | null>(null);

  const scrollY = useSharedValue(0);
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollY.value = e.contentOffset.y;
    },
  });

  const compactBarStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [COLLAPSE_DISTANCE * 0.55, COLLAPSE_DISTANCE], [0, 1], Extrapolation.CLAMP),
    transform: [
      {
        translateY: interpolate(
          scrollY.value,
          [COLLAPSE_DISTANCE * 0.55, COLLAPSE_DISTANCE],
          [-12, 0],
          Extrapolation.CLAMP,
        ),
      },
    ],
  }));

  const heroHeaderStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, COLLAPSE_DISTANCE * 0.9], [1, 0], Extrapolation.CLAMP),
    transform: [
      {
        translateY: interpolate(scrollY.value, [0, COLLAPSE_DISTANCE], [0, -18], Extrapolation.CLAMP),
      },
    ],
  }));

  useEffect(() => {
    let mounted = true;
    mobileApiRequest<{
      comparableQuotes?: QuoteItemView[];
      externalHandoffs?: QuoteItemView[];
      hostedCheckoutQuotes?: QuoteItemView[];
    }>('/searches', {
      method: 'POST',
      body: {
        categoryCode: 'entertainment',
        origin: { name: city },
        passengers: 1,
      },
    })
      .then((res) => {
        if (!mounted) return;
        const all = [
          ...(res.hostedCheckoutQuotes || []),
          ...(res.comparableQuotes || []),
          ...(res.externalHandoffs || []),
        ];
        setApiQuotes(all.filter((q) => q.supportsHostedCheckout));
        setExternalHandoffs(
          (res.externalHandoffs || []).filter((q) => q.mode === 'DEEPLINK' && Boolean(q.deepLinkUrl)),
        );
      })
      .catch(() => {
        /* fallback gracefully to local cinema fixtures */
      });
    return () => {
      mounted = false;
    };
  }, [city]);

  const filteredMovies = useMemo(() => {
    const q = movieQuery.trim().toLowerCase();
    return moviesCatalog.filter((m) => {
      const matchesFormat =
        formatFilter === 'All'
          ? true
          : formatFilter === 'Malayalam' || formatFilter === 'Hollywood'
            ? m.industry === formatFilter
            : m.formats.some((f) => f.toUpperCase().includes(formatFilter.toUpperCase()));
      if (!matchesFormat) return false;
      if (!q || q.length >= 2) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.genre.toLowerCase().includes(q) ||
        m.language.toLowerCase().includes(q) ||
        m.industry.toLowerCase().includes(q) ||
        m.cinemas.some((c) => c.name.toLowerCase().includes(q))
      );
    });
  }, [formatFilter, movieQuery, moviesCatalog]);

  const activeMovie: EnrichedMovieItem =
    filteredMovies.find((m) => m.id === selectedMovieId) ||
    filteredMovies[0] ||
    moviesCatalog[0] ||
    FEATURED_MOVIES[0]!;

  const fallbackEditorial = MOVIE_EDITORIAL[activeMovie.id] || MOVIE_EDITORIAL['avengers-doomsday']!;
  const editorial = {
    audioSpec: activeMovie.audioSpec || fallbackEditorial.audioSpec,
    synopsis: activeMovie.synopsis || fallbackEditorial.synopsis,
  };

  async function openMovieTrailer(movie: EnrichedMovieItem) {
    triggerImpactHaptic('light');
    if (movie.trailerUrl) {
      await Linking.openURL(movie.trailerUrl);
      return;
    }
    if (movie.tmdbId) {
      try {
        const res = await mobileApiRequest<{ trailerUrl?: string | null }>(
          `/movies/${movie.tmdbId}/trailer`,
        );
        if (res.trailerUrl) {
          await Linking.openURL(res.trailerUrl);
          return;
        }
      } catch {
        /* ignore and fall back to YouTube trailer query */
      }
    }
    await Linking.openURL(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(`${movie.title} official trailer`)}`,
    );
  }
  const activeDate = UPCOMING_DATES.find((d) => d.key === selectedDateKey) || UPCOMING_DATES[0]!;

  function toggleSeat(code: string, priceMinor: number, tier: string) {
    triggerSelectionHaptic();
    setSelectedSeats((prev) => {
      const exists = prev.some((s) => s.code === code);
      if (exists) return prev.filter((s) => s.code !== code);
      if (prev.length >= 6) return prev;
      return [...prev, { code, priceMinor, tier }];
    });
  }

  function autoPickBestSeats() {
    triggerImpactHaptic('medium');
    setSelectedSeats([
      { code: 'E4', priceMinor: 31000, tier: 'PRIME CENTER' },
      { code: 'E5', priceMinor: 31000, tier: 'PRIME CENTER' },
    ]);
  }

  const seatsSubtotalMinor = selectedSeats.reduce((sum, s) => sum + s.priceMinor, 0);
  const snacksSubtotalMinor = SNACK_COMBOS.reduce(
    (sum, s) => sum + (snackCart[s.id] || 0) * s.priceMinor,
    0,
  );
  const convenienceFeeMinor = selectedSeats.length > 0 ? selectedSeats.length * 3500 : 0;
  const grandTotalMinor = seatsSubtotalMinor + snacksSubtotalMinor + convenienceFeeMinor;

  function confirmMovieSeats() {
    if (!activeSlot || selectedSeats.length === 0) return;
    const slotSnapshot = activeSlot;
    const seatCodes = selectedSeats.map((s) => s.code);
    const snackCount = Object.values(snackCart).reduce((a, b) => a + b, 0);
    const totalPreview = grandTotalMinor;
    const seatsSub = seatsSubtotalMinor;
    const snacksSub = snacksSubtotalMinor;
    const convSub = convenienceFeeMinor;
    const dateLabel = activeDate.label;

    setBookingBusy(false);
    setActiveSlot(null);
    setSelectedSeats([]);
    setSnackCart({});

    setPendingCheckout({
      meta: {
        movieTitle: slotSnapshot.movie.title,
        format: slotSnapshot.format,
        cinemaName: slotSnapshot.cinemaName,
        dateLabel,
        time: slotSnapshot.time,
        seatCodes,
        snackCount,
      },
      order: {
        title: `${slotSnapshot.movie.title} (${slotSnapshot.format})`,
        subtitle: `${slotSnapshot.cinemaName} • ${dateLabel}, ${slotSnapshot.time} • Seats ${seatCodes.join(', ')}`,
        providerName: slotSnapshot.cinemaName,
        accentColor: '#DB2777',
        previewAmountMinor: totalPreview,
        currency: 'INR',
        fareLines: [
          { label: `${seatCodes.length} Ticket${seatCodes.length > 1 ? 's' : ''}`, amountMinor: seatsSub },
          ...(snacksSub > 0 ? [{ label: `Cinema F&B (${snackCount})`, amountMinor: snacksSub }] : []),
          { label: 'Convenience fee incl. GST', amountMinor: convSub },
        ],
        createServerBooking: async () => {
          const currentUser = useSessionStore.getState().user;
          if (!currentUser) throw new Error('Sign in required to confirm your M-Ticket.');
          let checkoutQuote = apiQuotes.find((q) => q.supportsHostedCheckout);
          if (!checkoutQuote) {
            const res = await mobileApiRequest<{
              comparableQuotes?: QuoteItemView[];
              externalHandoffs?: QuoteItemView[];
              hostedCheckoutQuotes?: QuoteItemView[];
            }>('/searches', {
              method: 'POST',
              body: { categoryCode: 'entertainment', query: slotSnapshot.movie.title },
            });
            const allQuotes = [
              ...(res.hostedCheckoutQuotes || []),
              ...(res.comparableQuotes || []),
              ...(res.externalHandoffs || []),
            ];
            checkoutQuote = allQuotes.find((q) => q.supportsHostedCheckout);
          }
          if (!checkoutQuote) throw new Error('Showtime checkout quote unavailable.');

          const booking = await mobileApiRequest<{
            booking: { id: string; clientReference: string; amountMinor: number; currency?: string };
          }>('/bookings', {
            method: 'POST',
            idempotencyKey: `mov-${checkoutQuote.id.slice(0, 8)}-${Date.now()}`,
            body: {
              quoteId: checkoutQuote.id,
              contactName: currentUser.displayName,
              contactPhone: currentUser.phoneE164,
              selectedSeats: seatCodes,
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
    });
  }

  return (
    <View style={styles.root}>
      <StatusBar style="light" />

      {/* Compact Sticky Dark Bar */}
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
        <View style={styles.compactCenter}>
          <Text style={styles.compactTitle} numberOfLines={1}>
            {activeMovie.title}
          </Text>
          <Text style={styles.compactSub} numberOfLines={1}>
            {city} • {activeDate.label}
          </Text>
        </View>
        <View style={styles.compactRightBadge}>
          <Text style={styles.compactRightText}>{activeMovie.formats[0]}</Text>
        </View>
      </Reanimated.View>

      <Reanimated.ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 24) + 32 }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={scrollHandler}
      >
        {/* Subtle Editorial Cinema Header Gradient Blending Into #0B0C10 */}
        <LinearGradient
          colors={[activeMovie.backdropAccent, '#1F1124', '#140E1A', '#0E0D14', '#0B0C10']}
          locations={[0, 0.28, 0.56, 0.82, 1]}
          style={[styles.heroGradient, { paddingTop: Math.max(insets.top, 12) + 4 }]}
        >
          <Reanimated.View style={heroHeaderStyle}>
            <View style={styles.topNavRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Go back"
                onPress={() => router.back()}
                style={styles.circleBtn}
              >
                <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
              </Pressable>
              <View style={styles.headerCenter}>
                <Text style={styles.headerScreenTitle}>Movies</Text>
                <View style={styles.cityInline}>
                  <Ionicons name="location-sharp" size={11} color="#94A3B8" />
                  <Text style={styles.cityInlineText}>{city}</Text>
                </View>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={searchOpen ? 'Close movie search' : 'Search movies and cinemas'}
                onPress={() => {
                  triggerSelectionHaptic();
                  if (searchOpen) {
                    setMovieQuery('');
                    setSearchOpen(false);
                  } else {
                    setSearchOpen(true);
                  }
                }}
                style={styles.circleBtn}
              >
                <Ionicons name={searchOpen ? 'close' : 'search'} size={18} color="#FFFFFF" />
              </Pressable>
            </View>

            {searchOpen && (
              <View style={[styles.movieSearchWrap, { marginHorizontal: gutter }]}>
                <Ionicons name="search" size={16} color="#94A3B8" />
                <TextInput
                  accessibilityLabel="Search movies, genres, or cinemas"
                  value={movieQuery}
                  onChangeText={setMovieQuery}
                  autoFocus
                  placeholder="Search Avengers, Mayan, Dune, PVR..."
                  placeholderTextColor="#64748B"
                  style={styles.movieSearchInput}
                />
                {movieQuery.length > 0 && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear movie search"
                    onPress={() => setMovieQuery('')}
                  >
                    <Ionicons name="close-circle" size={16} color="#94A3B8" />
                  </Pressable>
                )}
              </View>
            )}
          </Reanimated.View>

          {/* Language & Format Filter Strip */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.filterRow, { paddingHorizontal: gutter }]}
          >
            {MODE_SEGMENTS.map((fmt) => {
              const active = fmt === formatFilter;
              return (
                <Pressable
                  key={fmt}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    triggerSelectionHaptic();
                    setFormatFilter(fmt);
                  }}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                >
                  <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                    {fmt}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {filteredMovies.length === 0 ? (
            <View style={[styles.emptySearchBox, { marginHorizontal: gutter }]}>
              <Text style={styles.emptySearchTitle}>No movies matched &ldquo;{movieQuery}&rdquo;</Text>
              <Pressable
                onPress={() => {
                  setMovieQuery('');
                  setFormatFilter('All');
                }}
                style={styles.resetFilterBtn}
              >
                <Text style={styles.resetFilterText}>Reset search</Text>
              </Pressable>
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={[styles.posterCarousel, { paddingHorizontal: gutter }]}
            >
            {filteredMovies.map((m) => {
              const selected = m.id === activeMovie.id;
              return (
                <Pressable
                  key={m.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Select movie ${m.title}`}
                  onPress={() => {
                    triggerSelectionHaptic();
                    setSelectedMovieId(m.id);
                  }}
                  style={[styles.posterItem, { width: posterW }]}
                >
                  <View
                    style={[
                      styles.posterFrame,
                      { width: posterW, height: posterH, backgroundColor: m.backdropAccent },
                      selected && styles.posterFrameSelected,
                    ]}
                  >
                    <CoverImage
                      source={{ uri: m.poster }}
                      style={styles.posterImg}
                      imageStyle={{ borderRadius: 15 }}
                      resizeMode="cover"
                    >
                      <LinearGradient
                        colors={['rgba(11,12,16,0)', 'rgba(11,12,16,0)', 'rgba(11,12,16,0.88)']}
                        locations={[0, 0.72, 1]}
                        style={styles.posterBottomBar}
                      >
                        <View style={styles.posterRatingInline}>
                          <Ionicons name="star" size={11} color="#FACC15" />
                          <Text style={styles.posterRatingVal}>{m.rating}/10</Text>
                          <Text style={styles.posterRatingVotes}>{m.votes}</Text>
                        </View>
                      </LinearGradient>
                    </CoverImage>
                  </View>

                  <View style={styles.posterCaption}>
                    <Text
                      style={[styles.posterTitle, selected && styles.posterTitleSelected]}
                      numberOfLines={1}
                    >
                      {m.title}
                    </Text>
                    <Text style={styles.posterSub} numberOfLines={1}>
                      {m.certification} • {m.industry}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
          )}
        </LinearGradient>

        {/* Perfectly Aligned Booking Body */}
        <View style={[styles.bodyWrap, { paddingHorizontal: gutter }]}>
          {/* Selected Movie Editorial Card */}
          <LinearGradient
            colors={['#171A26', '#12141E']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.movieDetailCard}
          >
            <View style={styles.movieDetailHeader}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[styles.detailTitle, { fontSize: rf(17) }]}>{activeMovie.title}</Text>
                <Text style={styles.detailMeta}>
                  {activeMovie.certification} • {activeMovie.duration} • {activeMovie.releaseLabel}
                </Text>
                <Text style={styles.detailGenreSub} numberOfLines={1}>
                  {activeMovie.genre}
                </Text>
              </View>
              <View style={styles.detailRatingBox}>
                <Ionicons name="star" size={13} color="#FACC15" />
                <Text style={styles.detailRatingText}>{activeMovie.rating}</Text>
              </View>
            </View>

            <View style={styles.formatTagRow}>
              {activeMovie.formats.map((f) => (
                <View key={f} style={styles.formatTag}>
                  <Text style={styles.formatTagText}>{f}</Text>
                </View>
              ))}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Watch ${activeMovie.title} trailer`}
                onPress={() => void openMovieTrailer(activeMovie)}
                style={({ pressed }) => [styles.trailerBtn, pressed && { opacity: 0.85 }]}
              >
                <Ionicons name="play-circle" size={14} color="#FFFFFF" />
                <Text style={styles.trailerBtnText}>Watch Trailer</Text>
              </Pressable>
            </View>

            <View style={styles.detailDivider} />
            <Text style={styles.detailSynopsis} numberOfLines={3}>
              {moviesLoading && moviesCatalog === FEATURED_MOVIES
                ? 'Loading live movie details from TMDB…'
                : editorial.synopsis}
            </Text>
          </LinearGradient>

          {/* Compact Aligned Date Strip */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionHeading}>Select Date</Text>
              <Text style={styles.sectionMetaRight}>December 2026</Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.fullBleed}
              contentContainerStyle={styles.dateRow}
            >
              {UPCOMING_DATES.map((d) => {
                const active = d.key === selectedDateKey;
                return (
                  <Pressable
                    key={d.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      triggerSelectionHaptic();
                      setSelectedDateKey(d.key);
                    }}
                    style={[styles.datePill, active && styles.datePillActive]}
                  >
                    <Text style={[styles.dateDow, active && styles.dateTextActive]}>{d.dow}</Text>
                    <Text style={[styles.dateNum, active && styles.dateTextActive]}>
                      {d.day} {d.mon}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* Cinemas & Uniform 3-Column Showtime Grid */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sectionHeading}>Cinemas in {city}</Text>
                <Text style={styles.sectionSub}>
                  {activeMovie.language} • {activeDate.label}
                </Text>
              </View>
              <View style={styles.legendInline}>
                <View style={styles.legendItem}>
                  <View style={[styles.statusDot, { backgroundColor: '#10B981' }]} />
                  <Text style={styles.legendLabel}>Open</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.statusDot, { backgroundColor: '#F59E0B' }]} />
                  <Text style={styles.legendLabel}>Fast</Text>
                </View>
              </View>
            </View>

            {activeMovie.cinemas.map((cinema) => (
              <LinearGradient
                key={cinema.id}
                colors={['#171A26', '#12141E']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.cinemaCard}
              >
                <View style={styles.cinemaHeader}>
                  <Image
                    source={getCompanyLogo(cinema.name)}
                    style={styles.cinemaLogoRaw}
                    resizeMode="contain"
                  />
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={styles.cinemaName}>{cinema.name}</Text>
                    <Text style={styles.cinemaMetaLine}>
                      {cinema.distance} • {cinema.amenities.join(' • ')}
                    </Text>
                  </View>
                </View>

                <View style={styles.slotsGrid}>
                  {cinema.slots.map((slot) => {
                    const accentColor =
                      slot.status === 'AVAILABLE'
                        ? '#10B981'
                        : slot.status === 'FILLING_FAST'
                          ? '#F59E0B'
                          : '#F43F5E';
                    return (
                      <Pressable
                        key={`${cinema.id}-${slot.time}-${slot.format}`}
                        accessibilityRole="button"
                        accessibilityLabel={`Select ${slot.time} ${slot.format} at ${cinema.name}`}
                        onPress={() => {
                          triggerImpactHaptic('light');
                          setSelectedSeats([]);
                          setSnackCart({});
                          setActiveSlot({
                            movie: activeMovie,
                            cinemaName: cinema.name,
                            time: slot.time,
                            format: slot.format,
                            baseSlotPriceMinor: slot.priceMinor,
                          });
                        }}
                        style={({ pressed }) => [
                          styles.showtimeTile,
                          { width: showtimeTileW },
                          pressed && { opacity: 0.84, transform: [{ scale: 0.97 }] },
                        ]}
                      >
                        <View style={[styles.showtimeAccentBar, { backgroundColor: accentColor }]} />
                        <Text style={styles.showtimeTime}>{slot.time}</Text>
                        <Text style={styles.showtimeFormat} numberOfLines={1}>
                          {slot.format}
                        </Text>
                        <Text style={styles.showtimePrice}>
                          {formatInrFromMinor(slot.priceMinor)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </LinearGradient>
            ))}
          </View>

          {/* Clean External Box Office Partner Row with Pure Official BookMyShow Logo */}
          {externalHandoffs.map((ext) => (
            <Pressable
              key={ext.id}
              accessibilityRole="button"
              onPress={() => {
                if (ext.deepLinkUrl) void Linking.openURL(ext.deepLinkUrl);
              }}
              style={({ pressed }) => [styles.handoffRowCard, pressed && { opacity: 0.9 }]}
            >
              <Image
                source={BRAND_LOGOS.bookmyshow}
                style={styles.handoffLogoRaw}
                resizeMode="contain"
              />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.handoffTitle}>{ext.providerName}</Text>
                <Text style={styles.handoffSub} numberOfLines={1}>
                  Book directly on partner site
                </Text>
              </View>
              <Ionicons name="open-outline" size={17} color="#64748B" />
            </Pressable>
          ))}
          {/* Required TMDB API attribution */}
          <Text style={styles.tmdbAttributionText}>{tmdbAttribution}</Text>
        </View>
      </Reanimated.ScrollView>

      {/* Interactive Theatre Seat Picker + F&B Combo Modal */}
      <Modal
        visible={Boolean(activeSlot)}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setActiveSlot(null)}
      >
        <View style={styles.seatModalRoot}>
          <View style={[styles.seatModalHeader, { paddingTop: Math.max(insets.top, 14) }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close seat picker"
              onPress={() => setActiveSlot(null)}
              style={styles.circleBtn}
            >
              <Ionicons name="close" size={20} color="#FFFFFF" />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text style={styles.seatHeaderTitle} numberOfLines={1}>
                {activeSlot?.movie.title}
              </Text>
              <Text style={styles.seatHeaderSub} numberOfLines={1}>
                {activeSlot?.cinemaName} • {activeDate.label}, {activeSlot?.time}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Auto pick 2 best center seats"
              onPress={autoPickBestSeats}
              style={styles.smartPickBtn}
            >
              <Text style={styles.smartPickText}>Best 2</Text>
            </Pressable>
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.seatMapScroll}
            showsVerticalScrollIndicator={false}
          >
            {/* Curved IMAX Screen */}
            <View style={styles.screenArcWrap}>
              <Svg width="100%" height={50} viewBox="0 0 320 50">
                <Defs>
                  <SvgGrad id="screenLight" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor="#E11D48" stopOpacity="0.4" />
                    <Stop offset="1" stopColor="#E11D48" stopOpacity="0" />
                  </SvgGrad>
                </Defs>
                <Path d="M 28 16 Q 160 -2 292 16 L 314 50 L 6 50 Z" fill="url(#screenLight)" />
                <Path
                  d="M 28 16 Q 160 -2 292 16"
                  stroke="#FB7185"
                  strokeWidth={3.5}
                  strokeLinecap="round"
                  fill="none"
                />
              </Svg>
              <Text style={styles.screenArcText}>SCREEN THIS WAY</Text>
            </View>

            {/* Tiered Cinema Seat Map */}
            {SEAT_TIERS.map((tier) => (
              <View key={tier.tier} style={styles.tierBlock}>
                <View style={styles.tierLabelRow}>
                  <Text style={styles.tierLabel}>
                    {tier.tier} • {formatInrFromMinor(tier.priceMinor)}
                  </Text>
                </View>
                {tier.rows.map((row) => (
                  <View key={row.label} style={styles.seatRow}>
                    <Text style={styles.rowLetter}>{row.label}</Text>
                    <View style={styles.seatsCluster}>
                      {row.seats.map((num, idx) => {
                        const code = `${row.label}${num}`;
                        const isSold = row.sold.includes(num);
                        const isPicked = selectedSeats.some((s) => s.code === code);
                        const aisleSpacer = row.seats.length === 8 && idx === 4;
                        return (
                          <React.Fragment key={code}>
                            {aisleSpacer && <View style={{ width: 12 }} />}
                            <Pressable
                              disabled={isSold}
                              accessibilityRole="checkbox"
                              accessibilityState={{ checked: isPicked, disabled: isSold }}
                              accessibilityLabel={`Seat ${code}, ${tier.tier}, ${isSold ? 'sold' : isPicked ? 'selected' : 'available'}`}
                              onPress={() => toggleSeat(code, tier.priceMinor, tier.tier)}
                              style={[
                                styles.seatBox,
                                { width: cinemaSeatW, height: cinemaSeatW + 2 },
                                tier.tier.includes('RECLINER') && {
                                  width: reclinerSeatW,
                                  height: reclinerSeatW - 3,
                                  borderTopLeftRadius: 12,
                                  borderTopRightRadius: 12,
                                },
                                isSold && styles.seatBoxSold,
                                isPicked && styles.seatBoxSelected,
                              ]}
                            >
                              <View
                                style={[
                                  styles.seatHeadrest,
                                  isPicked && { backgroundColor: '#FECDD3' },
                                  isSold && { backgroundColor: '#1E293B' },
                                ]}
                              />
                              <Text
                                style={[
                                  styles.seatNum,
                                  isSold && styles.seatNumSold,
                                  isPicked && styles.seatNumSelected,
                                ]}
                              >
                                {num}
                              </Text>
                            </Pressable>
                          </React.Fragment>
                        );
                      })}
                    </View>
                  </View>
                ))}
              </View>
            ))}

            {/* Seat Legend */}
            <View style={styles.seatLegendRow}>
              <View style={styles.seatLegendItem}>
                <View style={[styles.legendSwatch, { borderColor: '#64748B', borderWidth: 1.5 }]} />
                <Text style={styles.seatLegendText}>Available</Text>
              </View>
              <View style={styles.seatLegendItem}>
                <View style={[styles.legendSwatch, { backgroundColor: '#E11D48' }]} />
                <Text style={styles.seatLegendText}>Selected</Text>
              </View>
              <View style={styles.seatLegendItem}>
                <View style={[styles.legendSwatch, { backgroundColor: '#1E293B' }]} />
                <Text style={styles.seatLegendText}>Sold</Text>
              </View>
            </View>

            {/* In-Seat Snacks & Popcorn */}
            <View style={styles.snacksCard}>
              <View style={styles.snacksHeader}>
                <Text style={styles.snacksTitle}>Pre-order Popcorn &amp; Beverages</Text>
                <Text style={styles.snacksSubLabel}>Delivered to seat</Text>
              </View>
              {SNACK_COMBOS.map((combo) => {
                const qty = snackCart[combo.id] || 0;
                return (
                  <View key={combo.id} style={styles.snackRow}>
                    <Image
                      source={{ uri: combo.photo }}
                      style={styles.snackImg}
                      resizeMode="cover"
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.snackName}>{combo.name}</Text>
                      <Text style={styles.snackSub}>
                        {combo.sub} • {formatInrFromMinor(combo.priceMinor)}
                      </Text>
                    </View>
                    {qty === 0 ? (
                      <Pressable
                        onPress={() => {
                          triggerSelectionHaptic();
                          setSnackCart((c) => ({ ...c, [combo.id]: 1 }));
                        }}
                        style={styles.snackAddBtn}
                      >
                        <Text style={styles.snackAddTxt}>+ ADD</Text>
                      </Pressable>
                    ) : (
                      <View style={styles.snackStepper}>
                        <Pressable
                          onPress={() =>
                            setSnackCart((c) => ({ ...c, [combo.id]: Math.max(0, qty - 1) }))
                          }
                        >
                          <Text style={styles.snackStepTxt}>−</Text>
                        </Pressable>
                        <Text style={styles.snackStepTxt}>{qty}</Text>
                        <Pressable
                          onPress={() => setSnackCart((c) => ({ ...c, [combo.id]: qty + 1 }))}
                        >
                          <Text style={styles.snackStepTxt}>+</Text>
                        </Pressable>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          </ScrollView>

          {/* Sticky Bottom Checkout Action Bar */}
          <View style={[styles.seatCheckoutBar, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            {selectedSeats.length === 0 ? (
              <View style={styles.emptySeatPrompt}>
                <MaterialCommunityIcons name="seat-recline-extra" size={18} color="#94A3B8" />
                <Text style={styles.emptySeatPromptText}>
                  Select seats above or tap &quot;Best 2&quot; for center view
                </Text>
              </View>
            ) : (
              <View style={styles.checkoutReady}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.checkoutSeats}>
                    {selectedSeats.length} Seat{selectedSeats.length > 1 ? 's' : ''} •{' '}
                    {selectedSeats.map((s) => s.code).join(', ')}
                  </Text>
                  <Text style={styles.checkoutBreakdown}>
                    {snacksSubtotalMinor > 0
                      ? `Incl. F&B ${formatInrFromMinor(snacksSubtotalMinor)} + conv. fee`
                      : `Incl. ${formatInrFromMinor(convenienceFeeMinor)} convenience fee`}
                  </Text>
                </View>
                <Pressable
                  disabled={bookingBusy}
                  accessibilityRole="button"
                  accessibilityLabel={`Pay ${formatInrFromMinor(grandTotalMinor)}`}
                  onPress={() => void confirmMovieSeats()}
                  style={({ pressed }) => [
                    styles.paySeatsBtn,
                    bookingBusy && { opacity: 0.6 },
                    pressed && { opacity: 0.9 },
                  ]}
                >
                  <Text style={styles.paySeatsBtnText}>
                    {bookingBusy ? 'Booking...' : `Pay ${formatInrFromMinor(grandTotalMinor)}`}
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </Modal>

      <SutraCashfreeCheckoutModal
        visible={Boolean(pendingCheckout)}
        order={pendingCheckout?.order ?? null}
        onClose={() => setPendingCheckout(null)}
        onSuccess={(verified) => {
          const meta = pendingCheckout?.meta;
          setPendingCheckout(null);
          if (!meta) return;
          setConfirmedTicket({
            kind: 'MOVIE',
            mode: 'SANDBOX',
            headline: 'M-Ticket Confirmed!',
            subheadline: `${meta.movieTitle} • ${meta.format}`,
            referenceCode: verified.pnrOrVoucherCode || verified.clientReference,
            primaryBadge: meta.format,
            amountMinor: verified.amountMinor,
            currency: verified.currency,
            fields: [
              { label: 'Cinema', value: meta.cinemaName },
              { label: 'Showtime', value: `${meta.dateLabel}, ${meta.time}` },
              { label: 'Seats', value: `${meta.seatCodes.join(', ')} (${meta.seatCodes.length})` },
              { label: 'Payment Ref', value: verified.gatewayPaymentRef || verified.gatewayOrderRef },
            ],
            footerNote: 'Verified via Cashfree PG • Scan QR at cinema entry lane.',
          });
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
  root: { flex: 1, backgroundColor: '#0B0C10' },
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
    paddingHorizontal: 16,
    paddingBottom: 10,
    backgroundColor: 'rgba(11, 12, 16, 0.96)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  compactBackBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactCenter: { flex: 1, gap: 1 },
  compactTitle: { color: '#FFFFFF', fontSize: 14.5, fontFamily: 'Manrope_800ExtraBold' },
  compactSub: { color: '#94A3B8', fontSize: 11.5, fontFamily: 'Manrope_500Medium' },
  compactRightBadge: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  compactRightText: { color: '#E2E8F0', fontSize: 10, fontFamily: 'Manrope_700Bold' },

  heroGradient: { paddingBottom: 14, gap: 14 },
  topNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  circleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: { alignItems: 'center', gap: 1 },
  headerScreenTitle: { color: '#FFFFFF', fontSize: 17, fontFamily: 'Manrope_800ExtraBold', letterSpacing: -0.3 },
  cityInline: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  cityInlineText: { color: '#CBD5E1', fontSize: 11, fontFamily: 'Manrope_600SemiBold' },
  movieSearchWrap: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(11, 12, 16, 0.56)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 12,
    paddingHorizontal: 11,
    height: 38,
  },
  movieSearchInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: 'Manrope_500Medium',
    paddingVertical: 0,
  },
  emptySearchBox: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    gap: 8,
  },
  emptySearchTitle: { color: '#E2E8F0', fontSize: 13, fontFamily: 'Manrope_700Bold' },
  resetFilterBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 99,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  resetFilterText: { color: '#0B0C10', fontSize: 11.5, fontFamily: 'Manrope_800ExtraBold' },

  filterRow: { paddingHorizontal: 16, gap: 7 },
  filterChip: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: radii.pill,
    paddingHorizontal: 11,
    paddingVertical: 4.5,
  },
  filterChipActive: { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF' },
  filterChipText: { color: 'rgba(255,255,255,0.82)', fontSize: 11.5, fontFamily: 'Manrope_700Bold' },
  filterChipTextActive: { color: '#0B0C10' },

  // Authentic BookMyShow / District 2:3 Poster Carousel
  posterCarousel: { paddingHorizontal: 16, gap: 12 },
  posterItem: { width: 152, gap: 8 },
  posterFrame: {
    width: 152,
    height: 228,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  posterFrameSelected: {
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  posterImg: { flex: 1, width: '100%', height: '100%' },
  posterBottomBar: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: 9,
    paddingBottom: 8,
  },
  posterRatingInline: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  posterRatingVal: { color: '#FFFFFF', fontSize: 11.5, fontFamily: 'Manrope_800ExtraBold' },
  posterRatingVotes: { color: 'rgba(255,255,255,0.72)', fontSize: 10, fontFamily: 'Manrope_500Medium' },
  posterCaption: { paddingHorizontal: 2, gap: 2 },
  posterTitle: { color: '#CBD5E1', fontSize: 13.5, fontFamily: 'Manrope_700Bold', letterSpacing: -0.15 },
  posterTitleSelected: { color: '#FFFFFF', fontFamily: 'Manrope_800ExtraBold' },
  posterSub: { color: '#8490A3', fontSize: 11, fontFamily: 'Manrope_500Medium' },

  bodyWrap: { paddingHorizontal: 16, paddingTop: 6, gap: 18 },
  fullBleed: { marginHorizontal: -16 },
  sectionBlock: { gap: 10 },

  movieDetailCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    padding: 15,
    gap: 10,
  },
  movieDetailHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  detailTitle: { color: '#FFFFFF', fontSize: 18, fontFamily: 'Manrope_800ExtraBold', letterSpacing: -0.3 },
  detailMeta: { color: '#94A3B8', fontSize: 12, fontFamily: 'Manrope_500Medium' },
  detailGenreSub: { color: '#CBD5E1', fontSize: 11.5, fontFamily: 'Manrope_600SemiBold' },
  trailerBtn: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: '#DB2777',
  },
  trailerBtnText: { color: '#FFFFFF', fontSize: 11.5, fontFamily: 'Manrope_700Bold' },
  tmdbAttributionText: {
    color: '#64748B',
    fontSize: 10.5,
    fontFamily: 'Manrope_500Medium',
    textAlign: 'center',
    paddingVertical: 6,
  },
  detailRatingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  detailRatingText: { color: '#FFFFFF', fontSize: 12.5, fontFamily: 'Manrope_800ExtraBold' },
  formatTagRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  formatTag: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  formatTagText: { color: '#E2E8F0', fontSize: 10, fontFamily: 'Manrope_700Bold' },
  audioSpecText: { color: '#8490A3', fontSize: 11, fontFamily: 'Manrope_500Medium', marginLeft: 2 },
  detailDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.07)' },
  detailSynopsis: { color: '#B0BAC9', fontSize: 12.5, fontFamily: 'Manrope_400Regular', lineHeight: 18.5 },

  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  sectionHeading: { color: '#FFFFFF', fontSize: 16, fontFamily: 'Manrope_800ExtraBold', letterSpacing: -0.2 },
  sectionMetaRight: { color: '#8490A3', fontSize: 11.5, fontFamily: 'Manrope_600SemiBold' },
  sectionSub: { color: '#8490A3', fontSize: 12, fontFamily: 'Manrope_500Medium', marginTop: 1 },

  // Compact Slim Date Tiles
  dateRow: { paddingHorizontal: 16, gap: 7 },
  datePill: {
    minWidth: 66,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: '#14161F',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    alignItems: 'center',
    gap: 1,
  },
  datePillActive: { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF' },
  dateDow: { color: '#8490A3', fontSize: 9, fontFamily: 'Manrope_700Bold', letterSpacing: 0.3 },
  dateNum: { color: '#FFFFFF', fontSize: 12.5, fontFamily: 'Manrope_800ExtraBold', fontVariant: ['tabular-nums'] },
  dateTextActive: { color: '#0B0C10' },

  legendInline: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  legendLabel: { color: '#8490A3', fontSize: 11, fontFamily: 'Manrope_600SemiBold' },

  // Cinema Cards & Perfectly Aligned 3-Column Showtimes
  cinemaCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    padding: 14,
    gap: 12,
  },
  cinemaHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cinemaLogoRaw: {
    width: 48,
    height: 28,
  },
  handoffLogoRaw: {
    width: 68,
    height: 24,
  },
  cinemaName: { color: '#FFFFFF', fontSize: 15, fontFamily: 'Manrope_800ExtraBold', letterSpacing: -0.15 },
  cinemaMetaLine: { color: '#8490A3', fontSize: 11.5, fontFamily: 'Manrope_500Medium' },

  slotsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  showtimeTile: {
    width: '31.5%',
    backgroundColor: '#1B1E2A',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 10,
    paddingTop: 6.5,
    paddingBottom: 6,
    paddingHorizontal: 5,
    alignItems: 'center',
    gap: 1.5,
    overflow: 'hidden',
    position: 'relative',
  },
  showtimeAccentBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 2,
  },
  showtimeTime: { color: '#FFFFFF', fontSize: 12, fontFamily: 'Manrope_800ExtraBold', fontVariant: ['tabular-nums'] },
  showtimeFormat: { color: '#94A3B8', fontSize: 9, fontFamily: 'Manrope_600SemiBold' },
  showtimePrice: { color: '#CBD5E1', fontSize: 10, fontFamily: 'Manrope_700Bold', fontVariant: ['tabular-nums'] },

  handoffRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 15,
    paddingVertical: 13,
  },
  handoffTitle: { color: '#0F172A', fontSize: 14, fontFamily: 'Manrope_800ExtraBold' },
  handoffSub: { color: '#64748B', fontSize: 11.5, fontFamily: 'Manrope_500Medium' },

  // Seat Modal
  seatModalRoot: { flex: 1, backgroundColor: '#0B0C10' },
  seatModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  seatHeaderTitle: { color: '#FFFFFF', fontSize: 16, fontFamily: 'Manrope_800ExtraBold' },
  seatHeaderSub: { color: '#94A3B8', fontSize: 11.5, fontFamily: 'Manrope_500Medium', marginTop: 1 },
  smartPickBtn: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  smartPickText: { color: '#FFFFFF', fontSize: 11.5, fontFamily: 'Manrope_700Bold' },
  seatMapScroll: { padding: 18, gap: 20, alignItems: 'center' },
  screenArcWrap: { width: '100%', alignItems: 'center' },
  screenArcText: {
    color: '#8490A3',
    fontSize: 9.5,
    fontFamily: 'Manrope_800ExtraBold',
    letterSpacing: 1.5,
    marginTop: 4,
  },
  tierBlock: { width: '100%', gap: 10 },
  tierLabelRow: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
    paddingBottom: 6,
  },
  tierLabel: {
    color: '#CBD5E1',
    fontSize: 11,
    fontFamily: 'Manrope_700Bold',
    letterSpacing: 0.6,
    fontVariant: ['tabular-nums'],
  },
  seatRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowLetter: { width: 16, color: '#64748B', fontSize: 12, fontFamily: 'Manrope_800ExtraBold' },
  seatsCluster: { flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  seatBox: {
    width: 32,
    height: 34,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
    borderWidth: 1.4,
    borderColor: '#475569',
    backgroundColor: '#14161F',
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 3,
  },
  seatBoxRecliner: { width: 42, height: 38, borderTopLeftRadius: 12, borderTopRightRadius: 12 },
  seatHeadrest: {
    width: '62%',
    height: 3.5,
    borderRadius: 2,
    backgroundColor: '#334155',
    marginBottom: 3,
  },
  seatBoxSold: { backgroundColor: '#1E293B', borderColor: '#1E293B', opacity: 0.42 },
  seatBoxSelected: { backgroundColor: '#E11D48', borderColor: '#FB7185' },
  seatNum: { color: '#E2E8F0', fontSize: 10.5, fontFamily: 'Manrope_700Bold' },
  seatNumSold: { color: '#475569' },
  seatNumSelected: { color: '#FFFFFF', fontFamily: 'Manrope_800ExtraBold' },
  seatLegendRow: { flexDirection: 'row', justifyContent: 'center', gap: 20, paddingTop: 2 },
  seatLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendSwatch: { width: 14, height: 14, borderRadius: 4 },
  seatLegendText: { color: '#94A3B8', fontSize: 12, fontFamily: 'Manrope_600SemiBold' },

  snacksCard: {
    width: '100%',
    backgroundColor: '#14161F',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 14,
    gap: 12,
  },
  snacksHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  snacksTitle: { color: '#FFFFFF', fontSize: 14, fontFamily: 'Manrope_800ExtraBold' },
  snacksSubLabel: { color: '#8490A3', fontSize: 11, fontFamily: 'Manrope_600SemiBold' },
  snackRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  snackImg: { width: 46, height: 46, borderRadius: 12 },
  snackName: { color: '#F8FAFC', fontSize: 13, fontFamily: 'Manrope_700Bold' },
  snackSub: { color: '#94A3B8', fontSize: 11.5, fontFamily: 'Manrope_500Medium' },
  snackAddBtn: {
    borderWidth: 1.2,
    borderColor: '#E11D48',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 6,
    backgroundColor: 'rgba(225, 29, 72, 0.14)',
  },
  snackAddTxt: { color: '#FDA4AF', fontSize: 11.5, fontFamily: 'Manrope_800ExtraBold' },
  snackStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#E11D48',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  snackStepTxt: { color: '#FFFFFF', fontSize: 13, fontFamily: 'Manrope_800ExtraBold' },

  seatCheckoutBar: {
    backgroundColor: '#14161F',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.09)',
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  emptySeatPrompt: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 10 },
  emptySeatPromptText: { color: '#94A3B8', fontSize: 12.5, fontFamily: 'Manrope_600SemiBold' },
  checkoutReady: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  checkoutSeats: { color: '#FFFFFF', fontSize: 14, fontFamily: 'Manrope_800ExtraBold' },
  checkoutBreakdown: { color: '#94A3B8', fontSize: 11.5, fontFamily: 'Manrope_500Medium', marginTop: 2 },
  paySeatsBtn: {
    backgroundColor: '#E11D48',
    borderRadius: 14,
    paddingHorizontal: 20,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paySeatsBtnText: { color: '#FFFFFF', fontSize: 14.5, fontFamily: 'Manrope_800ExtraBold', fontVariant: ['tabular-nums'] },
});
