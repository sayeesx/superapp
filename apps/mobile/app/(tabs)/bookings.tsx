import React, { useMemo, useState } from 'react';
import { Image, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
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
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { colors, formatInrFromMinor, radii } from '@sutra/design-system';
import { mobileApiRequest } from '../../src/lib/api';
import { getCompanyLogo } from '../../src/lib/media';
import { useSessionStore } from '../../src/store/session.store';
import { PrimaryButton } from '../../src/components/MobilePrimitives';
import { SutraLottie } from '../../src/components/SutraLottie';
import { useResponsive } from '../../src/lib/responsive';

interface MobileBooking {
  id: string;
  clientReference: string;
  status: string;
  title: string;
  providerName: string;
  amountMinor: number;
  currency: string;
  pnrOrVoucherCode: string | null;
  sourceMode: string;
}

const STATUS_TABS = ['ALL', 'CONFIRMED', 'PENDING'] as const;

const ACTIVITY_GRADIENT = [
  '#0F172A',
  '#1C273A',
  '#2E3D54',
  '#4B5D76',
  '#73849C',
  '#A1AEBF',
  '#CBD2DC',
  '#E5E8EE',
  '#F5F6F8',
] as const;

const GRADIENT_STOPS = [0, 0.14, 0.28, 0.43, 0.58, 0.72, 0.84, 0.93, 1] as const;

export default function MobileBookingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { gutter, rf } = useResponsive();
  const { user } = useSessionStore();
  const [statusTab, setStatusTab] = useState<(typeof STATUS_TABS)[number]>('ALL');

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

  const { data, refetch, isLoading, isRefetching } = useQuery({
    queryKey: ['mobile-bookings', user?.id],
    queryFn: () => mobileApiRequest<MobileBooking[]>('/bookings'),
    enabled: Boolean(user),
  });

  const filtered = useMemo(() => {
    const rows = data || [];
    if (statusTab === 'ALL') return rows;
    if (statusTab === 'CONFIRMED') return rows.filter((b) => b.status.includes('CONFIRMED'));
    return rows.filter((b) => !b.status.includes('CONFIRMED'));
  }, [data, statusTab]);

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <Reanimated.ScrollView
        style={styles.screen}
        contentContainerStyle={{ paddingBottom: 34 }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={scrollHandler}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              if (user) void refetch();
            }}
            tintColor="#FFFFFF"
          />
        }
      >
        <View style={styles.overscrollCap} />

        {/* 9-Stop Smoothly Blending Gradient Wrapping Header + Top Controls */}
        <LinearGradient
          colors={ACTIVITY_GRADIENT}
          locations={GRADIENT_STOPS}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[
            styles.heroGrad,
            { paddingTop: Math.max(insets.top, 10) + 6, paddingHorizontal: gutter },
          ]}
        >
          <Reanimated.View style={[styles.headerInner, headerStyle]}>
            <Text style={styles.eyebrow}>SUTRA PASSBOOK &amp; RECEIPTS</Text>
            <View style={styles.rowBetween}>
              <Text style={[styles.heroTitle, { fontSize: rf(22) }]}>Activity &amp; Tickets</Text>
              {user && (
                <Pressable onPress={() => void refetch()} style={styles.refreshChip}>
                  <Ionicons name="refresh" size={14} color="#FFFFFF" />
                  <Text style={styles.refreshText}>{isLoading ? 'Syncing' : 'Refresh'}</Text>
                </Pressable>
              )}
            </View>
            <Text style={styles.heroSub}>
              Boarding passes, M-Tickets, bus PNRs, hotel vouchers &amp; ride receipts
            </Text>
          </Reanimated.View>

          {user && (
            <View style={styles.filterBar}>
              {STATUS_TABS.map((t) => (
                <Pressable
                  key={t}
                  onPress={() => setStatusTab(t)}
                  style={[styles.filterPill, statusTab === t && styles.filterPillActive]}
                >
                  <Text style={[styles.filterText, statusTab === t && styles.filterTextActive]}>
                    {t === 'ALL' ? 'All Passes' : t === 'CONFIRMED' ? 'Confirmed' : 'In Progress'}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </LinearGradient>

        <View style={[styles.content, { paddingHorizontal: gutter }]}>
          {!user ? (
            <View style={styles.emptyCard}>
              <SutraLottie name="ridesAuto" width={112} height={96} loop autoPlay />
              <Text style={styles.emptyTitle}>Sign in to unlock your Passbook</Text>
              <Text style={styles.emptySub}>
                All your rides, flights, movie M-Tickets, hotel vouchers &amp; GST invoices sync live here.
              </Text>
              <View style={{ width: '100%', marginTop: 6 }}>
                <PrimaryButton
                  label="Sign in with Mobile OTP"
                  onPress={() => router.push('/(tabs)/profile')}
                />
              </View>
            </View>
          ) : (
            <>
              {filtered.length === 0 && !isLoading && (
                <View style={styles.emptyCard}>
                  <SutraLottie name="flightArc" width={144} height={84} loop autoPlay />
                  <Text style={styles.emptyTitle}>No passes yet</Text>
                  <Text style={styles.emptySub}>
                    Book a flight, movie ticket, bus seat, hotel stay or cab to see verified boarding passes here.
                  </Text>
                  <View style={{ width: '100%', marginTop: 6 }}>
                    <PrimaryButton label="Explore Home" onPress={() => router.push('/(tabs)')} />
                  </View>
                </View>
              )}

              {filtered.map((b) => {
                const isConfirmed = b.status.includes('CONFIRMED');
                return (
                  <View key={b.id} style={styles.ticketCard}>
                    <View style={styles.ticketTop}>
                      <View style={styles.rowBetween}>
                        <View style={styles.ticketBrandRow}>
                          <View style={styles.ticketLogoBox}>
                            <Image
                              source={getCompanyLogo(`${b.title} ${b.providerName}`)}
                              style={styles.ticketLogoImg}
                              resizeMode="contain"
                            />
                          </View>
                          <Text style={styles.providerMeta} numberOfLines={1}>{b.providerName}</Text>
                        </View>
                        <View style={styles.statusInline}>
                          <Ionicons
                            name={isConfirmed ? 'checkmark-circle' : 'time-outline'}
                            size={13}
                            color={isConfirmed ? '#0F172A' : '#64748B'}
                          />
                          <Text style={styles.statusText}>
                            {isConfirmed ? 'Confirmed' : b.status}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.title}>{b.title}</Text>
                      <Text style={styles.sub}>Ref {b.clientReference}</Text>
                    </View>

                    <View style={styles.tearRow}>
                      <View style={styles.notchLeft} />
                      <View style={styles.dashedLine} />
                      <View style={styles.notchRight} />
                    </View>

                    <View style={styles.ticketBottom}>
                      <View style={styles.pnrCol}>
                        <MaterialCommunityIcons name="qrcode" size={24} color="#334155" />
                        <View>
                          <Text style={styles.pnrLabel}>PNR / VOUCHER</Text>
                          <Text style={styles.pnrVal}>{b.pnrOrVoucherCode || 'Pending'}</Text>
                        </View>
                      </View>
                      <Text style={[styles.price, { fontSize: rf(16.5) }]}>
                        {formatInrFromMinor(b.amountMinor, b.currency)}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </>
          )}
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
    backgroundColor: '#0F172A',
  },
  heroGrad: { paddingHorizontal: 16, paddingBottom: 22, gap: 16 },
  headerInner: { gap: 4 },
  eyebrow: { color: '#94A3B8', fontSize: 10, fontFamily: 'Manrope_800ExtraBold', letterSpacing: 1 },
  heroTitle: { color: '#FFFFFF', fontSize: 25, fontFamily: 'Manrope_800ExtraBold', letterSpacing: -0.4 },
  heroSub: { color: 'rgba(255,255,255,0.82)', fontSize: 12.5, fontFamily: 'Manrope_500Medium', marginTop: 2 },
  refreshChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: radii.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  refreshText: { color: '#FFFFFF', fontSize: 11.5, fontFamily: 'Manrope_700Bold' },

  content: { paddingHorizontal: 16, gap: 13 },
  filterBar: { flexDirection: 'row', gap: 8 },
  filterPill: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: '#DCE0E6',
    paddingVertical: 8,
    alignItems: 'center',
  },
  filterPillActive: { backgroundColor: '#111418', borderColor: '#111418' },
  filterText: { fontSize: 12, fontFamily: 'Manrope_700Bold', color: '#47505E' },
  filterTextActive: { color: '#FFFFFF' },

  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#E5E8ED',
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontSize: 18, fontFamily: 'Manrope_800ExtraBold', color: '#111418', textAlign: 'center' },
  emptySub: { fontSize: 13, color: '#646E7D', textAlign: 'center', lineHeight: 19 },

  ticketCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E5E8ED',
    overflow: 'hidden',
  },
  ticketTop: { padding: 15, gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  ticketBrandRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  ticketLogoBox: {
    width: 34,
    height: 26,
    borderRadius: 6,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E5E8ED',
    padding: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ticketLogoImg: { width: '100%', height: '100%' },
  providerMeta: { fontSize: 11.5, fontFamily: 'Manrope_700Bold', color: '#64748B', flexShrink: 1 },
  statusInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statusText: { fontSize: 11, fontFamily: 'Manrope_700Bold', color: '#0F172A' },
  title: { fontSize: 15.5, fontFamily: 'Manrope_800ExtraBold', color: '#111418' },
  sub: { fontSize: 12, color: '#646E7D', fontFamily: 'Manrope_500Medium' },

  tearRow: { flexDirection: 'row', alignItems: 'center', height: 18 },
  notchLeft: {
    width: 11,
    height: 18,
    borderTopRightRadius: 9,
    borderBottomRightRadius: 9,
    backgroundColor: colors.neutral[50],
    marginLeft: -1,
  },
  dashedLine: {
    flex: 1,
    borderBottomWidth: 1.5,
    borderBottomColor: '#DCE0E6',
    borderStyle: 'dashed',
    marginHorizontal: 6,
  },
  notchRight: {
    width: 11,
    height: 18,
    borderTopLeftRadius: 9,
    borderBottomLeftRadius: 9,
    backgroundColor: colors.neutral[50],
    marginRight: -1,
  },
  ticketBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 15,
    paddingVertical: 12,
  },
  pnrCol: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pnrLabel: { fontSize: 9.5, fontFamily: 'Manrope_700Bold', color: '#8F98A6', letterSpacing: 0.5 },
  pnrVal: { fontSize: 13.5, fontFamily: 'Manrope_800ExtraBold', color: '#111418', fontVariant: ['tabular-nums'] },
  price: { fontSize: 18, fontFamily: 'Manrope_800ExtraBold', color: '#111418', fontVariant: ['tabular-nums'] },
});
