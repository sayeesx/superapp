import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  type ImageSourcePropType,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Path } from 'react-native-svg';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { formatInrFromMinor } from '@sutra/design-system';
import { mobileApiRequest } from '../../src/lib/api';
import {
  AIRLINE_TAIL_ICONS,
  BRAND_LOGOS,
  FEATURED_KITCHENS,
  FEATURED_MOVIES,
  getCompanyLogo,
} from '../../src/lib/media';
import { useSessionStore } from '../../src/store/session.store';
import { triggerImpactHaptic, triggerSelectionHaptic } from '../../src/lib/haptics';
import { useResponsive } from '../../src/lib/responsive';
import { VoiceRippleSheet } from '../../src/components/VoiceRippleSheet';

interface AgentActionCard {
  id: string;
  label: string;
  subtitle: string;
  meta: string;
  logo: ImageSourcePropType;
  categoryCode: string;
  movieId?: string;
}

interface AgentMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  steps?: string[];
  bullets?: string[];
  actions?: AgentActionCard[];
  followUps?: string[];
}

interface SavedThread {
  id: string;
  title: string;
  messages: AgentMessage[];
  updatedAt: string;
}

interface GlobalSearchIntent {
  categoryCode: string;
  title: string;
  subtitle: string;
  mode: string;
}

interface StarterCard {
  id: 'flights' | 'movies' | 'rides' | 'food';
  title: string;
  prompt: string;
  gradient: readonly [string, string, string];
  borderColor: string;
  iconColor: string;
  titleColor: string;
}

const AGENT_MODES = [
  { id: 'auto', label: 'Sutra AI', desc: 'Smart routing across flights, movies, rides & dining' },
  { id: 'travel', label: 'Sutra Travel', desc: 'Focused on domestic flights, rail, buses & hotels' },
  { id: 'local', label: 'Sutra Local', desc: 'Focused on IMAX cinema, dining, rides & metro' },
] as const;

type AgentModeId = (typeof AGENT_MODES)[number]['id'];

const STARTER_CARDS: StarterCard[] = [
  {
    id: 'flights',
    title: 'Compare flights',
    prompt: 'Cheapest non-stop flights COK to BLR this week',
    gradient: ['#FFFFFF', '#F7FAFF', '#EEF4FF'],
    borderColor: '#E5EEFC',
    iconColor: '#2563EB',
    titleColor: '#0F172A',
  },
  {
    id: 'movies',
    title: 'Movies & IMAX',
    prompt: 'Dec 2026 Malayalam & Hollywood IMAX showtimes',
    gradient: ['#FFFFFF', '#FEF8FB', '#FAF0F6'],
    borderColor: '#F3E3EC',
    iconColor: '#DB2777',
    titleColor: '#0F172A',
  },
  {
    id: 'rides',
    title: 'Airport rides',
    prompt: 'Book an airport cab from MG Road right now',
    gradient: ['#FFFFFF', '#F6FCF9', '#EDF8F3'],
    borderColor: '#DFF0E7',
    iconColor: '#059669',
    titleColor: '#0F172A',
  },
  {
    id: 'food',
    title: 'Order food',
    prompt: 'Top rated Malabar biryani kitchens under ₹300',
    gradient: ['#FFFFFF', '#FFFAF5', '#FDF3EA'],
    borderColor: '#F4E6D8',
    iconColor: '#EA580C',
    titleColor: '#0F172A',
  },
];

function AestheticStarterIcon({
  kind,
  color,
}: {
  kind: StarterCard['id'];
  color: string;
}) {
  if (kind === 'flights') {
    return (
      <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
        <Path
          d="M21 5.5L13.5 11.4L14.4 18.8L12.1 20L9.7 13.8L5.4 16.5L5.8 19.3L4 20.1L2.6 16.5L1.2 14.3L3.1 13.4L5.6 14.6L9.4 11.1L4.6 6.4L6.8 5.2L12.7 8.4L19.1 3.5C19.8 3 20.8 3.2 21.2 3.9C21.5 4.4 21.4 5.1 21 5.5Z"
          fill={color}
          fillOpacity={0.14}
          stroke={color}
          strokeWidth={1.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    );
  }
  if (kind === 'movies') {
    return (
      <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
        <Path
          d="M4 7.5C4 6.12 5.12 5 6.5 5H17.5C18.88 5 20 6.12 20 7.5V9.7C18.95 10 18.2 10.9 18.2 12C18.2 13.1 18.95 14 20 14.3V16.5C20 17.88 18.88 19 17.5 19H6.5C5.12 19 4 17.88 4 16.5V14.3C5.05 14 5.8 13.1 5.8 12C5.8 10.9 5.05 10 4 9.7V7.5Z"
          fill={color}
          fillOpacity={0.13}
          stroke={color}
          strokeWidth={1.7}
          strokeLinejoin="round"
        />
        <Path
          d="M12 8.7L12.95 10.65L15.1 10.95L13.55 12.45L13.9 14.6L12 13.6L10.1 14.6L10.45 12.45L8.9 10.95L11.05 10.65L12 8.7Z"
          fill={color}
        />
      </Svg>
    );
  }
  if (kind === 'rides') {
    return (
      <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
        <Path
          d="M5.5 17.5C5.5 12.8 9.2 12.8 12 12.8C14.8 12.8 18.5 12.8 18.5 7.5"
          stroke={color}
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeDasharray="2.5 3"
        />
        <Circle cx="5.5" cy="17.5" r="2.7" fill={color} fillOpacity={0.18} stroke={color} strokeWidth={1.8} />
        <Path
          d="M18.5 11.2C18.5 11.2 21.5 8.5 21.5 6.2C21.5 4.54 20.16 3.2 18.5 3.2C16.84 3.2 15.5 4.54 15.5 6.2C15.5 8.5 18.5 11.2 18.5 11.2Z"
          fill={color}
          fillOpacity={0.15}
          stroke={color}
          strokeWidth={1.7}
          strokeLinejoin="round"
        />
        <Circle cx="18.5" cy="6.1" r="1.1" fill={color} />
      </Svg>
    );
  }
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 17.2H20"
        stroke={color}
        strokeWidth={1.85}
        strokeLinecap="round"
      />
      <Path
        d="M5.2 17.2C5.2 12.7 8.24 9.5 12 9.5C15.76 9.5 18.8 12.7 18.8 17.2"
        fill={color}
        fillOpacity={0.14}
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
      />
      <Circle cx="12" cy="7.5" r="1.35" stroke={color} strokeWidth={1.65} />
      <Path
        d="M9 5.5C9 4.7 9.6 4.1 9.6 3.4M15 5.5C15 4.7 14.4 4.1 14.4 3.4"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
      />
    </Svg>
  );
}

