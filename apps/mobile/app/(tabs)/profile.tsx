import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, radii } from '@sutra/design-system';
import { MOBILE_API_BASE, mobileApiRequest } from '../../src/lib/api';
import { useSessionStore } from '../../src/store/session.store';
import { PrimaryButton } from '../../src/components/MobilePrimitives';
import { triggerImpactHaptic, triggerSelectionHaptic } from '../../src/lib/haptics';
import { useResponsive } from '../../src/lib/responsive';

const CITIES = ['Kochi', 'Bengaluru', 'Kozhikode', 'Mumbai', 'Delhi NCR', 'Chennai'];
const SEAT_PREFS = ['Window', 'Aisle', 'Any'] as const;
const MEAL_PREFS = ['Veg', 'Non-Veg', 'Jain', 'Any'] as const;
const LANGUAGES = [
  { code: 'en-IN', label: 'English' },
  { code: 'hi-IN', label: 'हिन्दी' },
  { code: 'ml-IN', label: 'മലയാളം' },
] as const;

const HELP_FAQS = [
  {
    q: 'How do bookings & instant passes work?',
    a: 'Every flight, movie, bus, hotel, or metro booking is verified server-side before generating your digital PNR or M-Ticket inside the Passes tab.',
  },
  {
    q: 'How are cancellations and refunds handled?',
    a: 'Eligible cancellations initiate automatic server-verified refunds back to your original payment method. Refund timelines depend on the partner airline, cinema, or operator policy.',
  },
  {
    q: 'How do I sign in with Mobile OTP?',
    a: 'Enter your Indian mobile number (+91...) and tap Send OTP. In sandbox testing environments, use the 6-digit code shown in the OTP prompt.',
  },
  {
    q: 'Why do some partners open externally?',
    a: 'Partners marked as direct handoff open straight into their official booking app or site so live partner inventory and pricing stay accurate.',
  },
];

type OpenSection = 'city' | 'prefs' | 'notifications' | 'saved' | null;
type SupportSheet = 'faq' | 'policy' | 'about' | null;

