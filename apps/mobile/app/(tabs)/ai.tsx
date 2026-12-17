import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { formatInrFromMinor, radii } from '@sutra/design-system';
import { mobileApiRequest } from '../../src/lib/api';
import { FEATURED_KITCHENS, FEATURED_MOVIES } from '../../src/lib/media';
import { useSessionStore } from '../../src/store/session.store';
import { SutraLottie } from '../../src/components/SutraLottie';
import { triggerImpactHaptic, triggerSelectionHaptic } from '../../src/lib/haptics';

interface AiActionCard {
  id: string;
  label: string;
  subtitle: string;
  categoryCode: string;
  movieId?: string;
  badge: string;
}

interface ChatMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  actions?: AiActionCard[];
}

interface GlobalSearchIntent {
  categoryCode: string;
  title: string;
  subtitle: string;
  mode: string;
}

const QUICK_PROMPTS = [
  'Cheapest flight COK to BLR',
  'Malayalam movies Dec 2026',
  'Avengers & Dune IMAX',
  'Order biryani under ₹300',
  'Airport cab from MG Road',
  'Best promo offers today',
];

const AI_GRADIENT = [
  '#110A2E',
  '#1B1248',
  '#2A1E6B',
  '#413294',
  '#6457B6',
  '#8F86D0',
  '#BEB9E6',
  '#E3E1F4',
  '#F5F6FA',
] as const;

const GRADIENT_STOPS = [0, 0.14, 0.28, 0.43, 0.58, 0.72, 0.84, 0.93, 1] as const;

function buildSmartReply(prompt: string, city: string, routedIntents: GlobalSearchIntent[]): ChatMessage {
  const lower = prompt.toLowerCase();
  const actions: AiActionCard[] = [];
  let text = '';

  const isRideQuery =
    /\b(cab|cabs|ride|rides|auto|autos|taxi|uber|ola|pickup|drop)\b/i.test(lower);
  const isFlightQuery =
    !isRideQuery &&
    /\b(flight|flights|fly|airline|airlines|indigo|akasa|spicejet|air india|cok|blr|bom|del)\b/i.test(lower);

  if (isFlightQuery) {
    text = `Found low fares starting at ₹3,491 for non-stop flights from ${city}. Akasa Air, IndiGo & Air India Express have the lowest rates this week.`;
    actions.push({
      id: 'act-flight',
      label: 'Compare Flights',
      subtitle: 'Dates & fares across 5 airlines',
      categoryCode: 'travel_flight',
      badge: 'FROM ₹3,491',
    });
  } else if (isRideQuery) {
    text = `Upfront zero-surge ONDC Autos & Airport Sedans are 3 mins away in ${city}.`;
    actions.push({
      id: 'act-ride',
      label: 'Book Ride or Airport Cab',
      subtitle: `Pickup from ${city} • Verified PIN`,
      categoryCode: 'mobility',
      badge: '3 MINS ETA',
    });
  } else if (lower.includes('malayalam') || lower.includes('mayan') || lower.includes('athimanoharam') || lower.includes('mohanlal')) {
    const mlMovies = FEATURED_MOVIES.filter((m) => m.industry === 'Malayalam');
    text = `Top December 2026 Malayalam releases playing in ${city}: ${mlMovies.map((m) => m.title).join(', ')}. Tap any film to pick Dolby Atmos seats.`;
    for (const m of mlMovies.slice(0, 3)) {
      actions.push({
        id: `act-${m.id}`,
        label: m.title,
        subtitle: `${m.releaseLabel} • ${m.genre} • From ${formatInrFromMinor(m.basePriceMinor)}`,
        categoryCode: 'entertainment',
        movieId: m.id,
        badge: `★ ${m.rating}`,
      });
    }
  } else if (lower.includes('movie') || lower.includes('imax') || lower.includes('avengers') || lower.includes('dune') || lower.includes('hollywood') || lower.includes('jumanji')) {
    const hwMovies = FEATURED_MOVIES.filter((m) => m.industry === 'Hollywood');
    text = `Big December 2026 Hollywood IMAX releases in ${city}: Avengers: Doomsday, Dune: Part Three & Jumanji: Open World. Evening IMAX slots are filling fast!`;
    for (const m of hwMovies.slice(0, 3)) {
      actions.push({
        id: `act-${m.id}`,
        label: m.title,
        subtitle: `${m.formats.join(' • ')} • From ${formatInrFromMinor(m.basePriceMinor)}`,
        categoryCode: 'entertainment',
        movieId: m.id,
        badge: m.formats[0] || 'IMAX',
      });
    }
  } else if (lower.includes('food') || lower.includes('biryani') || lower.includes('dosa') || lower.includes('eat') || lower.includes('dinner')) {
    const kitchen = FEATURED_KITCHENS[0]!;
    text = `Top picks in ${city}: ${kitchen.name} (${kitchen.signatureDish} at ${formatInrFromMinor(kitchen.signaturePriceMinor)}, ${kitchen.eta}) & Ghee Roast & Filter Co. Use MALABAR120 for ₹120 off.`;
    actions.push({
      id: 'act-food',
      label: `Order from ${kitchen.name}`,
      subtitle: `${kitchen.signatureDish} • ${kitchen.eta}`,
      categoryCode: 'food',
      badge: kitchen.offer,
    });
  } else if (lower.includes('offer') || lower.includes('coupon') || lower.includes('discount') || lower.includes('deal')) {
    text = `Active December 2026 deals: SUTRAFLY (₹350 off flights), DECIMAX150 (₹150 off IMAX movies) & MALABAR120 (₹120 off kitchens).`;
    actions.push({
      id: 'act-offers',
      label: 'Open Offers & Coupons Hub',
      subtitle: 'Tap to save & apply active codes',
      categoryCode: '__offers__',
      badge: '6 ACTIVE',
    });
  } else if (routedIntents.length > 0) {
    text = `Here are the fastest matches across Sutra in ${city} for "${prompt}":`;
    for (const intent of routedIntents.slice(0, 3)) {
      actions.push({
        id: `intent-${intent.categoryCode}-${intent.title}`,
        label: intent.title,
        subtitle: intent.subtitle,
        categoryCode: intent.categoryCode,
        badge: intent.mode,
      });
    }
  } else {
    text = `I can help plan flights, book December 2026 Malayalam & Hollywood IMAX movies, hail zero-surge rides, or order food in ${city}. Try one of these quick actions:`;
    actions.push(
      {
        id: 'fallback-flight',
        label: 'Compare Domestic Flights',
        subtitle: 'Ixigo-style fare calendar & 5 Indian airlines',
        categoryCode: 'travel_flight',
        badge: 'FLIGHTS',
      },
      {
        id: 'fallback-movies',
        label: 'December 2026 Movies',
        subtitle: 'Avengers: Doomsday, Mayan, Dune & Athimanoharam',
        categoryCode: 'entertainment',
        badge: 'IMAX',
      },
    );
  }

  return {
    id: `ai-${Date.now()}`,
    role: 'assistant',
    text,
    actions,
  };
}

