import React, { useId, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  LinearGradient as SvgLinearGradient,
  Path,
  Polygon,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { buildSunburstRayPolygons } from '../lib/posterGeometry';

/**
 * Full-bleed diagonal crimson-to-deep-burgundy radial sunburst canvas modeled directly
 * on the "One membership" reference poster (bright scarlet top-left -> rich wine bottom-right,
 * crisp radiating sunburst wedges, zero drop shadows).
 */
export function SutraOneSunburstBg({
  width,
  height,
  rayCount = 28,
  centerYRatio = 0.44,
}: {
  width: number;
  height: number;
  rayCount?: number;
  centerYRatio?: number;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const baseGradId = `oneDiag_${uid}`;
  const glowGradId = `oneGlow_${uid}`;
  const vignetteGradId = `oneVig_${uid}`;

  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const cx = safeW * 0.5;
  const cy = safeH * centerYRatio;
  const radius = Math.hypot(safeW, safeH);

  const brightRays = useMemo(
    () => buildSunburstRayPolygons(cx, cy, radius, rayCount, 0),
    [cx, cy, radius, rayCount],
  );
  const deepRays = useMemo(
    () => buildSunburstRayPolygons(cx, cy, radius, rayCount, 1),
    [cx, cy, radius, rayCount],
  );

  return (
    <Svg
      width={safeW}
      height={safeH}
      viewBox={`0 0 ${safeW} ${safeH}`}
      style={StyleSheet.absoluteFill}
    >
      <Defs>
        {/* Reference-matched diagonal scarlet (top-left) -> deep burgundy (bottom-right) */}
        <SvgLinearGradient
          id={baseGradId}
          x1="0%"
          y1="0%"
          x2="100%"
          y2="100%"
        >
          <Stop offset="0%" stopColor="#E12612" />
          <Stop offset="44%" stopColor="#B61611" />
          <Stop offset="100%" stopColor="#4F060D" />
        </SvgLinearGradient>

        {/* Warm scarlet highlight radiating gently behind the upper-left edge of the logo */}
        <RadialGradient
          id={glowGradId}
          cx="34%"
          cy={`${Math.round(centerYRatio * 82)}%`}
          rx="58%"
          ry="62%"
        >
          <Stop offset="0%" stopColor="#FF5F2E" stopOpacity="0.24" />
          <Stop offset="65%" stopColor="#C81A10" stopOpacity="0.06" />
          <Stop offset="100%" stopColor="#65070E" stopOpacity="0" />
        </RadialGradient>

        {/* Subtle corner depth framing */}
        <RadialGradient
          id={vignetteGradId}
          cx="50%"
          cy={`${Math.round(centerYRatio * 100)}%`}
          rx="74%"
          ry="80%"
        >
          <Stop offset="0%" stopColor="#000000" stopOpacity="0" />
          <Stop offset="72%" stopColor="#3B0307" stopOpacity="0.10" />
          <Stop offset="100%" stopColor="#240104" stopOpacity="0.34" />
        </RadialGradient>
      </Defs>

      <Rect x="0" y="0" width={safeW} height={safeH} fill={`url(#${baseGradId})`} />

      {brightRays.map((pts, idx) => (
        <Polygon key={`b-${idx}`} points={pts} fill="#FF582A" fillOpacity={0.2} />
      ))}

      {deepRays.map((pts, idx) => (
        <Polygon key={`d-${idx}`} points={pts} fill="#3A0207" fillOpacity={0.3} />
      ))}

      <Rect x="0" y="0" width={safeW} height={safeH} fill={`url(#${glowGradId})`} />
      <Rect x="0" y="0" width={safeW} height={safeH} fill={`url(#${vignetteGradId})`} />
    </Svg>
  );
}

/**
 * Shared die-cut sticker silhouette shapes in 160x92 SVG coordinate space.
 * Rendered first with a 2D tangerine-to-watermelon graphic extrusion and then in crisp white.
 */
function StickerContourShapes({
  fill,
  dx = 0,
  dy = 0,
}: {
  fill: string;
  dx?: number;
  dy?: number;
}) {
  return (
    <>
      <Rect x={24.75 + dx} y={4 + dy} width={108} height={32} rx={11} fill={fill} />
      <Circle cx={40 + dx} cy={54 + dy} r={27} fill={fill} />
      <Rect x={55 + dx} y={27 + dy} width={50} height={54} rx={16} fill={fill} />
      <Circle cx={118 + dx} cy={54 + dy} r={26.5} fill={fill} />
    </>
  );
}

/**
 * Precision die-cut white sticker wordmark ("SUTRA" + circular-arrow "one") with a crisp
 * flat 2D tangerine-to-coral extruded graphic rim (zero blur/drop shadow).
 *
 * The entire "one" mark (circular-arrow "o" + chunky geometric "n" + "e") is constructed
 * from unified vector paths sharing an exact 36-unit x-height, identical baseline, and
 * continuous orange-to-watermelon gradient — eliminating cross-platform font baseline drift
 * and scaling cleanly from the Home poster card down to the miniature Account navbar morph badge.
 */
export function SutraOneStickerMark({
  variant = 'poster',
  scale = 1,
}: {
  variant?: 'poster' | 'mini';
  scale?: number;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const rimGradId = `oneRim_${uid}`;
  const oneGradId = `oneWord_${uid}`;
  const tailGlowId = `oneTail_${uid}`;

  const isMini = variant === 'mini';
  const k = Math.max(0.72, Math.min(1.15, scale));

  // Preserve exact 160:92 aspect ratio at every scale
  const viewW = isMini ? Math.round(48 * k) : Math.round(154 * k);
  const viewH = Math.round((viewW * 92) / 160);

  // Upper "SUTRA" text box mapped cleanly inside the upper die-cut white pill (x=24.75..132.75, y=4..35)
  const pillLeft = (24.75 / 160) * viewW;
  const pillWidth = (108 / 160) * viewW;
  const pillTop = (5.5 / 92) * viewH;
  const pillHeight = (26.5 / 92) * viewH;

  const sutraFontSize = isMini
    ? Number((6.3 * (viewW / 48)).toFixed(2))
    : Number((17.5 * (viewW / 154)).toFixed(1));
  const sutraTracking = isMini
    ? Number((0.65 * (viewW / 48)).toFixed(2))
    : Number((2.1 * (viewW / 154)).toFixed(2));

  return (
    <View style={[styles.stickerWrap, { width: viewW, height: viewH }]}>
      <Svg
        width={viewW}
        height={viewH}
        viewBox="0 0 160 92"
        fill="none"
        style={StyleSheet.absoluteFill}
      >
        <Defs>
          {/* Reference-matched tangerine (left) -> rose-coral (right) flat 2D extrusion rim */}
          <SvgLinearGradient
            id={rimGradId}
            x1="18"
            y1="48"
            x2="152"
            y2="48"
            gradientUnits="userSpaceOnUse"
          >
            <Stop offset="0%" stopColor="#FC943F" />
            <Stop offset="48%" stopColor="#FB6C52" />
            <Stop offset="100%" stopColor="#FA5571" />
          </SvgLinearGradient>

          {/* Continuous orange -> coral -> watermelon gradient across "one" */}
          <SvgLinearGradient
            id={oneGradId}
            x1="22"
            y1="54"
            x2="136"
            y2="54"
            gradientUnits="userSpaceOnUse"
          >
            <Stop offset="0%" stopColor="#FF9B26" />
            <Stop offset="30%" stopColor="#FA6022" />
            <Stop offset="66%" stopColor="#F3414E" />
            <Stop offset="100%" stopColor="#F24B6B" />
          </SvgLinearGradient>

          {/* Soft bright sheen along the circular arrow tail matching the Swiggy One "o" */}
          <RadialGradient
            id={tailGlowId}
            cx="29"
            cy="49"
            rx="10"
            ry="10"
            gradientUnits="userSpaceOnUse"
          >
            <Stop offset="0%" stopColor="#FFF7ED" stopOpacity="0.88" />
            <Stop offset="55%" stopColor="#FFC88A" stopOpacity="0.34" />
            <Stop offset="100%" stopColor="#FF9B26" stopOpacity="0" />
          </RadialGradient>
        </Defs>

        {/* Flat 2D diagonal extruded graphic ribbon (3 stacked micro-steps, zero blur/drop shadow) */}
        <StickerContourShapes fill={`url(#${rimGradId})`} dx={6.5} dy={6.5} />
        <StickerContourShapes fill={`url(#${rimGradId})`} dx={4.3} dy={4.3} />
        <StickerContourShapes fill={`url(#${rimGradId})`} dx={2.1} dy={2.1} />

        {/* Crisp solid white contoured die-cut sticker front */}
        <StickerContourShapes fill="#FFFFFF" />

        {/* Circular-arrow "o": exact y=36..72 (36-unit height), crisp 10-unit stroke & clear arrow gap */}
        <Path
          d="M 41.2 41.02 A 13 13 0 1 1 28.45 49.13"
          stroke={`url(#${oneGradId})`}
          strokeWidth="10"
          strokeLinecap="butt"
        />
        {/* Luminous tail highlight at the open top-left end of the circular arrow */}
        <Path
          d="M 27.70 56.26 A 13 13 0 0 1 28.45 49.13"
          stroke={`url(#${tailGlowId})`}
          strokeWidth="10"
          strokeLinecap="butt"
        />
        {/* Crisp counter-clockwise arrowhead seamlessly joined to the 12 o'clock arc start */}
        <Polygon points="32.2,39.4 41.6,33.3 41.4,46.4" fill={`url(#${oneGradId})`} />

        {/* Chunky geometric "n": exact y=36..72 matching "o" */}
        <Path
          d="M 64.5 72 L 64.5 37.6 Q 64.5 36.2 66.0 36.2 L 72.8 36.2 Q 74.1 36.2 74.4 37.8 L 74.7 39.7 C 76.9 36.9 80.3 35.8 84.0 35.8 C 91.0 35.8 95.5 40.5 95.5 48.2 L 95.5 72 L 85.3 72 L 85.3 49.3 C 85.3 45.9 83.2 44.2 80.2 44.2 C 77.2 44.2 74.7 46.2 74.7 49.7 L 74.7 72 Z"
          fill={`url(#${oneGradId})`}
        />

        {/* Chunky geometric "e": exact y=36..72 matching "o" and "n", crisp D-counter & open mouth */}
        <Path
          fillRule="evenodd"
          d="M 135.5 57.2 C 135.7 55.9 135.7 54.6 135.6 53.2 C 135.0 43.0 127.8 36.0 118.0 36.0 C 107.8 36.0 100.5 43.8 100.5 54.0 C 100.5 64.2 108.0 72.0 118.5 72.0 C 124.8 72.0 129.8 69.8 133.2 66.0 L 127.4 60.4 C 125.2 62.6 122.4 63.9 118.8 63.9 C 114.2 63.9 111.0 61.3 110.3 57.2 L 135.5 57.2 Z M 110.4 50.6 L 125.8 50.6 C 125.1 45.8 122.2 43.6 118.1 43.6 C 114.0 43.6 111.1 45.9 110.4 50.6 Z"
          fill={`url(#${oneGradId})`}
        />
      </Svg>

      {/* Upper tracked "SUTRA" word centered inside the upper die-cut white pill */}
      <View
        pointerEvents="none"
        style={[
          styles.sutraPillBox,
          {
            left: pillLeft,
            top: pillTop,
            width: pillWidth,
            height: pillHeight,
          },
        ]}
      >
        <Text
          allowFontScaling={false}
          numberOfLines={1}
          style={[
            styles.sutraWord,
            {
              fontSize: sutraFontSize,
              lineHeight: Math.ceil(sutraFontSize * 1.15),
              letterSpacing: sutraTracking,
            },
          ]}
        >
          SUTRA
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stickerWrap: {
    position: 'relative',
  },
  sutraPillBox: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sutraWord: {
    fontFamily: 'Rubik_800ExtraBold',
    color: '#EC3817',
    includeFontPadding: false,
    textAlign: 'center',
  },
});
