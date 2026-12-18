import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Reanimated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, radii } from '@sutra/design-system';
import { MOBILE_API_BASE, mobileApiRequest } from '../../src/lib/api';
import { useSessionStore } from '../../src/store/session.store';
import { PrimaryButton } from '../../src/components/MobilePrimitives';
import { triggerSelectionHaptic } from '../../src/lib/haptics';
import { useResponsive } from '../../src/lib/responsive';

const CITIES = ['Kochi', 'Bengaluru', 'Kozhikode', 'Mumbai', 'Delhi NCR', 'Chennai'];
const SEAT_PREFS = ['Window', 'Aisle', 'Any'] as const;
const MEAL_PREFS = ['Veg', 'Non-Veg', 'Jain', 'Any'] as const;
const LANGUAGES = [
  { code: 'en-IN', label: 'English' },
  { code: 'hi-IN', label: 'हिन्दी' },
  { code: 'ml-IN', label: 'മലയാളം' },
] as const;

const ACCOUNT_GRADIENT = [
  '#042E1D',
  '#07462D',
  '#0B6644',
  '#1C8A5F',
  '#50B08A',
  '#8CD0B4',
  '#C2E5D6',
  '#E3F1EB',
  '#F5F6F8',
] as const;

const GRADIENT_STOPS = [0, 0.14, 0.28, 0.43, 0.58, 0.72, 0.84, 0.93, 1] as const;