export default function MobileAiScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { city } = useSessionStore();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);

  const welcomeMessage: ChatMessage = {
    id: 'welcome',
    role: 'assistant',
    text: `Hi! I'm Sutra AI. Ask me to find low-fare flights, December 2026 Malayalam & Hollywood movies, top kitchens, or instant rides in ${city}.`,
    actions: [
      {
        id: 'init-flights',
        label: 'Check Flights',
        subtitle: 'Compare dates & fares across 5 airlines',
        categoryCode: 'travel_flight',
        badge: 'FLIGHTS',
      },
      {
        id: 'init-movies',
        label: 'December 2026 Blockbusters',
        subtitle: 'Avengers: Doomsday, Mayan & Athimanoharam',
        categoryCode: 'entertainment',
        badge: 'MOVIES',
      },
    ],
  };

  const messages = [welcomeMessage, ...chatHistory];

  async function sendPrompt(rawText?: string) {
    const text = (rawText ?? input).trim();
    if (!text || thinking) return;
    triggerImpactHaptic('light');
    setInput('');

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text };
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
      // Gracefully continue with deterministic demo super-app concierge routing
    } finally {
      const reply = buildSmartReply(text, city, routed);
      setChatHistory((prev) => [...prev, reply]);
      setThinking(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 90);
    }
  }

  function handleActionPress(action: AiActionCard) {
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
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
    >
      <StatusBar style="light" />

      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: 20 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.overscrollCap} />
        <LinearGradient
          colors={AI_GRADIENT}
          locations={GRADIENT_STOPS}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[styles.heroGrad, { paddingTop: Math.max(insets.top, 12) + 8 }]}
        >
          <View style={styles.heroRow}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.eyebrow}>SUTRA INTELLIGENCE</Text>
              <Text style={styles.heroTitle}>Sutra AI Concierge</Text>
              <Text style={styles.heroSub}>
                Ask once to compare flights, movies, rides &amp; food in {city}
              </Text>
            </View>
            <SutraLottie name="aiOrb" size={76} loop autoPlay speed={0.95} />
          </View>

          {/* Quick Smart Prompts */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.fullBleed}
            contentContainerStyle={styles.promptRow}
          >
            {QUICK_PROMPTS.map((prompt) => (
              <Pressable
                key={prompt}
                accessibilityRole="button"
                accessibilityLabel={`Ask Sutra AI: ${prompt}`}
                onPress={() => void sendPrompt(prompt)}
                style={({ pressed }) => [styles.promptChip, pressed && { opacity: 0.85 }]}
              >
                <Ionicons name="sparkles" size={12} color="#4F46E5" />
                <Text style={styles.promptText}>{prompt}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </LinearGradient>

        {/* Chat Thread */}
        <View style={styles.chatWrap}>
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <View key={msg.id} style={[styles.msgGroup, isUser && styles.msgGroupUser]}>
                <View style={[styles.bubble, isUser ? styles.userBubble : styles.aiBubble]}>
                  {!isUser && (
                    <View style={styles.aiHeaderLine}>
                      <Ionicons name="sparkles" size={12} color="#4F46E5" />
                      <Text style={styles.aiSenderLabel}>Sutra AI</Text>
                    </View>
                  )}
                  <Text style={[styles.msgText, isUser && styles.userMsgText]}>{msg.text}</Text>
                </View>

                {msg.actions && msg.actions.length > 0 && (
                  <View style={styles.actionsWrap}>
                    {msg.actions.map((act) => (
                      <Pressable
                        key={act.id}
                        accessibilityRole="button"
                        accessibilityLabel={act.label}
                        onPress={() => handleActionPress(act)}
                        style={({ pressed }) => [styles.actionCard, pressed && { opacity: 0.9 }]}
                      >
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={styles.actionTitle}>{act.label}</Text>
                          <Text style={styles.actionSub} numberOfLines={1}>
                            {act.subtitle}
                          </Text>
                        </View>
                        <Ionicons name="arrow-forward-circle" size={24} color="#4F46E5" />
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
            );
          })}

          {thinking && (
            <View style={styles.thinkingRow}>
              <ActivityIndicator size="small" color="#4F46E5" />
              <Text style={styles.thinkingText}>Sutra AI is checking live options in {city}...</Text>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Flat Bottom Prompt Composer */}
      <View style={styles.composerBar}>
        <TextInput
          accessibilityLabel="Ask Sutra AI anything"
          value={input}
          onChangeText={setInput}
          onSubmitEditing={() => void sendPrompt()}
          returnKeyType="send"
          placeholder={`Ask about flights, movies, rides in ${city}...`}
          placeholderTextColor="#8F98A6"
          style={styles.composerInput}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send prompt to Sutra AI"
          disabled={!input.trim() || thinking}
          onPress={() => void sendPrompt()}
          style={({ pressed }) => [
            styles.sendBtn,
            (!input.trim() || thinking) && { opacity: 0.45 },
            pressed && { opacity: 0.85 },
          ]}
        >
          <Ionicons name="arrow-up" size={18} color="#FFFFFF" />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5F6FA' },
  scroll: { flex: 1 },
  overscrollCap: {
    position: 'absolute',
    top: -420,
    left: 0,
    right: 0,
    height: 424,
    backgroundColor: '#110A2E',
  },
  heroGrad: { paddingHorizontal: 16, paddingBottom: 16, gap: 14 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  badgeLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  eyebrow: { color: '#C4B5FD', fontSize: 10, fontFamily: 'Manrope_800ExtraBold', letterSpacing: 1 },
  heroTitle: { color: '#FFFFFF', fontSize: 24, fontFamily: 'Manrope_800ExtraBold', letterSpacing: -0.4 },
  heroSub: { color: 'rgba(255,255,255,0.84)', fontSize: 12, fontFamily: 'Manrope_500Medium' },

  fullBleed: { marginHorizontal: -16 },
  promptRow: { paddingHorizontal: 16, gap: 8 },
  promptChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderWidth: 1,
    borderColor: '#E0E7FF',
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  promptText: { fontSize: 12, fontFamily: 'Manrope_700Bold', color: '#1E1B4B' },

  chatWrap: { paddingHorizontal: 16, paddingTop: 6, gap: 14 },
  msgGroup: { gap: 8, alignItems: 'flex-start' },
  msgGroupUser: { alignItems: 'flex-end' },
  bubble: { maxWidth: '88%', borderRadius: 18, padding: 13, gap: 5 },
  aiBubble: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderTopLeftRadius: 6,
  },
  userBubble: {
    backgroundColor: '#312E81',
    borderTopRightRadius: 6,
  },
  aiHeaderLine: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  aiSenderLabel: { fontSize: 10.5, fontFamily: 'Manrope_800ExtraBold', color: '#4F46E5' },
  msgText: { fontSize: 13.5, fontFamily: 'Manrope_500Medium', color: '#0F172A', lineHeight: 19.5 },
  userMsgText: { color: '#FFFFFF' },

  actionsWrap: { width: '100%', gap: 8 },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE2F2',
    borderRadius: 15,
    padding: 12,
  },
  actionBadgeRow: { flexDirection: 'row' },
  actionBadge: {
    fontSize: 9.5,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#4338CA',
    backgroundColor: '#EEF2FF',
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  actionTitle: { fontSize: 13.5, fontFamily: 'Manrope_800ExtraBold', color: '#0F172A' },
  actionSub: { fontSize: 11.5, fontFamily: 'Manrope_500Medium', color: '#64748B' },

  thinkingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EEF2FF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  thinkingText: { fontSize: 12, fontFamily: 'Manrope_700Bold', color: '#3730A3' },

  composerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E8ED',
  },
  composerInput: {
    flex: 1,
    minHeight: 42,
    backgroundColor: '#F5F6FA',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 21,
    paddingHorizontal: 15,
    fontSize: 13.5,
    fontFamily: 'Manrope_500Medium',
    color: '#0F172A',
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#4F46E5',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
