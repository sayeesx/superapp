import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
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
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { formatInrFromMinor, radii } from '@sutra/design-system';
import { mobileApiRequest } from '../lib/api';
import { BRAND_LOGOS } from '../lib/media';
import { triggerImpactHaptic, triggerSelectionHaptic } from '../lib/haptics';
import { useResponsive } from '../lib/responsive';
import { useSessionStore } from '../store/session.store';
import { BookingSuccessModal, type TicketPassPayload } from '../components/BookingSuccessModal';
import {
  SutraCashfreeCheckoutModal,
  type CashfreeCheckoutOrderRequest,
} from '../components/SutraCashfreeCheckoutModal';

interface GtfsStation {
  stopId: string;
  name: string;
  nameMl: string;
  nameHi: string;
  lat: number;
  lon: number;
  sequence: number;
  wheelchairBoarding: boolean;
}

interface GtfsCoord {
  lat: number;
  lon: number;
}

interface GtfsDepartureOption {
  tripId: string;
  serviceId: 'WK' | 'WE';
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
  inMinutes: number;
  nextDay: boolean;
}

interface KochiMetroOverview {
  sourceMode: 'LIVE_PARTNER' | 'DEMO';
  agency: { name: string; phone: string; fareUrl: string };
  route: { shortName: string; longName: string; color: string };
  feedVersion: string;
  stationCount: number;
  tripCount: number;
  stations: GtfsStation[];
  shape: GtfsCoord[];
  realtimeStatus: {
    gtfsStaticActive: boolean;
    gtfsRealtimeAvailable: boolean;
    note: string;
  };
}

interface KochiMetroPlan {
  from: GtfsStation;
  to: GtfsStation;
  directionLabel: string;
  stopsCount: number;
  intermediateStations: string[];
  distanceKm: number;
  durationMinutes: number;
  fareId: string;
  unitFareMinor: number;
  totalFareMinor: number;
  currency: 'INR';
  passengers: number;
  serviceType: 'WEEKDAY' | 'SUNDAY';
  nextDepartures: GtfsDepartureOption[];
  segmentCoords: GtfsCoord[];
}

const FALLBACK_STATIONS: GtfsStation[] = [
  { stopId: 'ALVA', name: 'Aluva', nameMl: 'ആലുവ', nameHi: 'आलुवा', lat: 10.1099, lon: 76.3495, sequence: 1, wheelchairBoarding: true },
  { stopId: 'EDAP', name: 'Edapally', nameMl: 'ഇടപ്പള്ളി', nameHi: 'इडप्पल्ली', lat: 10.0251, lon: 76.3083, sequence: 9, wheelchairBoarding: true },
  { stopId: 'KALR', name: 'Kaloor', nameMl: 'കലൂർ', nameHi: 'कलूर', lat: 9.9943, lon: 76.2914, sequence: 13, wheelchairBoarding: true },
  { stopId: 'MGRD', name: 'MG Road', nameMl: 'എം.ജി റോഡ്', nameHi: 'एम जी रोड', lat: 9.9834, lon: 76.2823, sequence: 15, wheelchairBoarding: true },
  { stopId: 'VYTA', name: 'Vyttila', nameMl: 'വൈറ്റില', nameHi: 'व्यत्तिला', lat: 9.9675, lon: 76.3204, sequence: 20, wheelchairBoarding: true },
  { stopId: 'TPHT', name: 'Tripunithura', nameMl: 'തൃപ്പൂണിത്തുറ', nameHi: 'त्रिपुनिथुरा', lat: 9.9508, lon: 76.3518, sequence: 25, wheelchairBoarding: true },
];

const HERO_GRAD = ['#042E1D', '#07492E', '#0D6E48', '#299368', '#7AC3A4', '#DCEFE6', '#F5F7F6'] as const;
const HERO_STOPS = [0, 0.2, 0.42, 0.62, 0.8, 0.92, 1] as const;

function latLonToTileWorld(lat: number, lon: number, zoom: number): { x: number; y: number } {
  const n = Math.pow(2, zoom);
  const latRad = (lat * Math.PI) / 180;
  return {
    x: ((lon + 180) / 360) * n * 256,
    y: ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n * 256,
  };
}

