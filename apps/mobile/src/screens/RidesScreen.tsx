import React, { useEffect, useState } from 'react';
import {
  Image,
  ImageBackground,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { formatInrFromMinor, radii } from '@sutra/design-system';
import type { QuoteItemView } from '@sutra/contracts';
import { mobileApiRequest } from '../lib/api';
import { BRAND_LOGOS, CATEGORY_3D_ICONS, getCompanyLogo, MAP_PREVIEW_IMAGE } from '../lib/media';
import { useSessionStore } from '../store/session.store';
import { BookingSuccessModal, type TicketPassPayload } from '../components/BookingSuccessModal';
import { triggerImpactHaptic, triggerSelectionHaptic } from '../lib/haptics';
import { useResponsive } from '../lib/responsive';

const RIDE_DESTINATIONS = [
  { id: 'airport', label: 'Airport', drop: 'Cochin International Airport', eta: '28 min • 24 km', logo: BRAND_LOGOS.cial },
  { id: 'lulu', label: 'LuLu Mall', drop: 'LuLu International Mall, Edappally', eta: '14 min • 8.2 km', logo: BRAND_LOGOS.lulu },
  { id: 'infopark', label: 'Infopark', drop: 'Infopark Phase II, Kakkanad', eta: '22 min • 14 km', logo: BRAND_LOGOS.infopark },
];

function getVehicle3DAsset(_cls: string, isBus: boolean): ImageSourcePropType {
  if (isBus) return CATEGORY_3D_ICONS['travel_bus']!;
  return CATEGORY_3D_ICONS['mobility']!;
}

export function RidesScreen() {
  const router = useRouter();
  const { height, gutter, rs, rf } = useResponsive();
  const { user, city } = useSessionStore();
  const mapHeight = Math.min(194, Math.max(148, Math.round(height * 0.22)));
  const [modeTab, setModeTab] = useState<'mobility' | 'travel_bus'>('mobility');
  const [destIdx, setDestIdx] = useState(0);
  const [quotes, setQuotes] = useState<QuoteItemView[]>([]);
  const [handoffs, setHandoffs] = useState<QuoteItemView[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmedPass, setConfirmedPass] = useState<TicketPassPayload | null>(null);

  const activeDest = RIDE_DESTINATIONS[destIdx] || RIDE_DESTINATIONS[0]!;
  const routeInfo =
    modeTab === 'mobility'
      ? { origin: `MG Road, ${city}`, destination: activeDest.drop, eta: activeDest.eta }
      : { origin: 'Kozhikode', destination: city, eta: '4h 45m • 185 km' };

  async function loadQuotes(categoryCode: 'mobility' | 'travel_bus', nextDestIdx = destIdx) {
    setModeTab(categoryCode);
    setBusy(true);
    setStatusMsg(null);
    const chosenDest = RIDE_DESTINATIONS[nextDestIdx] || RIDE_DESTINATIONS[0]!;
    try {
      const res = await mobileApiRequest<{
        comparableQuotes: QuoteItemView[];
        externalHandoffs?: QuoteItemView[];
      }>('/searches', {
        method: 'POST',
        body: {
          categoryCode,
          origin: { name: categoryCode === 'travel_bus' ? 'Kozhikode' : `MG Road, ${city}` },
          destination: { name: categoryCode === 'travel_bus' ? city : chosenDest.drop },
          passengers: 1,
        },
      });
      setQuotes(res.comparableQuotes || []);
      setHandoffs(res.externalHandoffs || []);
      setSelectedId(res.comparableQuotes?.[0]?.id ?? null);
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : 'Unable to fetch quotes');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void loadQuotes('mobility', 0);
  }, [city]);

  const selectedQuote = quotes.find((q) => q.id === selectedId) || quotes[0] || null;

  async function bookSelected() {
    if (!selectedQuote) return;
    if (!user) {
      setStatusMsg('Sign in on the Account tab first to confirm your booking.');
      return;
    }
    triggerImpactHaptic('medium');
    setBusy(true);
    setStatusMsg(null);
    try {
      const booking = await mobileApiRequest<{ booking: { id: string; clientReference: string } }>(
        '/bookings',
        {
          method: 'POST',
          idempotencyKey: `mob-${selectedQuote.id.slice(0, 8)}-${Date.now()}`,
          body: {
            quoteId: selectedQuote.id,
            contactName: user.displayName,
            contactPhone: user.phoneE164,
          },
        },
      );
      const intent = await mobileApiRequest<{ paymentId: string }>(
        `/bookings/${booking.booking.id}/payment-intent`,
        { method: 'POST' },
      );
      const auth = await mobileApiRequest<Record<string, unknown>>(
        `/payments/${intent.paymentId}/sandbox-authorize`,
        { method: 'POST', body: { outcome: 'CAPTURED' } },
      );
      const verified = await mobileApiRequest<{ bookingStatus: string; pnrOrVoucherCode?: string }>(
        '/payments/verify',
        { method: 'POST', body: auth },
      );

      setConfirmedPass({
        kind: modeTab === 'travel_bus' ? 'BUS' : 'RIDE',
        mode: selectedQuote.mode,
        headline: modeTab === 'travel_bus' ? 'Intercity Bus Confirmed!' : 'Driver Assigned!',
        subheadline: selectedQuote.title,
        referenceCode: verified.pnrOrVoucherCode || booking.booking.clientReference,
        primaryBadge: modeTab === 'mobility' ? 'START PIN: 4829' : 'E-TICKET',
        amountMinor: selectedQuote.amountMinor,
        currency: selectedQuote.currency,
        fields: [
          { label: 'Pickup', value: routeInfo.origin },
          { label: 'Drop-off', value: routeInfo.destination },
          { label: 'Provider', value: selectedQuote.providerName },
          { label: 'ETA / Trip', value: routeInfo.eta },
        ],
        footerNote: `${selectedQuote.mode} verified booking • Share PIN 4829 with driver on pickup.`,
      });
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : 'Booking failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="dark" />
      <View style={styles.container}>
        <ImageBackground source={{ uri: MAP_PREVIEW_IMAGE }} style={[styles.mapArea, { height: mapHeight }]}>
          <LinearGradient
            colors={['rgba(15,23,42,0.44)', 'rgba(15,23,42,0.16)', 'rgba(15,23,42,0.56)']}
            style={styles.mapTint}
          >
            <Svg width="100%" height={110} viewBox="0 0 320 110" style={styles.svgRouteOverlay}>
              <Path
                d="M 52 84 C 110 24, 210 24, 268 78"
                stroke="#00B14F"
                strokeWidth={4}
                strokeLinecap="round"
                fill="none"
              />
              <Circle cx={52} cy={84} r={12} fill="rgba(0,177,79,0.28)" />
              <Circle cx={52} cy={84} r={6} fill="#00B14F" stroke="#FFFFFF" strokeWidth={2.5} />
              <Circle cx={268} cy={78} r={6} fill="#111418" stroke="#FFFFFF" strokeWidth={2.5} />
            </Svg>

            <View style={styles.mapTopRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Go back"
                onPress={() => router.back()}
                style={styles.backBtn}
              >
                <Ionicons name="arrow-back" size={19} color="#111418" />
              </Pressable>

              <View style={styles.segmentPill}>
                <Pressable
                  onPress={() => {
                    triggerSelectionHaptic();
                    void loadQuotes('mobility');
                  }}
                  style={[styles.segBtn, modeTab === 'mobility' && styles.segBtnActive]}
                >
                  <Ionicons
                    name="car-sport"
                    size={15}
                    color={modeTab === 'mobility' ? '#FFFFFF' : '#111418'}
                  />
                  <Text style={[styles.segText, modeTab === 'mobility' && styles.segTextActive]}>
                    Rides
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    triggerSelectionHaptic();
                    void loadQuotes('travel_bus');
                  }}
                  style={[styles.segBtn, modeTab === 'travel_bus' && styles.segBtnActive]}
                >
                  <Ionicons
                    name="bus"
                    size={15}
                    color={modeTab === 'travel_bus' ? '#FFFFFF' : '#111418'}
                  />
                  <Text style={[styles.segText, modeTab === 'travel_bus' && styles.segTextActive]}>
                    Intercity
                  </Text>
                </Pressable>
              </View>

              <View style={{ width: 38 }} />
            </View>

            <View style={styles.etaFloatingCenter}>
              <View style={styles.etaBadge}>
                <Ionicons name="navigate" size={11} color="#4ADE80" />
                <Text style={styles.etaBadgeText}>{routeInfo.eta}</Text>
              </View>
            </View>
          </LinearGradient>
        </ImageBackground>

        <View style={styles.sheet}>
          <View style={styles.handle} />

          <View style={styles.addressBox}>
            <View style={styles.addressRow}>
              <View style={styles.smallGreenDot} />
              <Text style={styles.addressText} numberOfLines={1}>
                {routeInfo.origin}
              </Text>
            </View>
            <View style={styles.addressDivider} />
            <View style={styles.addressRow}>
              <View style={styles.smallBlackSquare} />
              <Text style={styles.addressText} numberOfLines={1}>
                {routeInfo.destination}
              </Text>
            </View>
          </View>

          {modeTab === 'mobility' && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ maxHeight: 38, marginTop: 8 }}
              contentContainerStyle={styles.destPresetRow}
            >
              {RIDE_DESTINATIONS.map((d, i) => {
                const active = i === destIdx;
                return (
                  <Pressable
                    key={d.id}
                    onPress={() => {
                      triggerSelectionHaptic();
                      setDestIdx(i);
                      void loadQuotes('mobility', i);
                    }}
                    style={[styles.destChip, active && styles.destChipActive]}
                  >
                    <View style={styles.destChipLogoWrap}>
                      <Image source={d.logo} style={styles.destChipLogo} resizeMode="contain" />
                    </View>
                    <Text style={[styles.destChipText, active && styles.destChipTextActive]}>
                      {d.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {statusMsg && (
            <View style={styles.statusBanner}>
              <Ionicons name="information-circle" size={16} color="#007032" />
              <Text style={styles.statusBannerText}>{statusMsg}</Text>
            </View>
          )}

          <ScrollView
            style={styles.list}
            contentContainerStyle={[styles.listContent, { paddingHorizontal: gutter }]}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.listHeader}>
              <Text style={[styles.listHeading, { fontSize: rf(15.5) }]}>
                {modeTab === 'mobility' ? 'Choose a ride' : 'Intercity coaches'}
              </Text>
              {busy && <Text style={styles.syncText}>Updating fares...</Text>}
            </View>

            {quotes.map((q) => {
              const selected = selectedQuote?.id === q.id;
              return (
                <Pressable
                  key={q.id}
                  onPress={() => {
                    triggerSelectionHaptic();
                    setSelectedId(q.id);
                  }}
                  style={[styles.rideRow, selected && styles.rideRowSelected]}
                >
                  <View style={[styles.vehicleThumb, selected && styles.vehicleThumbActive]}>
                    <Image
                      source={getVehicle3DAsset(q.vehicleOrProductClass, modeTab === 'travel_bus')}
                      style={styles.vehicle3dImg}
                      resizeMode="contain"
                    />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={styles.rideNameRow}>
                      <Text style={styles.rideName} numberOfLines={1}>
                        {q.title}
                      </Text>
                      <Ionicons name="person" size={11} color="#47505E" />
                      <Text style={styles.seatCount}>
                        {q.vehicleOrProductClass === 'BIKE' ? '1' : '4'}
                      </Text>
                    </View>
                    <View style={styles.rideProviderRow}>
                      <Image
                        source={getCompanyLogo(modeTab === 'travel_bus' ? 'redBus' : q.providerName)}
                        style={styles.rideProviderLogo}
                        resizeMode="contain"
                      />
                      <Text style={styles.rideSub} numberOfLines={1}>
                        {q.pickupEtaMinutes !== null ? `${q.pickupEtaMinutes} mins away • ` : ''}
                        {q.providerName}
                      </Text>
                    </View>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.ridePrice, { fontSize: rf(16) }]}>
                      {formatInrFromMinor(q.amountMinor, q.currency)}
                    </Text>
                    <Text style={styles.fareHint}>
                      {q.fareType === 'UPFRONT' ? 'Upfront' : 'Estimated'}
                    </Text>
                  </View>
                </Pressable>
              );
            })}

            {handoffs.length > 0 && (
              <View style={styles.handoffSection}>
                <Text style={styles.handoffHeading}>External Ride Apps (Direct Handoff)</Text>
                {handoffs.map((h) => (
                  <Pressable
                    key={h.id}
                    onPress={() => {
                      if (h.deepLinkUrl) void Linking.openURL(h.deepLinkUrl);
                    }}
                    style={styles.handoffRow}
                  >
                    <View style={styles.handoffLogoFrame}>
                      <Image
                        source={getCompanyLogo(h.providerName)}
                        style={styles.handoffLogoImg}
                        resizeMode="contain"
                      />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.handoffTitle}>{h.providerName}</Text>
                      <Text style={styles.handoffSub} numberOfLines={1}>
                        Opens directly in partner app • Live fare shown there
                      </Text>
                    </View>
                    <Ionicons name="open-outline" size={15} color="#47505E" />
                  </Pressable>
                ))}
              </View>
            )}
          </ScrollView>

          <View style={[styles.ctaWrap, { paddingHorizontal: gutter }]}>
            <Pressable
              disabled={busy || !selectedQuote}
              onPress={() => void bookSelected()}
              style={({ pressed }) => [
                styles.uberCta,
                { minHeight: rs(48) },
                (busy || !selectedQuote) && { opacity: 0.5 },
                pressed && { opacity: 0.9 },
              ]}
            >
              <Text style={[styles.uberCtaText, { fontSize: rf(14) }]}>
                {busy
                  ? 'Confirming...'
                  : selectedQuote
                    ? `Confirm ${selectedQuote.title.split('•')[0]?.trim()} • ${formatInrFromMinor(selectedQuote.amountMinor, selectedQuote.currency)}`
                    : 'Select a ride'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>

      <BookingSuccessModal
        visible={Boolean(confirmedPass)}
        ticket={confirmedPass}
        onClose={() => setConfirmedPass(null)}
        onViewBookings={() => router.push('/(tabs)/bookings')}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#FFFFFF' },
  container: { flex: 1, backgroundColor: '#F5F6F8' },
  mapArea: { height: 200, width: '100%' },
  mapTint: { flex: 1, padding: 14, justifyContent: 'space-between', position: 'relative' },
  svgRouteOverlay: { position: 'absolute', left: 0, right: 0, bottom: 26 },
  mapTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 2,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentPill: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.08)',
    padding: 4,
    gap: 4,
  },
  segBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radii.pill,
  },
  segBtnActive: { backgroundColor: '#111418' },
  segText: { fontSize: 13, fontFamily: 'Manrope_800ExtraBold', color: '#111418' },
  segTextActive: { color: '#FFFFFF' },
  etaFloatingCenter: { alignItems: 'center', marginBottom: 20, zIndex: 2 },
  etaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#111418',
    borderRadius: radii.pill,
    paddingHorizontal: 13,
    paddingVertical: 6,
  },
  etaBadgeText: { color: '#FFFFFF', fontSize: 12, fontFamily: 'Manrope_800ExtraBold' },
  sheet: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    borderColor: '#ECEEF2',
    marginTop: -22,
    paddingTop: 10,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D6DAE2',
    marginBottom: 10,
  },
  addressBox: {
    marginHorizontal: 16,
    backgroundColor: '#F5F6F8',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  addressRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  smallGreenDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#00B14F' },
  smallBlackSquare: { width: 8, height: 8, backgroundColor: '#111418' },
  addressDivider: { height: 1, backgroundColor: '#E5E8ED', marginLeft: 18 },
  addressText: { flex: 1, fontSize: 13.5, fontFamily: 'Manrope_700Bold', color: '#111418' },
  destPresetRow: { paddingHorizontal: 16, gap: 8, alignItems: 'center' },
  destChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F1F5F9',
    borderRadius: radii.pill,
    paddingLeft: 6,
    paddingRight: 12,
    paddingVertical: 5,
  },
  destChipActive: { backgroundColor: '#111418' },
  destChipLogoWrap: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 2,
    overflow: 'hidden',
  },
  destChipLogo: { width: '100%', height: '100%' },
  destChipText: { fontSize: 11.5, fontFamily: 'Manrope_700Bold', color: '#334155' },
  destChipTextActive: { color: '#FFFFFF' },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 8,
    backgroundColor: '#E6FAF0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  statusBannerText: { flex: 1, fontSize: 12, fontFamily: 'Manrope_700Bold', color: '#007032' },
  list: { flex: 1, marginTop: 8 },
  listContent: { paddingHorizontal: 16, paddingBottom: 16, gap: 10 },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  listHeading: { fontSize: 16, fontFamily: 'Manrope_800ExtraBold', color: '#111418' },
  syncText: { fontSize: 12, fontFamily: 'Manrope_600SemiBold', color: '#008E3F' },
  rideRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#ECEEF2',
    backgroundColor: '#FFFFFF',
  },
  rideRowSelected: { borderColor: '#111418', backgroundColor: '#F8FAFC' },
  vehicleThumb: {
    width: 56,
    height: 50,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  vehicleThumbActive: { backgroundColor: '#E6FAF0' },
  vehicle3dImg: { width: 42, height: 42 },
  rideNameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  rideName: { fontSize: 14.5, fontFamily: 'Manrope_800ExtraBold', color: '#111418', flexShrink: 1 },
  seatCount: { fontSize: 11, fontFamily: 'Manrope_700Bold', color: '#47505E' },
  rideProviderRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  rideProviderLogo: { width: 16, height: 16 },
  rideSub: { fontSize: 12, color: '#646E7D', fontFamily: 'Manrope_500Medium', flexShrink: 1 },
  ridePrice: {
    fontSize: 17,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#111418',
    fontVariant: ['tabular-nums'],
  },
  fareHint: { fontSize: 10, fontFamily: 'Manrope_700Bold', color: '#008E3F' },
  handoffSection: {
    marginTop: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#ECEEF2',
    gap: 8,
  },
  handoffHeading: {
    fontSize: 12,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#646E7D',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  handoffRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E8ED',
    padding: 12,
  },
  handoffLogoFrame: {
    width: 44,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E8ED',
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handoffLogoImg: { width: '100%', height: '100%' },
  handoffTitle: { fontSize: 13.5, fontFamily: 'Manrope_800ExtraBold', color: '#111418' },
  handoffSub: { fontSize: 11, fontFamily: 'Manrope_500Medium', color: '#646E7D' },
  ctaWrap: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    borderTopWidth: 1,
    borderTopColor: '#ECEEF2',
    backgroundColor: '#FFFFFF',
  },
  uberCta: {
    minHeight: 52,
    borderRadius: 14,
    backgroundColor: '#111418',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  uberCtaText: { color: '#FFFFFF', fontSize: 15, fontFamily: 'Manrope_800ExtraBold' },
});
