import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  type ImageSourcePropType,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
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

interface GlobalSearchIntent {
  categoryCode: string;
  title: string;
  subtitle: string;
  mode: string;
}

interface StarterCard {
  id: string;
  title: string;
  prompt: string;
  logo: ImageSourcePropType;
}

const STARTER_CARDS: StarterCard[] = [
  {
    id: 'starter-flights',
    title: 'Compare flights',
    prompt: 'Cheapest non-stop flights COK to BLR this week',
    logo: AIRLINE_TAIL_ICONS['6E'],
  },
  {
    id: 'starter-movies',
    title: 'Movies & IMAX',
    prompt: 'Dec 2026 Malayalam & Hollywood IMAX showtimes',
    logo: BRAND_LOGOS.pvr,
  },
  {
    id: 'starter-rides',
    title: 'Airport rides',
    prompt: 'Book an airport cab from MG Road right now',
    logo: BRAND_LOGOS.uber,
  },
  {
    id: 'starter-food',
    title: 'Order food',
    prompt: 'Top rated Malabar biryani kitchens under ₹300',
    logo: BRAND_LOGOS.swiggy,
  },
];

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
    steps.push(`Fetched Dec 2026 Malayalam releases in ${city}`, 'Checked PVR, Cinepolis & 4K Atmos slots');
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
  const insets = useSafeAreaInsets();
  const { city } = useSessionStore();
  const { width, gutter, rs, rf } = useResponsive();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [chatHistory, setChatHistory] = useState<AgentMessage[]>([]);

  const starterCardWidth = Math.floor((width - gutter * 2 - 10) / 2);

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

  function handleResetThread() {
    if (chatHistory.length === 0 || thinking) return;
    triggerSelectionHaptic();
    setChatHistory([]);
    setInput('');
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

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 6 : 0}
    >
      <StatusBar style="dark" />

      {/* Clean Minimal Real-Agent Platform Top Bar (No Header Animation) */}
      <View
        style={[
          styles.topBar,
          {
            paddingTop: Math.max(insets.top, 10) + 6,
            paddingHorizontal: gutter,
          },
        ]}
      >
        <View style={styles.topBarLeft}>
          <View style={[styles.brandGlyph, { width: rs(28), height: rs(28), borderRadius: rs(9) }]}>
            <Ionicons name="sparkles" size={rs(14)} color="#FFFFFF" />
          </View>
          <View>
            <Text style={[styles.topTitle, { fontSize: rf(15.5) }]}>Sutra Agent</Text>
            <Text style={[styles.topCity, { fontSize: rf(11) }]}>{city} • Travel, Cinema &amp; Local</Text>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Start a new chat"
          disabled={chatHistory.length === 0 || thinking}
          onPress={handleResetThread}
          style={({ pressed }) => [
            styles.newChatBtn,
            (chatHistory.length === 0 || thinking) && { opacity: 0.35 },
            pressed && { opacity: 0.75 },
          ]}
        >
          <Ionicons name="create-outline" size={rs(18)} color="#111827" />
        </Pressable>
      </View>

      {/* Main Agent Workspace / Conversation Feed */}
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
              <Text style={[styles.emptyHeading, { fontSize: rf(22), lineHeight: rf(28) }]}>
                What can I book for you?
              </Text>
              <Text style={[styles.emptySub, { fontSize: rf(13), lineHeight: rf(19) }]}>
                Search live routes, compare fares, pick cinema seats, or order in {city}.
              </Text>
            </View>

            {/* 2x2 Real-Logo Agent Starter Grid */}
            <View style={styles.starterGrid}>
              {STARTER_CARDS.map((card) => (
                <Pressable
                  key={card.id}
                  accessibilityRole="button"
                  accessibilityLabel={card.prompt}
                  onPress={() => void sendPrompt(card.prompt)}
                  style={({ pressed }) => [
                    styles.starterCard,
                    { width: starterCardWidth },
                    pressed && styles.starterCardPressed,
                  ]}
                >
                  <View style={styles.starterLogoFrame}>
                    <Image source={card.logo} style={styles.starterLogo} resizeMode="contain" />
                  </View>
                  <Text style={[styles.starterTitle, { fontSize: rf(13) }]} numberOfLines={1}>
                    {card.title}
                  </Text>
                  <Text
                    style={[styles.starterPrompt, { fontSize: rf(11.5), lineHeight: rf(16) }]}
                    numberOfLines={2}
                  >
                    {card.prompt}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* Subtle Additional Suggestions */}
            <View style={styles.extraList}>
              {EXTRA_PROMPTS.map((item) => (
                <Pressable
                  key={item}
                  accessibilityRole="button"
                  accessibilityLabel={item}
                  onPress={() => void sendPrompt(item)}
                  style={({ pressed }) => [styles.extraRow, pressed && { opacity: 0.75 }]}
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
                    <View style={styles.userPill}>
                      <Text style={[styles.userText, { fontSize: rf(13.5), lineHeight: rf(19.5) }]}>
                        {msg.text}
                      </Text>
                    </View>
                  </View>
                );
              }

              return (
                <View key={msg.id} style={styles.agentTurn}>
                  {/* Tool Execution Trace Steps */}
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

                  {/* Full-Width Editorial Agent Reply */}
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

                  {/* Interactive Tool Result Cards with Official Logos */}
                  {msg.actions && msg.actions.length > 0 && (
                    <View style={styles.actionsWrap}>
                      {msg.actions.map((act) => (
                        <Pressable
                          key={act.id}
                          accessibilityRole="button"
                          accessibilityLabel={act.label}
                          onPress={() => handleActionPress(act)}
                          style={({ pressed }) => [
                            styles.actionCard,
                            pressed && styles.actionCardPressed,
                          ]}
                        >
                          <View style={styles.actionLogoWrap}>
                            <Image source={act.logo} style={styles.actionLogo} resizeMode="contain" />
                          </View>
                          <View style={{ flex: 1, gap: 2 }}>
                            <Text style={[styles.actionTitle, { fontSize: rf(13) }]} numberOfLines={1}>
                              {act.label}
                            </Text>
                            <Text style={[styles.actionSub, { fontSize: rf(11.5) }]} numberOfLines={1}>
                              {act.subtitle}
                            </Text>
                          </View>
                          <View style={styles.actionRight}>
                            <Text style={[styles.actionMeta, { fontSize: rf(11.5) }]}>
                              {act.meta}
                            </Text>
                            <Ionicons name="chevron-forward" size={15} color="#94A3B8" />
                          </View>
                        </Pressable>
                      ))}
                    </View>
                  )}

                  {/* Contextual Follow-Up Suggestions */}
                  {isLatest && !thinking && msg.followUps && msg.followUps.length > 0 && (
                    <View style={styles.followUpsWrap}>
                      <Text style={[styles.followUpHeading, { fontSize: rf(11) }]}>Follow up</Text>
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
                  Searching routes &amp; inventory in {city}...
                </Text>
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {/* Sleek Floating Pill Agent Composer */}
      <View style={[styles.composerDock, { paddingHorizontal: gutter }]}>
        <View style={styles.composerPill}>
          <TextInput
            accessibilityLabel="Message Sutra Agent"
            value={input}
            onChangeText={setInput}
            onSubmitEditing={() => void sendPrompt()}
            returnKeyType="send"
            multiline
            maxLength={320}
            placeholder={`Ask Sutra Agent in ${city}...`}
            placeholderTextColor="#8B95A5"
            style={[styles.composerInput, { fontSize: rf(13.5) }]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send message"
            disabled={!input.trim() || thinking}
            onPress={() => void sendPrompt()}
            style={({ pressed }) => [
              styles.sendBtn,
              (!input.trim() || thinking) && styles.sendBtnDisabled,
              pressed && { opacity: 0.85 },
            ]}
          >
            <Ionicons name="arrow-up" size={17} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#ECEEF2',
  },
  topBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandGlyph: {
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: {
    color: '#0F172A',
    fontFamily: 'Manrope_800ExtraBold',
    letterSpacing: -0.25,
  },
  topCity: {
    color: '#64748B',
    fontFamily: 'Manrope_500Medium',
  },
  newChatBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F4F5F7',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },

  scroll: { flex: 1 },
  scrollContent: { paddingTop: 14, paddingBottom: 22 },
  emptyScrollContent: { flexGrow: 1, justifyContent: 'center' },

  emptyStage: {
    gap: 18,
    paddingVertical: 12,
  },
  emptyHeader: {
    gap: 5,
    paddingHorizontal: 2,
  },
  emptyHeading: {
    color: '#0F172A',
    fontFamily: 'Manrope_800ExtraBold',
    letterSpacing: -0.45,
  },
  emptySub: {
    color: '#64748B',
    fontFamily: 'Manrope_500Medium',
  },

  starterGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  starterCard: {
    backgroundColor: '#FAFAFB',
    borderWidth: 1,
    borderColor: '#E6E9EF',
    borderRadius: 15,
    padding: 12,
    gap: 6,
  },
  starterCardPressed: {
    backgroundColor: '#F1F3F7',
    borderColor: '#D1D7E2',
  },
  starterLogoFrame: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8EBF0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  starterLogo: {
    width: 24,
    height: 24,
  },
  starterTitle: {
    color: '#0F172A',
    fontFamily: 'Manrope_700Bold',
  },
  starterPrompt: {
    color: '#64748B',
    fontFamily: 'Manrope_500Medium',
  },

  extraList: {
    borderTopWidth: 1,
    borderTopColor: '#EEF0F4',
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
    backgroundColor: '#111827',
    borderRadius: 18,
    borderBottomRightRadius: 5,
    paddingHorizontal: 14,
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
    color: '#111827',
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
    gap: 8,
    marginTop: 2,
  },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FAFAFB',
    borderWidth: 1,
    borderColor: '#E5E8EE',
    borderRadius: 14,
    padding: 11,
  },
  actionCardPressed: {
    backgroundColor: '#F1F3F7',
  },
  actionLogoWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8EBF0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLogo: {
    width: 28,
    height: 28,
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
    color: '#111827',
    fontFamily: 'Manrope_700Bold',
  },

  followUpsWrap: {
    marginTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#EEF0F4',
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
    paddingVertical: 9,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#ECEEF2',
  },
  composerPill: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    backgroundColor: '#F4F5F7',
    borderWidth: 1,
    borderColor: '#E2E6EC',
    borderRadius: 24,
    paddingLeft: 15,
    paddingRight: 6,
    paddingVertical: 5,
  },
  composerInput: {
    flex: 1,
    minHeight: 34,
    maxHeight: 96,
    paddingTop: Platform.OS === 'ios' ? 7 : 5,
    paddingBottom: Platform.OS === 'ios' ? 7 : 5,
    fontFamily: 'Manrope_500Medium',
    color: '#0F172A',
  },
  sendBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 1,
  },
  sendBtnDisabled: {
    backgroundColor: '#CBD5E1',
  },
});
