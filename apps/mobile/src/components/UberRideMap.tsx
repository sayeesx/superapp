import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  type LayoutChangeEvent,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Reanimated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { triggerSelectionHaptic } from '../lib/haptics';

export interface MapCoordinate {
  lat: number;
  lng: number;
}

const TILE_SIZE = 256;
const SUBDOMAINS = ['a', 'b', 'c', 'd'] as const;

function latLngToWorld(lat: number, lng: number, zoom: number) {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * scale;
  const sinLat = Math.sin((lat * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function chooseFitZoom(a: MapCoordinate, b: MapCoordinate, viewW: number, viewH: number): number {
  const usableW = Math.max(140, viewW * 0.62);
  const usableH = Math.max(90, viewH * 0.48);
  for (let z = 14; z >= 9; z--) {
    const p1 = latLngToWorld(a.lat, a.lng, z);
    const p2 = latLngToWorld(b.lat, b.lng, z);
    if (Math.abs(p1.x - p2.x) <= usableW && Math.abs(p1.y - p2.y) <= usableH) {
      return z;
    }
  }
  return 10;
}

function buildCurvedUberRoute(x1: number, y1: number, x2: number, y2: number): string {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  // Subtle road-like curve offset perpendicular to straight line
  const curve = Math.min(34, Math.max(12, len * 0.16));
  const cx = mx - (dy / len) * curve;
  const cy = my + (dx / len) * curve;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

/**
 * Interactive Uber-style real street map powered by live @2x CartoDB Voyager tiles
 * with Mercator GPS projection, drag-to-pan, zoom controls, GPS recenter, live Uber route curve,
 * pulsing pickup beacon, and animated nearby cabs. Zero API key or native-module crashes.
 */
export function UberRideMap({
  height,
  pickup,
  dropoff,
  pickupLabel,
  dropoffLabel,
  etaLabel,
  mode,
  topOverlay,
}: {
  height: number;
  pickup: MapCoordinate;
  dropoff: MapCoordinate;
  pickupLabel: string;
  dropoffLabel: string;
  etaLabel: string;
  mode: 'mobility' | 'travel_bus';
  topOverlay?: React.ReactNode;
}) {
  const [size, setSize] = useState({ width: 390, height });
  const fitZoom = useMemo(
    () => chooseFitZoom(pickup, dropoff, size.width, size.height),
    [pickup, dropoff, size.width, size.height],
  );

  const [zoomDelta, setZoomDelta] = useState(0);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const panStartRef = useRef({ x: 0, y: 0 });
  const panOffsetRef = useRef({ x: 0, y: 0 });

  // Reset pan & zoom smoothly whenever route/destination changes
  useEffect(() => {
    setZoomDelta(0);
    setPanOffset({ x: 0, y: 0 });
    panOffsetRef.current = { x: 0, y: 0 };
  }, [pickup.lat, pickup.lng, dropoff.lat, dropoff.lng]);

  const zoom = Math.max(9, Math.min(16, fitZoom + zoomDelta));

  // Pulsing Uber pickup beacon & gentle nearby-cab cruise animation
  const beaconPulse = useSharedValue(0);
  const carDrift = useSharedValue(0);

  useEffect(() => {
    beaconPulse.value = withRepeat(
      withTiming(1, { duration: 1900, easing: Easing.out(Easing.cubic) }),
      -1,
      false,
    );
    carDrift.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 4200, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 4200, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    );
    return () => {
      cancelAnimation(beaconPulse);
      cancelAnimation(carDrift);
    };
  }, [beaconPulse, carDrift]);

  const beaconRingStyle = useAnimatedStyle(() => ({
    opacity: (1 - beaconPulse.value) * 0.55,
    transform: [{ scale: 0.7 + beaconPulse.value * 1.9 }],
  }));

  const carAStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: carDrift.value * 14 - 7 },
      { translateY: -carDrift.value * 8 + 4 },
    ],
  }));

  const carBStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: -carDrift.value * 10 + 5 },
      { translateY: carDrift.value * 12 - 6 },
    ],
  }));

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 4 || Math.abs(g.dy) > 4,
      onPanResponderGrant: () => {
        panStartRef.current = { ...panOffsetRef.current };
      },
      onPanResponderMove: (_, g) => {
        const next = {
          x: Math.max(-220, Math.min(220, panStartRef.current.x + g.dx)),
          y: Math.max(-180, Math.min(180, panStartRef.current.y + g.dy)),
        };
        panOffsetRef.current = next;
        setPanOffset(next);
      },
    }),
  ).current;

  function handleLayout(e: LayoutChangeEvent) {
    const { width: w, height: h } = e.nativeEvent.layout;
    if (w > 0 && h > 0 && (Math.abs(w - size.width) > 1 || Math.abs(h - size.height) > 1)) {
      setSize({ width: w, height: h });
    }
  }

  // Center camera midway between pickup & dropoff (slightly shifted down to clear top bar)
  const midLat = (pickup.lat + dropoff.lat) / 2;
  const midLng = (pickup.lng + dropoff.lng) / 2;
  const centerWorld = latLngToWorld(midLat, midLng, zoom);
  const viewCenterX = size.width / 2 + panOffset.x;
  const viewCenterY = size.height / 2 + 12 + panOffset.y;

  const p1World = latLngToWorld(pickup.lat, pickup.lng, zoom);
  const p2World = latLngToWorld(dropoff.lat, dropoff.lng, zoom);
  const p1 = {
    x: p1World.x - centerWorld.x + viewCenterX,
    y: p1World.y - centerWorld.y + viewCenterY,
  };
  const p2 = {
    x: p2World.x - centerWorld.x + viewCenterX,
    y: p2World.y - centerWorld.y + viewCenterY,
  };

  // Compute exact visible CartoDB Voyager tiles
  const minWorldX = centerWorld.x - viewCenterX;
  const minWorldY = centerWorld.y - viewCenterY;
  const startTileX = Math.floor(minWorldX / TILE_SIZE);
  const endTileX = Math.floor((minWorldX + size.width) / TILE_SIZE);
  const startTileY = Math.floor(minWorldY / TILE_SIZE);
  const endTileY = Math.floor((minWorldY + size.height) / TILE_SIZE);
  const maxTile = Math.pow(2, zoom);

  const tiles: Array<{ key: string; url: string; left: number; top: number }> = [];
  for (let tx = startTileX; tx <= endTileX; tx++) {
    for (let ty = startTileY; ty <= endTileY; ty++) {
      if (ty < 0 || ty >= maxTile) continue;
      const wrappedX = ((tx % maxTile) + maxTile) % maxTile;
      const sub = SUBDOMAINS[Math.abs(wrappedX + ty) % SUBDOMAINS.length]!;
      tiles.push({
        key: `${zoom}-${wrappedX}-${ty}`,
        url: `https://${sub}.basemaps.cartocdn.com/rastertiles/voyager/${zoom}/${wrappedX}/${ty}@2x.png`,
        left: tx * TILE_SIZE - minWorldX,
        top: ty * TILE_SIZE - minWorldY,
      });
    }
  }

  const routePath = buildCurvedUberRoute(p1.x, p1.y, p2.x, p2.y);
  const etaShort = etaLabel.split('•')[0]?.trim() || etaLabel;

  return (
    <View style={[styles.root, { height }]} onLayout={handleLayout}>
      {/* Live Draggable Street Map Tile Canvas */}
      <View style={StyleSheet.absoluteFill} {...panResponder.panHandlers}>
        {tiles.map((t) => (
          <Image
            key={t.key}
            source={{ uri: t.url }}
            style={{
              position: 'absolute',
              left: t.left,
              top: t.top,
              width: TILE_SIZE + 0.5,
              height: TILE_SIZE + 0.5,
            }}
            resizeMode="cover"
          />
        ))}

        {/* Crisp Uber Route Polyline (White Outer Casing + Signature Jet-Black Route Line) */}
        <Svg
          width={size.width}
          height={size.height}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        >
          <Path
            d={routePath}
            stroke="rgba(255, 255, 255, 0.92)"
            strokeWidth={6.5}
            strokeLinecap="round"
            fill="none"
          />
          <Path
            d={routePath}
            stroke="#111418"
            strokeWidth={3.4}
            strokeLinecap="round"
            fill="none"
          />
          {/* Pickup Ring Dot */}
          <Circle cx={p1.x} cy={p1.y} r={6.5} fill="#111418" stroke="#FFFFFF" strokeWidth={2.5} />
          {/* Dropoff Signature Uber Square Pin */}
          <Rect
            x={p2.x - 6}
            y={p2.y - 6}
            width={12}
            height={12}
            rx={2.5}
            fill="#111418"
            stroke="#FFFFFF"
            strokeWidth={2.4}
          />
        </Svg>

        {/* Pulsing Uber Pickup Halo */}
        <Reanimated.View
          pointerEvents="none"
          style={[
            styles.pickupHalo,
            { left: p1.x - 16, top: p1.y - 16 },
            beaconRingStyle,
          ]}
        />

        {/* Nearby Live Cabs Cruising Around Pickup */}
        {mode === 'mobility' && (
          <>
            <Reanimated.View
              pointerEvents="none"
              style={[styles.miniCabDot, { left: p1.x - 36, top: p1.y + 18 }, carAStyle]}
            >
              <Ionicons name="car" size={11} color="#111418" />
            </Reanimated.View>
            <Reanimated.View
              pointerEvents="none"
              style={[styles.miniCabDot, { left: p1.x + 28, top: p1.y - 26 }, carBStyle]}
            >
              <Ionicons name="car" size={11} color="#111418" />
            </Reanimated.View>
          </>
        )}

        {/* Uber-Style Floating Pickup Pill */}
        <View
          pointerEvents="none"
          style={[
            styles.pickupCallout,
            {
              left: Math.max(10, Math.min(size.width - 134, p1.x - 56)),
              top: Math.max(54, Math.min(size.height - 54, p1.y + 11)),
            },
          ]}
        >
          <View style={styles.pickupDotSm} />
          <Text style={styles.pickupCalloutTxt} numberOfLines={1}>
            {pickupLabel}
          </Text>
        </View>

        {/* Uber-Style Dark ETA + Drop-off Floating Card */}
        <View
          pointerEvents="none"
          style={[
            styles.dropoffCallout,
            {
              left: Math.max(10, Math.min(size.width - 162, p2.x - 74)),
              top: Math.max(52, Math.min(size.height - 62, p2.y - 42)),
            },
          ]}
        >
          <View style={styles.etaBoxDark}>
            <Text style={styles.etaBoxTxt}>{etaShort}</Text>
          </View>
          <Text style={styles.dropoffCalloutTxt} numberOfLines={1}>
            {dropoffLabel}
          </Text>
        </View>
      </View>

      {/* Top Navigation Overlay */}
      {topOverlay && <View style={styles.topOverlay}>{topOverlay}</View>}

      {/* Uber-Style Map Controls (Zoom +, Zoom -, Recenter GPS) */}
      <View style={styles.mapControls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zoom in map"
          onPress={() => {
            triggerSelectionHaptic();
            setZoomDelta((d) => Math.min(3, d + 1));
          }}
          style={({ pressed }) => [styles.ctrlBtn, pressed && { opacity: 0.78 }]}
        >
          <Ionicons name="add" size={16} color="#111418" />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zoom out map"
          onPress={() => {
            triggerSelectionHaptic();
            setZoomDelta((d) => Math.max(-2, d - 1));
          }}
          style={({ pressed }) => [styles.ctrlBtn, pressed && { opacity: 0.78 }]}
        >
          <Ionicons name="remove" size={16} color="#111418" />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Recenter route on map"
          onPress={() => {
            triggerSelectionHaptic();
            setZoomDelta(0);
            setPanOffset({ x: 0, y: 0 });
            panOffsetRef.current = { x: 0, y: 0 };
          }}
          style={({ pressed }) => [styles.ctrlBtn, pressed && { opacity: 0.78 }]}
        >
          <Ionicons name="locate" size={15} color="#111418" />
        </Pressable>
      </View>

      <Text pointerEvents="none" style={styles.attribution}>
        © OpenStreetMap • CARTO
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
    backgroundColor: '#E9EEF3',
    overflow: 'hidden',
    position: 'relative',
  },
  topOverlay: {
    position: 'absolute',
    top: 10,
    left: 12,
    right: 12,
    zIndex: 10,
  },
  pickupHalo: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(17, 20, 24, 0.22)',
  },
  miniCabDot: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickupCallout: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.12)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    maxWidth: 132,
  },
  pickupDotSm: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#0D8D5C',
  },
  pickupCalloutTxt: {
    fontSize: 10.5,
    fontFamily: 'Manrope_700Bold',
    color: '#0F172A',
    flexShrink: 1,
  },
  dropoffCallout: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.14)',
    borderRadius: 9,
    overflow: 'hidden',
    maxWidth: 160,
  },
  etaBoxDark: {
    backgroundColor: '#111418',
    paddingHorizontal: 7,
    paddingVertical: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  etaBoxTxt: {
    color: '#FFFFFF',
    fontSize: 10,
    fontFamily: 'Manrope_800ExtraBold',
  },
  dropoffCalloutTxt: {
    paddingHorizontal: 8,
    fontSize: 10.5,
    fontFamily: 'Manrope_700Bold',
    color: '#0F172A',
    flexShrink: 1,
  },
  mapControls: {
    position: 'absolute',
    right: 10,
    bottom: 30,
    gap: 6,
    zIndex: 10,
  },
  ctrlBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  attribution: {
    position: 'absolute',
    left: 10,
    bottom: 26,
    fontSize: 8.5,
    fontFamily: 'Manrope_600SemiBold',
    color: 'rgba(15, 23, 42, 0.5)',
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
});