export default function MobileProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { gutter, rf } = useResponsive();
  const { user, city, setCity, setSession, clearSession } = useSessionStore();

  const [phone, setPhone] = useState('+919876543210');
  const [otp, setOtp] = useState('123456');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const [openSection, setOpenSection] = useState<OpenSection>(null);
  const [supportSheet, setSupportSheet] = useState<SupportSheet>(null);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const [seatPref, setSeatPref] = useState<(typeof SEAT_PREFS)[number]>('Window');
  const [mealPref, setMealPref] = useState<(typeof MEAL_PREFS)[number]>('Veg');
  const [lang, setLang] = useState<(typeof LANGUAGES)[number]['code']>('en-IN');

  const [notifTrips, setNotifTrips] = useState(true);
  const [notifFares, setNotifFares] = useState(true);
  const [notifOffers, setNotifOffers] = useState(false);

  const activeLangLabel = LANGUAGES.find((l) => l.code === lang)?.label || 'English';

  function toggleSection(sec: Exclude<OpenSection, null>) {
    triggerSelectionHaptic();
    setOpenSection((prev) => (prev === sec ? null : sec));
  }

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
    <LinearGradient
      colors={['#F5F7FB', '#F7F8FA', '#F7F8FA']}
      locations={[0, 0.28, 1]}
      style={styles.root}
    >
      <StatusBar style="dark" />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: Math.max(insets.top, 12) + 8,
            paddingHorizontal: gutter,
            paddingBottom: 34,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Minimal Clean Account Title Row */}
        <View style={styles.topHeader}>
          <Text style={[styles.screenTitle, { fontSize: rf(23) }]}>Account</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Active city ${city}`}
            onPress={() => toggleSection('city')}
            style={({ pressed }) => [styles.cityBadge, pressed && { opacity: 0.78 }]}
          >
            <Ionicons name="location-outline" size={13} color="#0F172A" />
            <Text style={[styles.cityBadgeText, { fontSize: rf(12) }]}>{city}</Text>
            <Ionicons name="chevron-down" size={12} color="#64748B" />
          </Pressable>
        </View>

        {/* 1. Modern Profile Card (Signed-in or Clean OTP Sign-in) */}
        {user ? (
          <LinearGradient
            colors={['#FFFFFF', '#F9FBFE']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.profileCard}
          >
            <View style={styles.profileRow}>
              <LinearGradient colors={['#0F172A', '#334155']} style={styles.avatar}>
                <Text style={styles.avatarText}>{user.displayName.charAt(0).toUpperCase()}</Text>
              </LinearGradient>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={styles.nameRow}>
                  <Text style={[styles.profileName, { fontSize: rf(16.5) }]} numberOfLines={1}>
                    {user.displayName}
                  </Text>
                  <Ionicons name="checkmark-circle" size={16} color="#0D8D5C" />
                </View>
                <Text style={[styles.profilePhone, { fontSize: rf(12) }]}>{user.phoneE164}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Sign out"
                onPress={() => {
                  triggerImpactHaptic('light');
                  clearSession();
                }}
                style={({ pressed }) => [styles.signOutPill, pressed && { opacity: 0.75 }]}
              >
                <Text style={styles.signOutText}>Sign out</Text>
              </Pressable>
            </View>
          </LinearGradient>
        ) : (
          <LinearGradient
            colors={['#FFFFFF', '#F9FBFE']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.profileCard}
          >
            <View style={styles.profileRow}>
              <View style={styles.guestAvatar}>
                <Ionicons name="person-outline" size={22} color="#475569" />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.profileName, { fontSize: rf(16) }]}>Sign in to Sutra</Text>
                <Text style={[styles.profilePhone, { fontSize: rf(12) }]}>
                  Sync passes, flights, tickets &amp; saved places
                </Text>
              </View>
            </View>

            <View style={styles.authFields}>
              <TextInput
                accessibilityLabel="Indian mobile number"
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                placeholder="+91 98765 43210"
                placeholderTextColor="#94A3B8"
                style={styles.input}
              />

              {step === 'otp' && (
                <TextInput
                  accessibilityLabel="Six digit OTP"
                  value={otp}
                  onChangeText={setOtp}
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholder="6-digit OTP"
                  placeholderTextColor="#94A3B8"
                  style={[styles.input, styles.otpInput]}
                />
              )}

              {msg && (
                <View style={styles.hintBanner}>
                  <Ionicons name="information-circle-outline" size={15} color="#0F172A" />
                  <Text style={styles.hintText}>{msg}</Text>
                </View>
              )}

              <PrimaryButton
                disabled={busy}
                label={
                  busy
                    ? 'Please wait...'
                    : step === 'phone'
                      ? 'Continue with OTP'
                      : 'Verify & Sign In'
                }
                onPress={step === 'phone' ? requestOtp : verifyOtp}
              />
            </View>
          </LinearGradient>
        )}

        {/* 2. Quick Shortcuts Row */}
        <View style={styles.shortcutsRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open my passes"
            onPress={() => {
              triggerSelectionHaptic();
              router.push('/(tabs)/bookings');
            }}
            style={({ pressed }) => [styles.shortcutTile, pressed && styles.tilePressed]}
          >
            <Ionicons name="ticket-outline" size={20} color="#0F172A" />
            <Text style={[styles.shortcutLabel, { fontSize: rf(12) }]}>Passes</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open offers and coupons"
            onPress={() => {
              triggerSelectionHaptic();
              router.push('/(tabs)/offers');
            }}
            style={({ pressed }) => [styles.shortcutTile, pressed && styles.tilePressed]}
          >
            <Ionicons name="pricetag-outline" size={20} color="#0F172A" />
            <Text style={[styles.shortcutLabel, { fontSize: rf(12) }]}>Offers</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ask Sutra AI support"
            onPress={() => {
              triggerSelectionHaptic();
              router.push('/(tabs)/ai');
            }}
            style={({ pressed }) => [styles.shortcutTile, pressed && styles.tilePressed]}
          >
            <Ionicons name="sparkles-outline" size={20} color="#4F46E5" />
            <Text style={[styles.shortcutLabel, { fontSize: rf(12) }]}>AI Help</Text>
          </Pressable>
        </View>

        {/* 3. Settings & Preferences Grouped List */}
        <View style={styles.sectionGroup}>
          <Text style={styles.groupLabel}>SETTINGS &amp; PREFERENCES</Text>
          <View style={styles.listCard}>
            {/* Active City Row */}
            <Pressable
              accessibilityRole="button"
              onPress={() => toggleSection('city')}
              style={({ pressed }) => [styles.listRow, pressed && styles.rowPressed]}
            >
              <Ionicons name="location-outline" size={19} color="#334155" />
              <View style={styles.listRowBody}>
                <Text style={[styles.listRowTitle, { fontSize: rf(13.5) }]}>Active City</Text>
                <Text style={[styles.listRowSub, { fontSize: rf(11.5) }]}>{city}</Text>
              </View>
              <Ionicons
                name={openSection === 'city' ? 'chevron-up' : 'chevron-forward'}
                size={16}
                color="#94A3B8"
              />
            </Pressable>

            {openSection === 'city' && (
              <View style={styles.expandedDrawer}>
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
                        <Text style={[styles.choiceText, active && styles.choiceTextActive]}>
                          {c}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}

            <View style={styles.divider} />

            {/* Saved Places Row */}
            <Pressable
              accessibilityRole="button"
              onPress={() => toggleSection('saved')}
              style={({ pressed }) => [styles.listRow, pressed && styles.rowPressed]}
            >
              <Ionicons name="bookmark-outline" size={19} color="#334155" />
              <View style={styles.listRowBody}>
                <Text style={[styles.listRowTitle, { fontSize: rf(13.5) }]}>Saved Places</Text>
                <Text style={[styles.listRowSub, { fontSize: rf(11.5) }]}>
                  MG Road, Airport &amp; LuLu Mall
                </Text>
              </View>
              <Ionicons
                name={openSection === 'saved' ? 'chevron-up' : 'chevron-forward'}
                size={16}
                color="#94A3B8"
              />
            </Pressable>

            {openSection === 'saved' && (
              <View style={styles.expandedDrawer}>
                {['Home • MG Road, Ernakulam', 'Cochin International Airport', 'LuLu International Mall'].map(
                  (place) => (
                    <Pressable
                      key={place}
                      onPress={() => {
                        triggerSelectionHaptic();
                        router.push({ pathname: '/category/[code]', params: { code: 'mobility' } });
                      }}
                      style={styles.savedPlaceItem}
                    >
                      <Ionicons name="navigate-outline" size={14} color="#475569" />
                      <Text style={styles.savedPlaceText}>{place}</Text>
                      <Ionicons name="chevron-forward" size={14} color="#94A3B8" />
                    </Pressable>
                  ),
                )}
              </View>
            )}

            <View style={styles.divider} />

            {/* Travel & Language Preferences */}
            <Pressable
              accessibilityRole="button"
              onPress={() => toggleSection('prefs')}
              style={({ pressed }) => [styles.listRow, pressed && styles.rowPressed]}
            >
              <Ionicons name="options-outline" size={19} color="#334155" />
              <View style={styles.listRowBody}>
                <Text style={[styles.listRowTitle, { fontSize: rf(13.5) }]}>
                  Travel &amp; Language
                </Text>
                <Text style={[styles.listRowSub, { fontSize: rf(11.5) }]}>
                  {seatPref} seat • {mealPref} • {activeLangLabel}
                </Text>
              </View>
              <Ionicons
                name={openSection === 'prefs' ? 'chevron-up' : 'chevron-forward'}
                size={16}
                color="#94A3B8"
              />
            </Pressable>

            {openSection === 'prefs' && (
              <View style={styles.expandedDrawer}>
                <Text style={styles.subFieldLabel}>SEAT PREFERENCE</Text>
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
                      <Text style={[styles.choiceText, seatPref === s && styles.choiceTextActive]}>
                        {s}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Text style={styles.subFieldLabel}>DIETARY</Text>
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
                      <Text style={[styles.choiceText, mealPref === m && styles.choiceTextActive]}>
                        {m}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Text style={styles.subFieldLabel}>LANGUAGE</Text>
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
                      <Text
                        style={[styles.choiceText, lang === l.code && styles.choiceTextActive]}
                      >
                        {l.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            <View style={styles.divider} />

            {/* Notifications */}
            <Pressable
              accessibilityRole="button"
              onPress={() => toggleSection('notifications')}
              style={({ pressed }) => [styles.listRow, pressed && styles.rowPressed]}
            >
              <Ionicons name="notifications-outline" size={19} color="#334155" />
              <View style={styles.listRowBody}>
                <Text style={[styles.listRowTitle, { fontSize: rf(13.5) }]}>Notifications</Text>
                <Text style={[styles.listRowSub, { fontSize: rf(11.5) }]}>
                  Trip alerts, flight gates &amp; fare drops
                </Text>
              </View>
              <Ionicons
                name={openSection === 'notifications' ? 'chevron-up' : 'chevron-forward'}
                size={16}
                color="#94A3B8"
              />
            </Pressable>

            {openSection === 'notifications' && (
              <View style={styles.expandedDrawer}>
                <View style={styles.switchRow}>
                  <Text style={styles.switchLabel}>Trip &amp; booking updates</Text>
                  <Switch
                    value={notifTrips}
                    onValueChange={setNotifTrips}
                    trackColor={{ false: '#DCE0E6', true: '#0F172A' }}
                    thumbColor="#FFFFFF"
                  />
                </View>
                <View style={styles.switchRow}>
                  <Text style={styles.switchLabel}>Flight fare alerts</Text>
                  <Switch
                    value={notifFares}
                    onValueChange={setNotifFares}
                    trackColor={{ false: '#DCE0E6', true: '#0F172A' }}
                    thumbColor="#FFFFFF"
                  />
                </View>
                <View style={styles.switchRow}>
                  <Text style={styles.switchLabel}>Partner offers &amp; promos</Text>
                  <Switch
                    value={notifOffers}
                    onValueChange={setNotifOffers}
                    trackColor={{ false: '#DCE0E6', true: '#0F172A' }}
                    thumbColor="#FFFFFF"
                  />
                </View>
              </View>
            )}
          </View>
        </View>

        {/* 4. Help & Support Section */}
        <View style={styles.sectionGroup}>
          <Text style={styles.groupLabel}>HELP &amp; SUPPORT</Text>
          <View style={styles.listCard}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                triggerSelectionHaptic();
                setSupportSheet('faq');
              }}
              style={({ pressed }) => [styles.listRow, pressed && styles.rowPressed]}
            >
              <Ionicons name="help-circle-outline" size={19} color="#334155" />
              <View style={styles.listRowBody}>
                <Text style={[styles.listRowTitle, { fontSize: rf(13.5) }]}>
                  Help Center &amp; FAQs
                </Text>
                <Text style={[styles.listRowSub, { fontSize: rf(11.5) }]}>
                  Bookings, OTP sign-in &amp; ticket support
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
            </Pressable>

            <View style={styles.divider} />

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                triggerSelectionHaptic();
                router.push('/(tabs)/ai');
              }}
              style={({ pressed }) => [styles.listRow, pressed && styles.rowPressed]}
            >
              <Ionicons name="chatbubble-ellipses-outline" size={19} color="#334155" />
              <View style={styles.listRowBody}>
                <Text style={[styles.listRowTitle, { fontSize: rf(13.5) }]}>
                  24×7 AI Support Chat
                </Text>
                <Text style={[styles.listRowSub, { fontSize: rf(11.5) }]}>
                  Instant help with routes, passes &amp; offers
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
            </Pressable>

            <View style={styles.divider} />

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                triggerSelectionHaptic();
                setSupportSheet('policy');
              }}
              style={({ pressed }) => [styles.listRow, pressed && styles.rowPressed]}
            >
              <Ionicons name="shield-checkmark-outline" size={19} color="#334155" />
              <View style={styles.listRowBody}>
                <Text style={[styles.listRowTitle, { fontSize: rf(13.5) }]}>
                  Refunds &amp; Safety Policy
                </Text>
                <Text style={[styles.listRowSub, { fontSize: rf(11.5) }]}>
                  Cancellations, privacy &amp; verified payments
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
            </Pressable>

            <View style={styles.divider} />

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                triggerSelectionHaptic();
                setSupportSheet('about');
              }}
              style={({ pressed }) => [styles.listRow, pressed && styles.rowPressed]}
            >
              <Ionicons name="information-circle-outline" size={19} color="#334155" />
              <View style={styles.listRowBody}>
                <Text style={[styles.listRowTitle, { fontSize: rf(13.5) }]}>About Sutra</Text>
                <Text style={[styles.listRowSub, { fontSize: rf(11.5) }]}>
                  Version 1.0.0 • API connection details
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
            </Pressable>
          </View>
        </View>
      </ScrollView>

      {/* Support, Policy & App Info Bottom Sheet Modal */}
      <Modal
        visible={Boolean(supportSheet)}
        transparent
        animationType="slide"
        onRequestClose={() => setSupportSheet(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={{ flex: 1 }} onPress={() => setSupportSheet(null)} />
          <View
            style={[
              styles.modalSheet,
              {
                paddingHorizontal: gutter + 4,
                paddingBottom: Math.max(insets.bottom, 20) + 8,
              },
            ]}
          >
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { fontSize: rf(17) }]}>
                {supportSheet === 'faq'
                  ? 'Help Center & FAQs'
                  : supportSheet === 'policy'
                    ? 'Refunds & Safety Policy'
                    : 'About Sutra'}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close dialog"
                onPress={() => setSupportSheet(null)}
                style={styles.modalClose}
              >
                <Ionicons name="close" size={18} color="#334155" />
              </Pressable>
            </View>

            {supportSheet === 'faq' && (
              <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
                {HELP_FAQS.map((item, idx) => {
                  const open = openFaqIdx === idx;
                  return (
                    <Pressable
                      key={item.q}
                      onPress={() => {
                        triggerSelectionHaptic();
                        setOpenFaqIdx(open ? null : idx);
                      }}
                      style={styles.faqItem}
                    >
                      <View style={styles.faqTop}>
                        <Text style={[styles.faqQ, { fontSize: rf(13) }]}>{item.q}</Text>
                        <Ionicons
                          name={open ? 'chevron-up' : 'chevron-down'}
                          size={15}
                          color="#64748B"
                        />
                      </View>
                      {open && <Text style={[styles.faqA, { fontSize: rf(12) }]}>{item.a}</Text>}
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}

            {supportSheet === 'policy' && (
              <View style={{ gap: 10 }}>
                <Text style={[styles.policyBody, { fontSize: rf(12.5) }]}>
                  • All booking totals, fares, and confirmations are verified server-side before a
                  ticket or boarding pass is issued.
                </Text>
                <Text style={[styles.policyBody, { fontSize: rf(12.5) }]}>
                  • Cancellations follow each carrier, cinema, or transit partner&apos;s refund window
                  and return directly to the original payment method.
                </Text>
                <Text style={[styles.policyBody, { fontSize: rf(12.5) }]}>
                  • No payment credentials or personal secrets are stored in client bundles or logs.
                </Text>
              </View>
            )}

            {supportSheet === 'about' && (
              <View style={{ gap: 10 }}>
                <View style={styles.aboutRow}>
                  <Text style={styles.aboutKey}>App Version</Text>
                  <Text style={styles.aboutVal}>Sutra v1.0.0</Text>
                </View>
                <View style={styles.aboutRow}>
                  <Text style={styles.aboutKey}>Active City</Text>
                  <Text style={styles.aboutVal}>{city}</Text>
                </View>
                <View style={styles.aboutRow}>
                  <Text style={styles.aboutKey}>Connected API</Text>
                  <Text style={styles.aboutVal} numberOfLines={1}>
                    {MOBILE_API_BASE}
                  </Text>
                </View>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flex: 1 },
  content: { gap: 16 },

  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  screenTitle: {
    color: '#0F172A',
    fontFamily: 'Manrope_800ExtraBold',
    letterSpacing: -0.4,
  },
  cityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E9F0',
    borderRadius: radii.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  cityBadgeText: {
    color: '#0F172A',
    fontFamily: 'Manrope_700Bold',
  },

  profileCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E5E9F0',
    padding: 15,
    gap: 13,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 19,
    fontFamily: 'Manrope_800ExtraBold',
  },
  guestAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  profileName: {
    color: '#0F172A',
    fontFamily: 'Manrope_800ExtraBold',
    flexShrink: 1,
  },
  profilePhone: {
    color: '#64748B',
    fontFamily: 'Manrope_500Medium',
  },
  signOutPill: {
    backgroundColor: '#F4F6FA',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 99,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  signOutText: {
    color: '#334155',
    fontSize: 11.5,
    fontFamily: 'Manrope_700Bold',
  },

  authFields: { gap: 9 },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: '#DCE2EC',
    borderRadius: 12,
    paddingHorizontal: 13,
    backgroundColor: '#F8FAFC',
    fontSize: 14,
    fontFamily: 'Manrope_600SemiBold',
    color: '#0F172A',
  },
  otpInput: { letterSpacing: 6, textAlign: 'center', fontSize: 16 },
  hintBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  hintText: { flex: 1, fontSize: 11.5, fontFamily: 'Manrope_600SemiBold', color: '#334155' },

  shortcutsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  shortcutTile: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E9F0',
    borderRadius: 16,
    paddingVertical: 13,
    alignItems: 'center',
    gap: 6,
  },
  tilePressed: { opacity: 0.84, transform: [{ scale: 0.97 }] },
  shortcutLabel: {
    color: '#0F172A',
    fontFamily: 'Manrope_700Bold',
  },

  sectionGroup: { gap: 7 },
  groupLabel: {
    fontSize: 10.5,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#94A3B8',
    letterSpacing: 0.7,
    paddingLeft: 4,
  },
  listCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E5E9F0',
    overflow: 'hidden',
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  rowPressed: { backgroundColor: '#F8FAFC' },
  listRowBody: { flex: 1, gap: 1.5 },
  listRowTitle: {
    color: '#0F172A',
    fontFamily: 'Manrope_700Bold',
  },
  listRowSub: {
    color: '#64748B',
    fontFamily: 'Manrope_500Medium',
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F4F8',
    marginLeft: 45,
  },

  expandedDrawer: {
    backgroundColor: '#FAFBFD',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F4F8',
    gap: 8,
  },
  subFieldLabel: {
    fontSize: 9.5,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#94A3B8',
    letterSpacing: 0.6,
    marginTop: 2,
  },
  pillWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  choicePill: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  choicePillActive: { backgroundColor: '#0F172A', borderColor: '#0F172A' },
  choiceText: { fontSize: 12, fontFamily: 'Manrope_700Bold', color: '#334155' },
  choiceTextActive: { color: '#FFFFFF' },

  savedPlaceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
  },
  savedPlaceText: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: 'Manrope_600SemiBold',
    color: '#1E293B',
  },

  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  switchLabel: {
    fontSize: 13,
    fontFamily: 'Manrope_600SemiBold',
    color: '#1E293B',
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.38)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingTop: 10,
    gap: 12,
  },
  modalHandle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    color: '#0F172A',
    fontFamily: 'Manrope_800ExtraBold',
  },
  modalClose: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  faqItem: {
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 6,
  },
  faqTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  faqQ: {
    flex: 1,
    color: '#0F172A',
    fontFamily: 'Manrope_700Bold',
  },
  faqA: {
    color: '#475569',
    fontFamily: 'Manrope_500Medium',
    lineHeight: 18,
  },
  policyBody: {
    color: '#334155',
    fontFamily: 'Manrope_500Medium',
    lineHeight: 19,
  },
  aboutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  aboutKey: {
    fontSize: 12.5,
    fontFamily: 'Manrope_600SemiBold',
    color: '#64748B',
  },
  aboutVal: {
    fontSize: 12.5,
    fontFamily: 'Manrope_700Bold',
    color: colors.neutral[900],
    maxWidth: '62%',
  },
});