export default function MobileProfileScreen() {
  const insets = useSafeAreaInsets();
  const { gutter, rf } = useResponsive();
  const { user, city, setCity, setSession, clearSession } = useSessionStore();
  const [phone, setPhone] = useState('+919876543210');
  const [otp, setOtp] = useState('123456');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const [seatPref, setSeatPref] = useState<(typeof SEAT_PREFS)[number]>('Window');
  const [mealPref, setMealPref] = useState<(typeof MEAL_PREFS)[number]>('Veg');
  const [lang, setLang] = useState<(typeof LANGUAGES)[number]['code']>('en-IN');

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

  async function requestOtp() {
    setMsg(null);
    setBusy(true);
    try {
      const res = await mobileApiRequest<{ sandboxHint?: string }>('/auth/otp/request', {
        method: 'POST',
        body: { phoneE164: phone },
      });
      setStep('otp');
      setMsg(res.sandboxHint || 'OTP sent (use 123456 in sandbox)');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Failed to request OTP');
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp() {
    setMsg(null);
    setBusy(true);
    try {
      const res = await mobileApiRequest<{
        accessToken: string;
        user: { id: string; phoneE164: string; displayName: string; role: string };
      }>('/auth/otp/verify', {
        method: 'POST',
        body: { phoneE164: phone, otpCode: otp, deviceId: 'expo-mobile' },
      });
      setSession(res.accessToken, res.user);
      setStep('phone');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Invalid OTP');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <Reanimated.ScrollView
        style={styles.screen}
        contentContainerStyle={{ paddingBottom: 36 }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={scrollHandler}
      >
        <View style={styles.overscrollCap} />

        {/* 9-Stop Smoothly Blending Gradient Header */}
        <LinearGradient
          colors={ACCOUNT_GRADIENT}
          locations={GRADIENT_STOPS}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[
            styles.heroGrad,
            { paddingTop: Math.max(insets.top, 10) + 6, paddingHorizontal: gutter },
          ]}
        >
          <Reanimated.View style={[styles.headerInner, headerStyle]}>
            <Text style={styles.eyebrow}>ACCOUNT &amp; PREFERENCES</Text>
            <Text style={[styles.heroTitle, { fontSize: rf(22) }]}>
              {user ? `Hi, ${user.displayName.split(' ')[0]}` : 'Your Account'}
            </Text>
            <Text style={[styles.heroSub, { fontSize: rf(12) }]}>
              Mobile OTP sign-in, travel preferences &amp; city controls
            </Text>
          </Reanimated.View>
        </LinearGradient>

        <View style={[styles.content, { paddingHorizontal: gutter }]}>
          {user ? (
            <View style={styles.card}>
              <View style={styles.profileRow}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{user.displayName.charAt(0).toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <Text style={styles.title}>{user.displayName}</Text>
                    <Ionicons name="checkmark-circle" size={16} color="#0D8D5C" />
                  </View>
                  <Text style={styles.sub}>{user.phoneE164} • {user.role}</Text>
                </View>
              </View>
              <PrimaryButton label="Sign out" onPress={clearSession} variant="outline" />
            </View>
          ) : (
            <View style={styles.card}>
              <View style={styles.authHeader}>
                <View style={styles.badgeIcon}>
                  <Ionicons name="shield-checkmark" size={22} color={colors.brand[600]} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>Sign in with Mobile OTP</Text>
                  <Text style={styles.sub}>One verified account for flights, movies, rides &amp; food.</Text>
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.fieldLabel}>MOBILE NUMBER</Text>
                <TextInput
                  accessibilityLabel="Indian mobile number"
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                  style={styles.input}
                />
              </View>

              {step === 'otp' && (
                <View style={styles.inputGroup}>
                  <Text style={styles.fieldLabel}>6-DIGIT OTP CODE</Text>
                  <TextInput
                    accessibilityLabel="Six digit OTP"
                    value={otp}
                    onChangeText={setOtp}
                    keyboardType="number-pad"
                    maxLength={6}
                    style={[styles.input, styles.otpInput]}
                  />
                </View>
              )}

              {msg && (
                <View style={styles.hintBanner}>
                  <Ionicons name="information-circle" size={16} color="#007032" />
                  <Text style={styles.msg}>{msg}</Text>
                </View>
              )}

              <PrimaryButton
                disabled={busy}
                label={
                  busy
                    ? 'Please wait...'
                    : step === 'phone'
                      ? 'Send 6-digit OTP'
                      : 'Verify OTP & Sign In'
                }
                onPress={step === 'phone' ? requestOtp : verifyOtp}
              />
            </View>
          )}

          {/* Active City Selector */}
          <View style={styles.card}>
            <Text style={styles.sectionHeading}>Active City</Text>
            <View style={styles.pillWrap}>
              {CITIES.map((c) => {
                const active = c === city;
                return (
                  <Pressable
                    key={c}
                    onPress={() => {
                      triggerSelectionHaptic();
                      setCity(c);
                    }}
                    style={[styles.choicePill, active && styles.choicePillActive]}
                  >
                    <Text style={[styles.choiceText, active && styles.choiceTextActive]}>{c}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Travel & Language Preferences */}
          <View style={styles.card}>
            <Text style={styles.sectionHeading}>Travel &amp; Booking Preferences</Text>

            <View style={{ gap: 6 }}>
              <Text style={styles.fieldLabel}>FLIGHT / BUS SEAT PREFERENCE</Text>
              <View style={styles.pillWrap}>
                {SEAT_PREFS.map((s) => (
                  <Pressable
                    key={s}
                    onPress={() => {
                      triggerSelectionHaptic();
                      setSeatPref(s);
                    }}
                    style={[styles.choicePill, seatPref === s && styles.choicePillActive]}
                  >
                    <Text style={[styles.choiceText, seatPref === s && styles.choiceTextActive]}>{s}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={styles.fieldLabel}>DIETARY PREFERENCE</Text>
              <View style={styles.pillWrap}>
                {MEAL_PREFS.map((m) => (
                  <Pressable
                    key={m}
                    onPress={() => {
                      triggerSelectionHaptic();
                      setMealPref(m);
                    }}
                    style={[styles.choicePill, mealPref === m && styles.choicePillActive]}
                  >
                    <Text style={[styles.choiceText, mealPref === m && styles.choiceTextActive]}>{m}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={styles.fieldLabel}>APP LANGUAGE</Text>
              <View style={styles.pillWrap}>
                {LANGUAGES.map((l) => (
                  <Pressable
                    key={l.code}
                    onPress={() => {
                      triggerSelectionHaptic();
                      setLang(l.code);
                    }}
                    style={[styles.choicePill, lang === l.code && styles.choicePillActive]}
                  >
                    <Text style={[styles.choiceText, lang === l.code && styles.choiceTextActive]}>
                      {l.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </View>

          <View style={styles.infoCard}>
            <Text style={styles.infoLabel}>CONNECTED API ENDPOINT</Text>
            <Text style={styles.infoVal}>{MOBILE_API_BASE}</Text>
          </View>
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
    backgroundColor: '#042E1D',
  },
  heroGrad: { paddingHorizontal: 16, paddingBottom: 28, gap: 14 },
  headerInner: { gap: 4 },
  eyebrow: { color: '#A7F3D0', fontSize: 10, fontFamily: 'Manrope_800ExtraBold', letterSpacing: 1 },
  heroTitle: { color: '#FFFFFF', fontSize: 25, fontFamily: 'Manrope_800ExtraBold', letterSpacing: -0.4 },
  heroSub: { color: 'rgba(255,255,255,0.84)', fontSize: 12.5, fontFamily: 'Manrope_500Medium', marginTop: 2 },

  content: { paddingHorizontal: 16, gap: 14 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E5E8ED',
    padding: 18,
    gap: 13,
  },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#0D8D5C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontSize: 22, fontFamily: 'Manrope_800ExtraBold' },

  authHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badgeIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.brand[50],
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 18, fontFamily: 'Manrope_800ExtraBold', color: colors.neutral[900] },
  sectionHeading: { fontSize: 15.5, fontFamily: 'Manrope_800ExtraBold', color: '#111418' },
  sub: { fontSize: 12.5, color: colors.neutral[600], lineHeight: 18 },
  inputGroup: { gap: 5 },
  fieldLabel: { fontSize: 10, fontFamily: 'Manrope_800ExtraBold', color: '#8F98A6', letterSpacing: 0.6 },
  input: {
    minHeight: 48,
    borderWidth: 1.2,
    borderColor: '#DCE0E6',
    borderRadius: 14,
    paddingHorizontal: 14,
    backgroundColor: '#F8FAFC',
    fontSize: 15,
    fontFamily: 'Manrope_700Bold',
    color: '#111418',
  },
  otpInput: { letterSpacing: 6, textAlign: 'center', fontSize: 18 },
  hintBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#E6FAF0',
    borderRadius: 12,
    padding: 10,
  },
  msg: { flex: 1, fontSize: 12, fontFamily: 'Manrope_700Bold', color: '#007032' },

  pillWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choicePill: {
    backgroundColor: '#F5F6F8',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: radii.pill,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  choicePillActive: { backgroundColor: '#0D8D5C', borderColor: '#0D8D5C' },
  choiceText: { fontSize: 12.5, fontFamily: 'Manrope_700Bold', color: '#334155' },
  choiceTextActive: { color: '#FFFFFF' },

  infoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E8ED',
    padding: 13,
    gap: 2,
  },
  infoLabel: { fontSize: 10, fontFamily: 'Manrope_800ExtraBold', color: colors.neutral[400], letterSpacing: 0.5 },
  infoVal: { fontSize: 12, fontFamily: 'Manrope_700Bold', color: colors.neutral[700] },
});