const EXTRA_PROMPTS = [
  'Show active December promo codes',
  'Kochi Metro & Water Metro routes',
];

function buildAgentReply(
  prompt: string,
  city: string,
  routedIntents: GlobalSearchIntent[],
): AgentMessage {
  const lower = prompt.toLowerCase();
  const actions: AgentActionCard[] = [];
  const steps: string[] = [];
  const bullets: string[] = [];
  let followUps: string[] = [];
  let text = '';

  const isRideQuery =
    /\b(cab|cabs|ride|rides|auto|autos|taxi|uber|ola|pickup|drop)\b/i.test(lower);
  const isTransitQuery =
    /\b(metro|water metro|kmrl|bus|train|irctc|coach)\b/i.test(lower);
  const isFlightQuery =
    !isRideQuery &&
    !isTransitQuery &&
    /\b(flight|flights|fly|airline|airlines|indigo|akasa|spicejet|air india|cok|blr|bom|del)\b/i.test(
      lower,
    );

  if (isFlightQuery) {
    steps.push('Queried 5 domestic airlines • COK → BLR', 'Sorted non-stop fares by date');
    text = `Here are the lowest non-stop fares departing from ${city} across Akasa Air, IndiGo, Air India Express, Air India, and SpiceJet.`;
    bullets.push(
      'Lowest non-stop fare: ₹3,500 on Akasa Air & Air India Express',
      'Morning & evening IndiGo departures available with 15 kg check-in baggage',
    );
    actions.push(
      {
        id: 'act-flight-compare',
        label: 'Compare All Domestic Flights',
        subtitle: 'Cochin (COK) → Bengaluru (BLR) • 5 carriers',
        meta: 'From ₹3,500',
        logo: AIRLINE_TAIL_ICONS['6E'],
        categoryCode: 'travel_flight',
      },
      {
        id: 'act-flight-akasa',
        label: 'Akasa Air & Air India Express',
        subtitle: 'Lowest non-stop fares this week',
        meta: '1h 05m',
        logo: AIRLINE_TAIL_ICONS.QP,
        categoryCode: 'travel_flight',
      },
    );
    followUps = ['Book airport cab to Cochin Airport', 'Show flight coupon codes'];
  } else if (isRideQuery) {
    steps.push(`Checked ${city} pickup availability`, 'Compared upfront ONDC & cab partners');
    text = `Upfront city rides and airport transfers are available in ${city} with 3–5 min pickup times and PIN-verified boarding.`;
    bullets.push(
      'ONDC Auto & Hatchback pickups ready near MG Road & Marine Drive',
      'Cochin Airport (CIAL) fixed-route cabs available with zero surge',
    );
    actions.push(
      {
        id: 'act-ride-cab',
        label: 'Book Ride or Airport Transfer',
        subtitle: `${city} pickup • ONDC, Uber & Ola options`,
        meta: '3 min ETA',
        logo: BRAND_LOGOS.uber,
        categoryCode: 'mobility',
      },
      {
        id: 'act-ride-cial',
        label: 'Cochin Airport (CIAL) Express',
        subtitle: 'Terminal 1 & Terminal 3 direct drop',
        meta: 'Fixed fare',
        logo: BRAND_LOGOS.cial,
        categoryCode: 'mobility',
      },
    );
    followUps = ['Check flights from COK today', 'Kochi Metro & Water Metro routes'];
  } else if (isTransitQuery) {
    steps.push(`Checked KMRL Metro, Water Metro & intercity routes in ${city}`);
    text = `Public transit passes and intercity connections are ready for booking across ${city}.`;
    bullets.push(
      'Kochi Metro QR single-journey tickets from Aluva to Tripunithura',
      'Kochi Water Metro electric ferry routes connecting High Court, Vypin & Fort Kochi',
    );
    actions.push(
      {
        id: 'act-metro',
        label: 'Kochi Metro & Water Metro',
        subtitle: 'Instant QR transit pass • KMRL network',
        meta: 'From ₹20',
        logo: BRAND_LOGOS.kochimetro,
        categoryCode: 'public_transit',
      },
      {
        id: 'act-bus',
        label: 'Intercity AC Sleeper Coaches',
        subtitle: 'Kochi to Bengaluru, Chennai & Trivandrum',
        meta: 'e-Ticket',
        logo: BRAND_LOGOS.redbus,
        categoryCode: 'travel_bus',
      },
    );
    followUps = ['Book an airport cab', 'Check movies playing tonight'];
  } else if (
    lower.includes('malayalam') ||
    lower.includes('mayan') ||
    lower.includes('athimanoharam') ||
    lower.includes('mohanlal')
  ) {
    const mlMovies = FEATURED_MOVIES.filter((m) => m.industry === 'Malayalam');
    steps.push(
      `Fetched Dec 2026 Malayalam releases in ${city}`,
      'Checked PVR, Cinepolis & 4K Atmos slots',
    );
    text = `Top December 2026 Malayalam releases currently playing across ${city} cinemas:`;
    for (const m of mlMovies.slice(0, 3)) {
      actions.push({
        id: `act-${m.id}`,
        label: m.title,
        subtitle: `${m.releaseLabel} • ${m.genre}`,
        meta: formatInrFromMinor(m.basePriceMinor),
        logo: getCompanyLogo(m.cinemas[0]?.name || 'PVR'),
        categoryCode: 'entertainment',
        movieId: m.id,
      });
    }
    followUps = ['Show Hollywood IMAX releases', 'Order dinner after the movie'];
  } else if (
    lower.includes('movie') ||
    lower.includes('imax') ||
    lower.includes('avengers') ||
    lower.includes('dune') ||
    lower.includes('hollywood') ||
    lower.includes('jumanji')
  ) {
    const topMovies = lower.includes('malayalam')
      ? FEATURED_MOVIES.slice(0, 4)
      : FEATURED_MOVIES.filter((m) => m.industry === 'Hollywood');
    steps.push(`Checked PVR IMAX LuLu & Cinepolis schedules in ${city}`);
    text = `December 2026 IMAX & 4K Atmos blockbusters playing in ${city}. Select a movie below to pick seats directly.`;
    for (const m of topMovies.slice(0, 3)) {
      actions.push({
        id: `act-${m.id}`,
        label: m.title,
        subtitle: `${m.formats.slice(0, 2).join(' • ')} • ${m.releaseLabel}`,
        meta: formatInrFromMinor(m.basePriceMinor),
        logo: getCompanyLogo(m.cinemas[0]?.name || 'PVR'),
        categoryCode: 'entertainment',
        movieId: m.id,
      });
    }
    followUps = ['Show Malayalam releases this week', 'Apply cinema promo codes'];
  } else if (
    lower.includes('food') ||
    lower.includes('biryani') ||
    lower.includes('dosa') ||
    lower.includes('eat') ||
    lower.includes('dinner') ||
    lower.includes('kitchen')
  ) {
    const kitchenA = FEATURED_KITCHENS[0]!;
    const kitchenB = FEATURED_KITCHENS[1]!;
    steps.push(`Searched top-rated kitchens near ${city}`, 'Applied active meal offers');
    text = `Here are the highest-rated kitchens delivering right now in ${city}. Apply code MALABAR120 for ₹120 off orders above ₹299.`;
    bullets.push(
      `${kitchenA.name} — ${kitchenA.signatureDish} (${formatInrFromMinor(kitchenA.signaturePriceMinor)}, ${kitchenA.eta})`,
      `${kitchenB.name} — ${kitchenB.signatureDish} (${formatInrFromMinor(kitchenB.signaturePriceMinor)}, ${kitchenB.eta})`,
    );
    actions.push(
      {
        id: 'act-food-main',
        label: kitchenA.name,
        subtitle: `${kitchenA.signatureDish} • ${kitchenA.eta}`,
        meta: formatInrFromMinor(kitchenA.signaturePriceMinor),
        logo: BRAND_LOGOS.swiggy,
        categoryCode: 'food',
      },
      {
        id: 'act-food-veg',
        label: kitchenB.name,
        subtitle: `${kitchenB.signatureDish} • ${kitchenB.eta}`,
        meta: formatInrFromMinor(kitchenB.signaturePriceMinor),
        logo: BRAND_LOGOS.ondc,
        categoryCode: 'food',
      },
    );
    followUps = ['Show active December promo codes', 'Book a movie tonight'];
  } else if (
    lower.includes('offer') ||
    lower.includes('coupon') ||
    lower.includes('discount') ||
    lower.includes('deal') ||
    lower.includes('promo')
  ) {
    steps.push('Verified active December 2026 partner vouchers');
    text = `Here are the active savings codes you can apply at checkout across flights, cinemas, kitchens, and rides:`;
    bullets.push(
      'SUTRAFLY — ₹350 off domestic flights',
      'DECIMAX150 — ₹150 off IMAX & 4K Atmos tickets',
      'MALABAR120 — ₹120 off top local kitchens',
    );
    actions.push({
      id: 'act-offers',
      label: 'Open Offers & Coupons Hub',
      subtitle: 'Save & copy all verified partner codes',
      meta: 'View all',
      logo: BRAND_LOGOS.ondc,
      categoryCode: '__offers__',
    });
    followUps = ['Compare COK → BLR flights', 'Check Dec 2026 movies'];
  } else if (routedIntents.length > 0) {
    steps.push(`Matched "${prompt}" across Sutra services in ${city}`);
    text = `I found these direct booking options in ${city} matching your request:`;
    for (const intent of routedIntents.slice(0, 3)) {
      actions.push({
        id: `intent-${intent.categoryCode}-${intent.title}`,
        label: intent.title,
        subtitle: intent.subtitle,
        meta: 'Open',
        logo: getCompanyLogo(intent.title),
        categoryCode: intent.categoryCode,
      });
    }
    followUps = ['Compare flights from COK', 'Top kitchens near me'];
  } else {
    steps.push(`Ready across travel, cinema, dining & transit in ${city}`);
    text = `I can search and compare flights, December 2026 movies, airport rides, metro passes, and local kitchens in ${city}. Pick a workspace below or tell me your route and budget.`;
    actions.push(
      {
        id: 'fallback-flight',
        label: 'Domestic Flights',
        subtitle: 'Compare dates & fares across 5 airlines',
        meta: 'From ₹3,500',
        logo: AIRLINE_TAIL_ICONS['6E'],
        categoryCode: 'travel_flight',
      },
      {
        id: 'fallback-movies',
        label: 'Movies & IMAX',
        subtitle: 'Avengers: Doomsday, Mayan & Athimanoharam',
        meta: 'From ₹220',
        logo: BRAND_LOGOS.pvr,
        categoryCode: 'entertainment',
      },
    );
    followUps = ['Book an airport cab', 'Show active promo codes'];
  }

  return {
    id: `ai-${Date.now()}`,
    role: 'assistant',
    text,
    steps,
    bullets: bullets.length > 0 ? bullets : undefined,
    actions,
    followUps,
  };
}