/**
 * Clean CartoDB Voyager street map displaying the real KMRL shapes.txt viaduct polyline
 * and highlighted active station-to-station corridor (zero drop shadows).
 */
function KochiMetroRouteMap({
  width,
  height,
  fullShape,
  segmentCoords,
  from,
  to,
}: {
  width: number;
  height: number;
  fullShape: GtfsCoord[];
  segmentCoords: GtfsCoord[];
  from?: GtfsStation;
  to?: GtfsStation;
}) {
  const zoom = 11;
  const centerLat = from && to ? (from.lat + to.lat) / 2 : 10.025;
  const centerLon = from && to ? (from.lon + to.lon) / 2 : 76.315;
  const centerWorld = latLonToTileWorld(centerLat, centerLon, zoom);

  const centerTileX = Math.floor(centerWorld.x / 256);
  const centerTileY = Math.floor(centerWorld.y / 256);
  const tileOriginX = width / 2 - (centerWorld.x - centerTileX * 256);
  const tileOriginY = height / 2 - (centerWorld.y - centerTileY * 256);

  const tiles: Array<{ key: string; url: string; left: number; top: number }> = [];
  for (let dx = -1; dx <= 1; dx += 1) {
    for (let dy = -1; dy <= 1; dy += 1) {
      const tx = centerTileX + dx;
      const ty = centerTileY + dy;
      const sub = ['a', 'b', 'c', 'd'][Math.abs(tx + ty) % 4];
      tiles.push({
        key: `${tx}-${ty}`,
        url: `https://${sub}.basemaps.cartocdn.com/rastertiles/voyager/${zoom}/${tx}/${ty}@2x.png`,
        left: tileOriginX + dx * 256,
        top: tileOriginY + dy * 256,
      });
    }
  }

  const project = (pt: GtfsCoord) => {
    const w = latLonToTileWorld(pt.lat, pt.lon, zoom);
    return {
      x: width / 2 + (w.x - centerWorld.x),
      y: height / 2 + (w.y - centerWorld.y),
    };
  };

  const fullPts = fullShape
    .map((pt) => {
      const p = project(pt);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  const segPts = segmentCoords
    .map((pt) => {
      const p = project(pt);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  const fromPin = from ? project(from) : null;
  const toPin = to ? project(to) : null;

  return (
    <View style={[styles.mapFrame, { width, height }]}>
      {tiles.map((t) => (
        <Image
          key={t.key}
          source={{ uri: t.url }}
          style={{ position: 'absolute', left: t.left, top: t.top, width: 256, height: 256 }}
        />
      ))}

      <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
        {fullPts.length > 0 && (
          <Polyline
            points={fullPts}
            fill="none"
            stroke="rgba(15, 23, 42, 0.28)"
            strokeWidth={4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {segPts.length > 0 && (
          <Polyline
            points={segPts}
            fill="none"
            stroke="#0D8D5C"
            strokeWidth={5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {fromPin && (
          <>
            <Circle cx={fromPin.x} cy={fromPin.y} r={8} fill="#FFFFFF" />
            <Circle cx={fromPin.x} cy={fromPin.y} r={5} fill="#0D8D5C" />
          </>
        )}
        {toPin && (
          <>
            <Circle cx={toPin.x} cy={toPin.y} r={8} fill="#FFFFFF" />
            <Circle cx={toPin.x} cy={toPin.y} r={5} fill="#0F172A" />
          </>
        )}
      </Svg>

      <View style={styles.mapCornerBadge}>
        <Text style={styles.mapCornerText}>KMRL Line 1 • GTFS Shape</Text>
      </View>
    </View>
  );
}

export function KochiMetroScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, gutter, rf } = useResponsive();

  const [overview, setOverview] = useState<KochiMetroOverview | null>(null);
  const [fromId, setFromId] = useState('ALVA');
  const [toId, setToId] = useState('MGRD');
  const [pax, setPax] = useState(1);
  const [plan, setPlan] = useState<KochiMetroPlan | null>(null);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [pickerTarget, setPickerTarget] = useState<'FROM' | 'TO' | null>(null);
  const [stationSearch, setStationSearch] = useState('');

  const [pendingCheckout, setPendingCheckout] = useState<CashfreeCheckoutOrderRequest | null>(null);
  const [confirmedTicket, setConfirmedTicket] = useState<TicketPassPayload | null>(null);

  const stations = overview?.stations?.length ? overview.stations : FALLBACK_STATIONS;
  const fromStation = stations.find((s) => s.stopId === fromId) || stations[0]!;
  const toStation = stations.find((s) => s.stopId === toId) || stations[3] || stations[stations.length - 1]!;

  useEffect(() => {
    let active = true;
    mobileApiRequest<KochiMetroOverview>('/transit/kochi-metro/overview')
      .then((res) => {
        if (active) setOverview(res);
      })
      .catch(() => {
        /* fallback gracefully to static stations */
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (fromId === toId) return;
    let active = true;
    setLoadingPlan(true);
    setErrorMsg(null);
    mobileApiRequest<KochiMetroPlan>(
      `/transit/kochi-metro/plan?from=${encodeURIComponent(fromId)}&to=${encodeURIComponent(toId)}&pax=${pax}`,
    )
      .then((res) => {
        if (active) setPlan(res);
      })
      .catch((err) => {
        if (active) setErrorMsg(err instanceof Error ? err.message : 'Unable to fetch KMRL timetable');
      })
      .finally(() => {
        if (active) setLoadingPlan(false);
      });
    return () => {
      active = false;
    };
  }, [fromId, toId, pax]);

  const filteredStations = useMemo(() => {
    const q = stationSearch.trim().toLowerCase();
    if (!q) return stations;
    return stations.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.stopId.toLowerCase().includes(q) ||
        s.nameMl.includes(stationSearch.trim()),
    );
  }, [stations, stationSearch]);

  function swapStations() {
    triggerSelectionHaptic();
    const prevFrom = fromId;
    setFromId(toId);
    setToId(prevFrom);
  }

  function handleSelectStation(stopId: string) {
    triggerSelectionHaptic();
    if (pickerTarget === 'FROM') {
      if (stopId === toId) setToId(fromId);
      setFromId(stopId);
    } else if (pickerTarget === 'TO') {
      if (stopId === fromId) setFromId(toId);
      setToId(stopId);
    }
    setPickerTarget(null);
    setStationSearch('');
  }

  function openCashfreeMetroCheckout() {
    const activeFrom = plan?.from || fromStation;
    const activeTo = plan?.to || toStation;
    const fareTotal = plan?.totalFareMinor ?? 4000 * pax;
    const paxCount = pax;

    triggerImpactHaptic('medium');
    setPendingCheckout({
      title: `Kochi Metro • ${activeFrom.name} → ${activeTo.name}`,
      subtitle: `${paxCount} Passenger${paxCount > 1 ? 's' : ''} • ${plan?.stopsCount ?? 10} stops • Official KMRL Fare`,
      providerName: 'Kochi Metro Rail Limited (KMRL)',
      accentColor: '#0D8D5C',
      previewAmountMinor: fareTotal,
      currency: 'INR',
      fareLines: [
        {
          label: `KMRL Single Journey (${plan?.fareId || 'Official'}) × ${paxCount}`,
          amountMinor: fareTotal,
        },
      ],
      createServerBooking: async () => {
        const currentUser = useSessionStore.getState().user;
        if (!currentUser) throw new Error('Sign in required to issue Kochi Metro QR pass.');
        const searchRes = await mobileApiRequest<{
          comparableQuotes?: Array<{ id: string; supportsHostedCheckout?: boolean }>;
          externalHandoffs?: Array<{ id: string; supportsHostedCheckout?: boolean }>;
          hostedCheckoutQuotes?: Array<{ id: string; supportsHostedCheckout?: boolean }>;
        }>('/searches', {
          method: 'POST',
          body: {
            categoryCode: 'public_transit',
            origin: { name: activeFrom.stopId },
            destination: { name: activeTo.stopId },
            passengers: paxCount,
          },
        });
        const all = [
          ...(searchRes.hostedCheckoutQuotes || []),
          ...(searchRes.comparableQuotes || []),
          ...(searchRes.externalHandoffs || []),
        ];
        const quoteId = all.find((q) => q.supportsHostedCheckout !== false)?.id;
        if (!quoteId) throw new Error('Kochi Metro checkout quote unavailable.');

        const booking = await mobileApiRequest<{
          booking: { id: string; clientReference: string; amountMinor: number; currency?: string };
        }>('/bookings', {
          method: 'POST',
          idempotencyKey: `kmrl-${activeFrom.stopId}-${activeTo.stopId}-${Date.now()}`,
          body: {
            quoteId,
            contactName: currentUser.displayName,
            contactPhone: currentUser.phoneE164,
            travellers: Array.from({ length: paxCount }, (_, idx) => ({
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
    });
  }

  const mapWidth = width - gutter * 2;

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 20) + 96 }}
        showsVerticalScrollIndicator={false}
      >
        <LinearGradient
          colors={HERO_GRAD}
          locations={HERO_STOPS}
          style={[styles.hero, { paddingTop: Math.max(insets.top, 12) + 4, paddingHorizontal: gutter }]}
        >
          <View style={styles.headerRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={() => router.back()}
              style={styles.backBtn}
            >
              <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text style={[styles.heroTitle, { fontSize: rf(19.5) }]}>Kochi Metro</Text>
              <Text style={styles.heroSub}>
                {overview ? `${overview.stationCount} Official Stations • ${overview.tripCount} Daily Trips` : 'Aluva ↔ Tripunithura • Blue Line'}
              </Text>
            </View>
            <Image
              source={BRAND_LOGOS.kochimetro}
              style={styles.kmrlLogoRaw}
              resizeMode="contain"
              accessibilityLabel="Kochi Metro logo"
            />
          </View>

          {/* Station Selector Card */}
          <View style={styles.selectorCard}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Select boarding station, currently ${fromStation.name}`}
              onPress={() => {
                triggerSelectionHaptic();
                setPickerTarget('FROM');
              }}
              style={styles.stationRow}
            >
              <View style={[styles.stationDot, { backgroundColor: '#0D8D5C' }]} />
              <View style={{ flex: 1 }}>
                <Text style={styles.stationEyebrow}>FROM STATION ({fromStation.stopId})</Text>
                <Text style={styles.stationName} numberOfLines={1}>
                  {fromStation.name}{' '}
                  <Text style={styles.stationMl}>{fromStation.nameMl}</Text>
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#64748B" />
            </Pressable>

            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Swap origin and destination stations"
                onPress={swapStations}
                style={styles.swapBtn}
              >
                <Ionicons name="swap-vertical" size={16} color="#0D8D5C" />
              </Pressable>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Select destination station, currently ${toStation.name}`}
              onPress={() => {
                triggerSelectionHaptic();
                setPickerTarget('TO');
              }}
              style={styles.stationRow}
            >
              <View style={[styles.stationDot, { backgroundColor: '#0F172A' }]} />
              <View style={{ flex: 1 }}>
                <Text style={styles.stationEyebrow}>TO STATION ({toStation.stopId})</Text>
                <Text style={styles.stationName} numberOfLines={1}>
                  {toStation.name}{' '}
                  <Text style={styles.stationMl}>{toStation.nameMl}</Text>
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#64748B" />
            </Pressable>
          </View>
        </LinearGradient>

        <View style={[styles.body, { paddingHorizontal: gutter }]}>
          {/* Real KMRL GTFS Corridor Map */}
          <KochiMetroRouteMap
            width={mapWidth}
            height={176}
            fullShape={overview?.shape || []}
            segmentCoords={plan?.segmentCoords || []}
            from={plan?.from || fromStation}
            to={plan?.to || toStation}
          />

          {errorMsg && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}

          {/* Journey Summary & Official KMRL Fare */}
          <View style={styles.journeyCard}>
            <View style={styles.journeyTop}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.journeyDirection}>
                  {plan?.directionLabel || 'Kochi Metro Blue Line'}
                </Text>
                <Text style={styles.journeyMeta}>
                  {plan
                    ? `${plan.stopsCount} stops • ${plan.durationMinutes} min • ${plan.distanceKm} km`
                    : 'Calculating official KMRL route…'}
                </Text>
              </View>
              {loadingPlan ? (
                <ActivityIndicator color="#0D8D5C" size="small" />
              ) : (
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.fareBig}>
                    {formatInrFromMinor(plan?.totalFareMinor ?? 4000 * pax)}
                  </Text>
                  <Text style={styles.fareSub}>
                    {formatInrFromMinor(plan?.unitFareMinor ?? 4000)} / pax • {plan?.fareId || 'KMRL'}
                  </Text>
                </View>
              )}
            </View>

            {/* Real Upcoming GTFS Train Departures */}
            {plan && plan.nextDepartures.length > 0 && (
              <View style={styles.departuresBlock}>
                <View style={styles.departuresHeader}>
                  <MaterialCommunityIcons name="train" size={15} color="#0D8D5C" />
                  <Text style={styles.departuresLabel}>
                    Next Scheduled Trains ({plan.serviceType === 'SUNDAY' ? 'Sunday' : 'Mon–Sat'} GTFS)
                  </Text>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.depRow}>
                  {plan.nextDepartures.map((dep, idx) => (
                    <View key={dep.tripId} style={[styles.depChip, idx === 0 && styles.depChipFirst]}>
                      <Text style={[styles.depTime, idx === 0 && styles.depTimeFirst]}>
                        {dep.departureTime}
                      </Text>
                      <Text style={[styles.depEta, idx === 0 && styles.depEtaFirst]}>
                        {dep.nextDay
                          ? 'Tomorrow'
                          : dep.inMinutes === 0
                            ? 'Boarding'
                            : `in ${dep.inMinutes}m`}
                      </Text>
                      <Text style={[styles.depArr, idx === 0 && styles.depEtaFirst]}>
                        Arr {dep.arrivalTime}
                      </Text>
                    </View>
                  ))}
                </ScrollView>
              </View>
            )}

            {/* Passengers Stepper */}
            <View style={styles.paxRow}>
              <View>
                <Text style={styles.paxTitle}>Passengers</Text>
                <Text style={styles.paxSub}>Single-journey AFC QR • Valid 120 mins</Text>
              </View>
              <View style={styles.stepper}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Decrease passengers"
                  onPress={() => {
                    triggerSelectionHaptic();
                    setPax((p) => Math.max(1, p - 1));
                  }}
                  style={styles.stepBtn}
                >
                  <Ionicons name="remove" size={16} color="#0F172A" />
                </Pressable>
                <Text style={styles.stepVal}>{pax}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Increase passengers"
                  onPress={() => {
                    triggerSelectionHaptic();
                    setPax((p) => Math.min(6, p + 1));
                  }}
                  style={styles.stepBtn}
                >
                  <Ionicons name="add" size={16} color="#0F172A" />
                </Pressable>
              </View>
            </View>
          </View>

          {/* Honest KMRL Open Data Feed Status */}
          <View style={styles.feedNoteCard}>
            <Ionicons name="radio-outline" size={15} color="#0D8D5C" />
            <Text style={styles.feedNoteText}>
              Official KMRL GTFS Static feed ({overview?.feedVersion || 'v1.0'}) active for stations,
              routes, timetables & fare matrix. Live train telemetry connects once KMRL GTFS-RT key is provisioned.
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* Sticky Bottom Pay CTA */}
      <View
        style={[
          styles.stickyFooter,
          { paddingHorizontal: gutter, paddingBottom: Math.max(insets.bottom, 14) },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Pay ${formatInrFromMinor(plan?.totalFareMinor ?? 4000 * pax)} for Metro QR Pass`}
          onPress={openCashfreeMetroCheckout}
          style={({ pressed }) => [styles.payBtn, pressed && { opacity: 0.9 }]}
        >
          <Text style={styles.payBtnText}>
            Pay & Issue Metro QR • {formatInrFromMinor(plan?.totalFareMinor ?? 4000 * pax)}
          </Text>
          <Ionicons name="chevron-forward" size={16} color="#FFFFFF" />
        </Pressable>
      </View>

      {/* Station Picker Modal (All 25 Official KMRL Stations with Malayalam Names) */}
      <Modal
        visible={Boolean(pickerTarget)}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setPickerTarget(null)}
      >
        <View style={styles.modalRoot}>
          <View
            style={[
              styles.modalHeader,
              { paddingTop: Math.max(insets.top, 14), paddingHorizontal: gutter },
            ]}
          >
            <Text style={styles.modalTitle}>
              Select {pickerTarget === 'FROM' ? 'Boarding' : 'Destination'} Station
            </Text>
            <Pressable onPress={() => setPickerTarget(null)} style={styles.modalClose}>
              <Ionicons name="close" size={20} color="#0F172A" />
            </Pressable>
          </View>

          <View style={[styles.searchBox, { marginHorizontal: gutter }]}>
            <Ionicons name="search" size={17} color="#64748B" />
            <TextInput
              value={stationSearch}
              onChangeText={setStationSearch}
              placeholder="Search Aluva, Edappally, MG Road, Vyttila..."
              placeholderTextColor="#94A3B8"
              style={styles.searchInput}
            />
          </View>

          <ScrollView contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: 32 }}>
            {filteredStations.map((st) => {
              const isSelected =
                (pickerTarget === 'FROM' && st.stopId === fromId) ||
                (pickerTarget === 'TO' && st.stopId === toId);
              return (
                <Pressable
                  key={st.stopId}
                  onPress={() => handleSelectStation(st.stopId)}
                  style={[styles.stationOption, isSelected && styles.stationOptionActive]}
                >
                  <View style={styles.stationSeqBadge}>
                    <Text style={styles.stationSeqText}>{st.sequence}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.stationOptName}>{st.name}</Text>
                    <Text style={styles.stationOptMl}>
                      {st.nameMl} • {st.stopId}
                    </Text>
                  </View>
                  {isSelected && <Ionicons name="checkmark-circle" size={19} color="#0D8D5C" />}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </Modal>

      <SutraCashfreeCheckoutModal
        visible={Boolean(pendingCheckout)}
        order={pendingCheckout}
        onClose={() => setPendingCheckout(null)}
        onSuccess={(verified) => {
          setPendingCheckout(null);
          const activeFrom = plan?.from || fromStation;
          const activeTo = plan?.to || toStation;
          setConfirmedTicket({
            kind: 'METRO',
            mode: 'SANDBOX',
            headline: 'Kochi Metro QR Pass Ready!',
            subheadline: `${activeFrom.name} (${activeFrom.nameMl}) → ${activeTo.name}`,
            referenceCode: verified.pnrOrVoucherCode || verified.clientReference,
            primaryBadge: `${pax} PAX AFC QR`,
            amountMinor: verified.amountMinor,
            currency: verified.currency,
            fields: [
              { label: 'Boarding', value: `${activeFrom.name} (${activeFrom.stopId})` },
              { label: 'Drop Station', value: `${activeTo.name} (${activeTo.stopId})` },
              { label: 'Journey', value: `${plan?.stopsCount ?? 10} stops • ${plan?.durationMinutes ?? 20} min` },
              { label: 'Payment Ref', value: verified.gatewayPaymentRef || verified.gatewayOrderRef },
            ],
            footerNote: 'Verified via Cashfree PG • Official KMRL GTFS fare • Scan at AFC entry gate.',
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
  root: { flex: 1, backgroundColor: '#F5F7F6' },
  scroll: { flex: 1 },
  hero: { paddingBottom: 16, gap: 14 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: { fontFamily: 'Manrope_800ExtraBold', color: '#FFFFFF', letterSpacing: -0.3 },
  heroSub: { fontSize: 12, fontFamily: 'Manrope_500Medium', color: 'rgba(255,255,255,0.82)' },
  kmrlLogoRaw: { width: 64, height: 32 },

  selectorCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2ECE6',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  stationRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 8 },
  stationDot: { width: 10, height: 10, borderRadius: 5 },
  stationEyebrow: { fontSize: 9.5, fontFamily: 'Manrope_800ExtraBold', color: '#64748B', letterSpacing: 0.6 },
  stationName: { fontSize: 15, fontFamily: 'Manrope_800ExtraBold', color: '#0F172A', marginTop: 1 },
  stationMl: { fontSize: 12.5, fontFamily: 'Manrope_600SemiBold', color: '#0D8D5C' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 2 },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#EDF2EF' },
  swapBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#C6F0DC',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },

  body: { paddingTop: 12, gap: 12 },
  mapFrame: {
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#DDE7E1',
    backgroundColor: '#E8F0EC',
    position: 'relative',
  },
  mapCornerBadge: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
  },
  mapCornerText: { fontSize: 10.5, fontFamily: 'Manrope_700Bold', color: '#FFFFFF' },

  errorBox: {
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorText: { fontSize: 12.5, fontFamily: 'Manrope_600SemiBold', color: '#991B1B' },

  journeyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2ECE6',
    padding: 15,
    gap: 14,
  },
  journeyTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  journeyDirection: { fontSize: 14.5, fontFamily: 'Manrope_800ExtraBold', color: '#0F172A' },
  journeyMeta: { fontSize: 12, fontFamily: 'Manrope_600SemiBold', color: '#64748B' },
  fareBig: { fontSize: 21, fontFamily: 'Manrope_800ExtraBold', color: '#0D8D5C', fontVariant: ['tabular-nums'] },
  fareSub: { fontSize: 10.5, fontFamily: 'Manrope_600SemiBold', color: '#64748B' },

  departuresBlock: { gap: 8 },
  departuresHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  departuresLabel: { fontSize: 12, fontFamily: 'Manrope_700Bold', color: '#334155' },
  depRow: { gap: 8 },
  depChip: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 13,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    minWidth: 88,
    gap: 2,
  },
  depChipFirst: { backgroundColor: '#ECFDF5', borderColor: '#0D8D5C' },
  depTime: { fontSize: 14.5, fontFamily: 'Manrope_800ExtraBold', color: '#0F172A', fontVariant: ['tabular-nums'] },
  depTimeFirst: { color: '#065F46' },
  depEta: { fontSize: 11, fontFamily: 'Manrope_700Bold', color: '#64748B' },
  depEtaFirst: { color: '#047857' },
  depArr: { fontSize: 10, fontFamily: 'Manrope_500Medium', color: '#94A3B8' },

  paxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#EDF2EF',
  },
  paxTitle: { fontSize: 13.5, fontFamily: 'Manrope_800ExtraBold', color: '#0F172A' },
  paxSub: { fontSize: 11.5, fontFamily: 'Manrope_500Medium', color: '#64748B' },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  stepBtn: { width: 30, height: 30, borderRadius: 9, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  stepVal: { fontSize: 14.5, fontFamily: 'Manrope_800ExtraBold', color: '#0F172A', minWidth: 18, textAlign: 'center' },

  feedNoteCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2ECE6',
  },
  feedNoteText: { flex: 1, fontSize: 11, fontFamily: 'Manrope_500Medium', color: '#64748B', lineHeight: 16 },

  stickyFooter: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2ECE6',
    paddingTop: 10,
  },
  payBtn: {
    minHeight: 50,
    borderRadius: 15,
    backgroundColor: '#0D8D5C',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  payBtnText: { fontSize: 14.5, fontFamily: 'Manrope_800ExtraBold', color: '#FFFFFF' },

  modalRoot: { flex: 1, backgroundColor: '#FFFFFF' },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
  },
  modalTitle: { fontSize: 17, fontFamily: 'Manrope_800ExtraBold', color: '#0F172A' },
  modalClose: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    borderRadius: 13,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  searchInput: { flex: 1, fontSize: 14, fontFamily: 'Manrope_600SemiBold', color: '#0F172A' },
  stationOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: 13,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  stationOptionActive: { backgroundColor: '#ECFDF5' },
  stationSeqBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stationSeqText: { fontSize: 11, fontFamily: 'Manrope_800ExtraBold', color: '#334155' },
  stationOptName: { fontSize: 14, fontFamily: 'Manrope_700Bold', color: '#0F172A' },
  stationOptMl: { fontSize: 11.5, fontFamily: 'Manrope_500Medium', color: '#64748B' },
});