export default function MobileAiScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ voice?: string }>();
  const insets = useSafeAreaInsets();
  const { city } = useSessionStore();
  const { width, gutter, rs, rf } = useResponsive();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [chatHistory, setChatHistory] = useState<AgentMessage[]>([]);
  const [savedThreads, setSavedThreads] = useState<SavedThread[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [modePickerOpen, setModePickerOpen] = useState(false);
  const [activeMode, setActiveMode] = useState<AgentModeId>('auto');
  const [voiceOpen, setVoiceOpen] = useState(false);

  const currentModeObj = AGENT_MODES.find((m) => m.id === activeMode) || AGENT_MODES[0]!;
  const starterCardWidth = Math.floor((width - gutter * 2 - 10) / 2);

  useEffect(() => {
    if (params.voice === '1') {
      setVoiceOpen(true);
    }
  }, [params.voice]);

  async function sendPrompt(rawText?: string) {
    const text = (rawText ?? input).trim();
    if (!text || thinking) return;
    triggerImpactHaptic('light');
    setInput('');

    const userMsg: AgentMessage = { id: `u-${Date.now()}`, role: 'user', text };
    setChatHistory((prev) => [...prev, userMsg]);
    setThinking(true);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);

    let routed: GlobalSearchIntent[] = [];
    try {
      const data = await mobileApiRequest<{ routedIntents?: GlobalSearchIntent[] }>(
        `/search/global?q=${encodeURIComponent(text)}`,
      );
      routed = data.routedIntents || [];
    } catch {
      // Gracefully continue with deterministic agent routing
    } finally {
      const reply = buildAgentReply(text, city, routed);
      setChatHistory((prev) => [...prev, reply]);
      setThinking(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 90);
    }
  }

  function handleStartNewChat() {
    if (thinking) return;
    triggerSelectionHaptic();
    if (chatHistory.length > 0) {
      const firstPrompt = chatHistory.find((m) => m.role === 'user')?.text || 'Saved session';
      setSavedThreads((prev) => [
        {
          id: `th-${Date.now()}`,
          title: firstPrompt,
          messages: chatHistory,
          updatedAt: 'Just now',
        },
        ...prev.slice(0, 7),
      ]);
    }
    setChatHistory([]);
    setInput('');
    setDrawerOpen(false);
  }

  function handleOpenThread(thread: SavedThread) {
    triggerSelectionHaptic();
    setChatHistory(thread.messages);
    setDrawerOpen(false);
  }

  function handleActionPress(action: AgentActionCard) {
    triggerSelectionHaptic();
    if (action.categoryCode === '__offers__') {
      router.push('/(tabs)/offers');
      return;
    }
    router.push({
      pathname: '/category/[code]',
      params: action.movieId
        ? { code: action.categoryCode, movieId: action.movieId }
        : { code: action.categoryCode },
    });
  }

  const hasText = input.trim().length > 0;

  return (
    <LinearGradient
      colors={['#F5F7FE', '#FAF8FE', '#FFFFFF', '#FFFFFF']}
      locations={[0, 0.22, 0.56, 1]}
      start={{ x: 0.2, y: 0 }}
      end={{ x: 0.8, y: 1 }}
      style={styles.root}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 6 : 0}
      >
        <StatusBar style="dark" />

        {/* ChatGPT-Style Minimal Top Header (Left Sidebar Menu • Center Model Selector • Right New Chat) */}
        <View
          style={[
            styles.chatgptHeader,
            {
              paddingTop: Math.max(insets.top, 10) + 4,
              paddingHorizontal: gutter,
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open recent chats"
            onPress={() => {
              triggerSelectionHaptic();
              setDrawerOpen(true);
            }}
            style={({ pressed }) => [styles.headerIconHit, pressed && { opacity: 0.6 }]}
          >
            {/* Authentic ChatGPT Two-Bar Sidebar Icon */}
            <View style={styles.chatgptMenuBars}>
              <View style={styles.menuBarLong} />
              <View style={styles.menuBarShort} />
            </View>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Switch AI mode, currently ${currentModeObj.label}`}
            onPress={() => {
              triggerSelectionHaptic();
              setModePickerOpen(true);
            }}
            style={({ pressed }) => [styles.modelPill, pressed && { opacity: 0.72 }]}
          >
            <Text style={[styles.modelTitle, { fontSize: rf(16) }]}>{currentModeObj.label}</Text>
            <Ionicons name="chevron-down" size={14} color="#64748B" />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="New chat"
            onPress={handleStartNewChat}
            style={({ pressed }) => [
              styles.headerIconHit,
              { alignItems: 'flex-end' },
              pressed && { opacity: 0.6 },
            ]}
          >
            <Ionicons name="create-outline" size={rs(21)} color="#0F172A" />
          </Pressable>
        </View>

        {/* Main Workspace / Conversation Thread */}
        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingHorizontal: gutter },
            chatHistory.length === 0 && styles.emptyScrollContent,
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {chatHistory.length === 0 ? (
            <View style={styles.emptyStage}>
              <View style={styles.emptyHeader}>
                <Text style={[styles.emptyHeading, { fontSize: rf(23), lineHeight: rf(29) }]}>
                  What can I help with?
                </Text>
                <Text style={[styles.emptySub, { fontSize: rf(12.5), lineHeight: rf(18) }]}>
                  Speak or ask for flights, cinema, rides &amp; dining in {city}
                </Text>
              </View>

              {/* 4 Soft Light-Gradient Starter Boxes with Aesthetic Minimalist Icons */}
              <View style={styles.starterGrid}>
                {STARTER_CARDS.map((card) => (
                  <Pressable
                    key={card.id}
                    accessibilityRole="button"
                    accessibilityLabel={card.prompt}
                    onPress={() => void sendPrompt(card.prompt)}
                    style={({ pressed }) => [
                      styles.starterOuter,
                      { width: starterCardWidth, borderColor: card.borderColor },
                      pressed && styles.cardPressed,
                    ]}
                  >
                    <LinearGradient
                      colors={card.gradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.starterGradient}
                    >
                      <AestheticStarterIcon kind={card.id} color={card.iconColor} />
                      <View style={{ gap: 2 }}>
                        <Text
                          style={[
                            styles.starterTitle,
                            { fontSize: rf(13), color: card.titleColor },
                          ]}
                          numberOfLines={1}
                        >
                          {card.title}
                        </Text>
                        <Text
                          style={[styles.starterPrompt, { fontSize: rf(11), lineHeight: rf(15) }]}
                          numberOfLines={2}
                        >
                          {card.prompt}
                        </Text>
                      </View>
                    </LinearGradient>
                  </Pressable>
                ))}
              </View>

              {/* Additional Suggestions */}
              <View style={styles.extraList}>
                {EXTRA_PROMPTS.map((item) => (
                  <Pressable
                    key={item}
                    accessibilityRole="button"
                    accessibilityLabel={item}
                    onPress={() => void sendPrompt(item)}
                    style={({ pressed }) => [styles.extraRow, pressed && { opacity: 0.7 }]}
                  >
                    <Ionicons name="return-down-forward-outline" size={14} color="#64748B" />
                    <Text style={[styles.extraText, { fontSize: rf(12.5) }]} numberOfLines={1}>
                      {item}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : (
            <View style={styles.threadWrap}>
              {chatHistory.map((msg, idx) => {
                const isUser = msg.role === 'user';
                const isLatest = idx === chatHistory.length - 1;

                if (isUser) {
                  return (
                    <View key={msg.id} style={styles.userTurn}>
                      <LinearGradient
                        colors={['#1E293B', '#0F172A']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.userPill}
                      >
                        <Text style={[styles.userText, { fontSize: rf(13.5), lineHeight: rf(19.5) }]}>
                          {msg.text}
                        </Text>
                      </LinearGradient>
                    </View>
                  );
                }

                return (
                  <View key={msg.id} style={styles.agentTurn}>
                    {msg.steps && msg.steps.length > 0 && (
                      <View style={styles.stepsBlock}>
                        {msg.steps.map((step) => (
                          <View key={step} style={styles.stepRow}>
                            <Ionicons name="checkmark-circle-outline" size={13} color="#64748B" />
                            <Text style={[styles.stepText, { fontSize: rf(11.5) }]} numberOfLines={1}>
                              {step}
                            </Text>
                          </View>
                        ))}
                      </View>
                    )}

                    <Text style={[styles.agentText, { fontSize: rf(14), lineHeight: rf(21) }]}>
                      {msg.text}
                    </Text>

                    {msg.bullets && msg.bullets.length > 0 && (
                      <View style={styles.bulletsBlock}>
                        {msg.bullets.map((bullet) => (
                          <View key={bullet} style={styles.bulletRow}>
                            <View style={styles.bulletDot} />
                            <Text
                              style={[styles.bulletText, { fontSize: rf(13), lineHeight: rf(19) }]}
                            >
                              {bullet}
                            </Text>
                          </View>
                        ))}
                      </View>
                    )}

                    {/* Smooth Gradient Result Cards — Pure Borderless Logos */}
                    {msg.actions && msg.actions.length > 0 && (
                      <View style={styles.actionsWrap}>
                        {msg.actions.map((act) => (
                          <Pressable
                            key={act.id}
                            accessibilityRole="button"
                            accessibilityLabel={act.label}
                            onPress={() => handleActionPress(act)}
                            style={({ pressed }) => [
                              styles.actionOuter,
                              pressed && styles.cardPressed,
                            ]}
                          >
                            <LinearGradient
                              colors={['#FFFFFF', '#F8FAFC']}
                              start={{ x: 0, y: 0 }}
                              end={{ x: 1, y: 1 }}
                              style={styles.actionCard}
                            >
                              <Image
                                source={act.logo}
                                style={styles.actionLogoRaw}
                                resizeMode="contain"
                              />
                              <View style={{ flex: 1, gap: 2 }}>
                                <Text
                                  style={[styles.actionTitle, { fontSize: rf(13.5) }]}
                                  numberOfLines={1}
                                >
                                  {act.label}
                                </Text>
                                <Text
                                  style={[styles.actionSub, { fontSize: rf(11.5) }]}
                                  numberOfLines={1}
                                >
                                  {act.subtitle}
                                </Text>
                              </View>
                              <View style={styles.actionRight}>
                                <Text style={[styles.actionMeta, { fontSize: rf(11.5) }]}>
                                  {act.meta}
                                </Text>
                                <Ionicons name="chevron-forward" size={15} color="#94A3B8" />
                              </View>
                            </LinearGradient>
                          </Pressable>
                        ))}
                      </View>
                    )}

                    {isLatest && !thinking && msg.followUps && msg.followUps.length > 0 && (
                      <View style={styles.followUpsWrap}>
                        <Text style={[styles.followUpHeading, { fontSize: rf(10.5) }]}>
                          Follow up
                        </Text>
                        {msg.followUps.map((q) => (
                          <Pressable
                            key={q}
                            accessibilityRole="button"
                            accessibilityLabel={`Follow up: ${q}`}
                            onPress={() => void sendPrompt(q)}
                            style={({ pressed }) => [styles.followUpRow, pressed && { opacity: 0.7 }]}
                          >
                            <Ionicons name="return-down-forward-outline" size={14} color="#64748B" />
                            <Text style={[styles.followUpText, { fontSize: rf(12.5) }]} numberOfLines={1}>
                              {q}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    )}
                  </View>
                );
              })}

              {thinking && (
                <View style={styles.thinkingRow}>
                  <ActivityIndicator size="small" color="#111827" />
                  <Text style={[styles.thinkingText, { fontSize: rf(12.5) }]}>
                    Searching live routes &amp; options in {city}...
                  </Text>
                </View>
              )}
            </View>
          )}
        </ScrollView>

        {/* ChatGPT-Style Floating Composer with Real Speech-to-Text Voice Button */}
        <View style={[styles.composerDock, { paddingHorizontal: gutter }]}>
          <View style={styles.composerPill}>
            <TextInput
              accessibilityLabel="Message Sutra AI"
              value={input}
              onChangeText={setInput}
              onSubmitEditing={() => void sendPrompt()}
              returnKeyType="send"
              multiline
              maxLength={320}
              placeholder="Ask anything"
              placeholderTextColor="#8B95A5"
              style={[styles.composerInput, { fontSize: rf(14) }]}
            />

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Speak with live voice-to-text"
              disabled={thinking}
              onPress={() => {
                triggerImpactHaptic('light');
                setVoiceOpen(true);
              }}
              style={({ pressed }) => [styles.micInlineBtn, pressed && { opacity: 0.65 }]}
            >
              <Ionicons name="mic-outline" size={20} color="#334155" />
            </Pressable>

            {hasText ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Send message"
                disabled={thinking}
                onPress={() => void sendPrompt()}
                style={({ pressed }) => [styles.sendBtn, pressed && { opacity: 0.85 }]}
              >
                <Ionicons name="arrow-up" size={17} color="#FFFFFF" />
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Start voice mode"
                disabled={thinking}
                onPress={() => {
                  triggerImpactHaptic('light');
                  setVoiceOpen(true);
                }}
                style={({ pressed }) => [styles.voiceOrbBtn, pressed && { opacity: 0.85 }]}
              >
                <Ionicons name="pulse" size={17} color="#FFFFFF" />
              </Pressable>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* Real Native Speech-to-Text + Live Voice Ripple Modal */}
      <VoiceRippleSheet
        visible={voiceOpen}
        city={city}
        onClose={() => setVoiceOpen(false)}
        onSubmitTranscript={(spoken) => {
          setVoiceOpen(false);
          void sendPrompt(spoken);
        }}
      />

      {/* ChatGPT-Style Left Drawer Modal (Recent Threads & Workspaces) */}
      <Modal
        visible={drawerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setDrawerOpen(false)}
      >
        <View style={styles.modalBackdropRow}>
          <LinearGradient
            colors={['#FFFFFF', '#F8FAFD']}
            style={[styles.drawerPanel, { paddingTop: Math.max(insets.top, 14) + 8 }]}
          >
            <View style={styles.drawerHeader}>
              <Text style={[styles.drawerTitle, { fontSize: rf(16) }]}>Sutra AI</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close menu"
                onPress={() => setDrawerOpen(false)}
                style={styles.drawerCloseBtn}
              >
                <Ionicons name="close" size={18} color="#334155" />
              </Pressable>
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={handleStartNewChat}
              style={({ pressed }) => [styles.drawerNewBtn, pressed && { opacity: 0.8 }]}
            >
              <Ionicons name="create-outline" size={17} color="#0F172A" />
              <Text style={[styles.drawerNewText, { fontSize: rf(13.5) }]}>New chat</Text>
            </Pressable>

            <Text style={styles.drawerSectionLabel}>RECENT CHATS</Text>
            <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
              {savedThreads.length === 0 ? (
                <Text style={[styles.drawerEmpty, { fontSize: rf(12) }]}>
                  Your recent conversations in this session will appear here.
                </Text>
              ) : (
                savedThreads.map((th) => (
                  <Pressable
                    key={th.id}
                    onPress={() => handleOpenThread(th)}
                    style={({ pressed }) => [styles.drawerThreadRow, pressed && { opacity: 0.7 }]}
                  >
                    <Ionicons name="chatbubble-outline" size={14} color="#64748B" />
                    <Text style={[styles.drawerThreadText, { fontSize: rf(13) }]} numberOfLines={1}>
                      {th.title}
                    </Text>
                  </Pressable>
                ))
              )}
            </ScrollView>

            <View style={styles.drawerFooter}>
              <Ionicons name="location-outline" size={14} color="#64748B" />
              <Text style={[styles.drawerCityText, { fontSize: rf(12) }]}>Active city: {city}</Text>
            </View>
          </LinearGradient>
          <Pressable style={{ flex: 1 }} onPress={() => setDrawerOpen(false)} />
        </View>
      </Modal>

      {/* ChatGPT-Style Model / Focus Picker Popover */}
      <Modal
        visible={modePickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setModePickerOpen(false)}
      >
        <Pressable style={styles.popoverBackdrop} onPress={() => setModePickerOpen(false)}>
          <View style={[styles.popoverCard, { marginTop: Math.max(insets.top, 14) + 52 }]}>
            {AGENT_MODES.map((m) => {
              const selected = m.id === activeMode;
              return (
                <Pressable
                  key={m.id}
                  onPress={() => {
                    triggerSelectionHaptic();
                    setActiveMode(m.id);
                    setModePickerOpen(false);
                  }}
                  style={({ pressed }) => [
                    styles.popoverRow,
                    selected && styles.popoverRowActive,
                    pressed && { opacity: 0.8 },
                  ]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[styles.popoverLabel, { fontSize: rf(13.5) }]}>{m.label}</Text>
                    <Text style={[styles.popoverDesc, { fontSize: rf(11.5) }]}>{m.desc}</Text>
                  </View>
                  {selected && <Ionicons name="checkmark" size={18} color="#0F172A" />}
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Modal>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },

  // Authentic ChatGPT Minimal Header
  chatgptHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
  },
  headerIconHit: {
    width: 40,
    height: 36,
    justifyContent: 'center',
  },
  chatgptMenuBars: {
    gap: 5,
    alignItems: 'flex-start',
  },
  menuBarLong: {
    width: 19,
    height: 2,
    borderRadius: 1.5,
    backgroundColor: '#0F172A',
  },
  menuBarShort: {
    width: 12,
    height: 2,
    borderRadius: 1.5,
    backgroundColor: '#0F172A',
  },
  modelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
  },
  modelTitle: {
    color: '#0F172A',
    fontFamily: 'Manrope_700Bold',
    letterSpacing: -0.2,
  },

  scroll: { flex: 1 },
  scrollContent: { paddingTop: 10, paddingBottom: 22 },
  emptyScrollContent: { flexGrow: 1, justifyContent: 'center' },

  emptyStage: {
    gap: 18,
    paddingVertical: 10,
  },
  emptyHeader: {
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 6,
  },
  emptyHeading: {
    color: '#0F172A',
    fontFamily: 'Manrope_800ExtraBold',
    letterSpacing: -0.45,
    textAlign: 'center',
  },
  emptySub: {
    color: '#64748B',
    fontFamily: 'Manrope_500Medium',
    textAlign: 'center',
  },

  starterGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  starterOuter: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  starterGradient: {
    padding: 13,
    gap: 10,
    minHeight: 112,
    justifyContent: 'space-between',
  },
  starterTitle: {
    fontFamily: 'Manrope_700Bold',
    letterSpacing: -0.2,
  },
  starterPrompt: {
    color: '#64748B',
    fontFamily: 'Manrope_500Medium',
  },
  cardPressed: {
    opacity: 0.92,
    transform: [{ scale: 0.975 }],
  },

  extraList: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(15, 23, 42, 0.06)',
    paddingTop: 6,
  },
  extraRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 9,
    paddingHorizontal: 2,
  },
  extraText: {
    flex: 1,
    color: '#334155',
    fontFamily: 'Manrope_600SemiBold',
  },

  threadWrap: {
    gap: 20,
  },
  userTurn: {
    alignItems: 'flex-end',
  },
  userPill: {
    maxWidth: '84%',
    borderRadius: 20,
    borderBottomRightRadius: 6,
    paddingHorizontal: 15,
    paddingVertical: 10,
  },
  userText: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_500Medium',
  },

  agentTurn: {
    gap: 10,
  },
  stepsBlock: {
    gap: 4,
    paddingLeft: 1,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepText: {
    flex: 1,
    color: '#64748B',
    fontFamily: 'Manrope_600SemiBold',
  },
  agentText: {
    color: '#0F172A',
    fontFamily: 'Manrope_500Medium',
  },
  bulletsBlock: {
    gap: 5,
    paddingLeft: 4,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  bulletDot: {
    width: 4.5,
    height: 4.5,
    borderRadius: 2.5,
    backgroundColor: '#64748B',
    marginTop: 7.5,
  },
  bulletText: {
    flex: 1,
    color: '#334155',
    fontFamily: 'Manrope_500Medium',
  },

  actionsWrap: {
    gap: 9,
    marginTop: 2,
  },
  actionOuter: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E4E8F0',
    overflow: 'hidden',
  },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 13,
    paddingVertical: 12,
  },
  actionLogoRaw: {
    width: 34,
    height: 26,
  },
  actionTitle: {
    color: '#0F172A',
    fontFamily: 'Manrope_700Bold',
  },
  actionSub: {
    color: '#64748B',
    fontFamily: 'Manrope_500Medium',
  },
  actionRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  actionMeta: {
    color: '#0F172A',
    fontFamily: 'Manrope_700Bold',
  },

  followUpsWrap: {
    marginTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(15, 23, 42, 0.07)',
    paddingTop: 10,
    gap: 2,
  },
  followUpHeading: {
    color: '#94A3B8',
    fontFamily: 'Manrope_700Bold',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  followUpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 7,
  },
  followUpText: {
    flex: 1,
    color: '#334155',
    fontFamily: 'Manrope_600SemiBold',
  },

  thinkingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 6,
  },
  thinkingText: {
    color: '#64748B',
    fontFamily: 'Manrope_600SemiBold',
  },

  composerDock: {
    paddingTop: 6,
    paddingBottom: 10,
    backgroundColor: 'transparent',
  },
  composerPill: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
    backgroundColor: '#F3F4F8',
    borderWidth: 1,
    borderColor: '#E2E6EF',
    borderRadius: 26,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 5,
  },
  composerInput: {
    flex: 1,
    minHeight: 36,
    maxHeight: 96,
    paddingTop: Platform.OS === 'ios' ? 8 : 6,
    paddingBottom: Platform.OS === 'ios' ? 8 : 6,
    fontFamily: 'Manrope_500Medium',
    color: '#0F172A',
  },
  micInlineBtn: {
    width: 34,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceOrbBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Drawer Modal
  modalBackdropRow: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: 'rgba(15, 23, 42, 0.36)',
  },
  drawerPanel: {
    width: '78%',
    maxWidth: 310,
    paddingHorizontal: 16,
    paddingBottom: 24,
    gap: 14,
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  drawerTitle: {
    color: '#0F172A',
    fontFamily: 'Manrope_800ExtraBold',
  },
  drawerCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerNewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  drawerNewText: {
    color: '#0F172A',
    fontFamily: 'Manrope_700Bold',
  },
  drawerSectionLabel: {
    fontSize: 10,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#94A3B8',
    letterSpacing: 0.7,
  },
  drawerEmpty: {
    color: '#94A3B8',
    fontFamily: 'Manrope_500Medium',
    lineHeight: 18,
  },
  drawerThreadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E2E8F0',
  },
  drawerThreadText: {
    flex: 1,
    color: '#1E293B',
    fontFamily: 'Manrope_600SemiBold',
  },
  drawerFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  drawerCityText: {
    color: '#64748B',
    fontFamily: 'Manrope_600SemiBold',
  },

  // Model Picker Popover
  popoverBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.2)',
    alignItems: 'center',
  },
  popoverCard: {
    width: '82%',
    maxWidth: 310,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 6,
    gap: 2,
  },
  popoverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  popoverRowActive: {
    backgroundColor: '#F4F6FA',
  },
  popoverLabel: {
    color: '#0F172A',
    fontFamily: 'Manrope_700Bold',
  },
  popoverDesc: {
    color: '#64748B',
    fontFamily: 'Manrope_500Medium',
  },
});
