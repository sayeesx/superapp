/**
 * Pure SVG geometry, layout calculations, and worklet-safe animation phase evaluators
 * for editorial poster cards and animated navbar badges (100% deterministic, zero native deps).
 */

export const BANNER_CARD_GAP = 10;

export const OFFERS_SEAL_VIEWBOX = 32;
export const OFFERS_SEAL_OUTER_R = 14.8;
export const OFFERS_SEAL_INNER_R = 12.5;
export const OFFERS_SEAL_LOBES = 10;

export const OFFERS_ANIMATION_TIMING = {
  cycleMs: 2800,
  spinDurationMs: 1560,
  restDurationMs: 1240,
  pulseStartMs: 220,
  pulsePeakMs: 500,
  pulseEndMs: 860,
  shimmerDelayMs: 260,
  shimmerDurationMs: 840,
} as const;

export const ACCOUNT_ONE_MORPH_TIMING = {
  oneHoldMs: 2800,
  morphDurationMs: 420,
  accountHoldMs: 3200,
  totalCycleMs: 6840,
  popStartMs: 80,
  popPeakMs: 300,
  popEndMs: 520,
  shimmer1StartMs: 340,
  shimmerSweepMs: 760,
  shimmerGapMs: 440,
} as const;

export interface BannerCardDimensions {
  cardWidth: number;
  cardHeight: number;
  snapStep: number;
  scale: number;
}

export interface OffersAnimationFrame {
  rotateDeg: number;
  pulseScale: number;
  shimmerNorm: number;
  shimmerOpacity: number;
}

export interface AccountMorphFrame {
  effectiveMorph: number;
  oneOpacity: number;
  oneScale: number;
  oneRotateDeg: number;
  oneTranslateY: number;
  accountOpacity: number;
  accountScale: number;
  accountRotateDeg: number;
  accountTranslateY: number;
  shimmerNorm: number;
  shimmerOpacity: number;
}

function safeFinite(v: number, fallback: number): number {
  'worklet';
  return v === v && v !== Infinity && v !== -Infinity ? v : fallback;
}

function clamp01(v: number): number {
  'worklet';
  const finite = safeFinite(v, 0);
  return finite <= 0 ? 0 : finite >= 1 ? 1 : finite;
}

function easeInOutCubic(t: number): number {
  'worklet';
  const u = clamp01(t);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

function easeInOutQuad(t: number): number {
  'worklet';
  const u = clamp01(t);
  return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
}

function easeOutQuad(t: number): number {
  'worklet';
  const u = clamp01(t);
  return 1 - (1 - u) * (1 - u);
}

/**
 * Evaluates all synchronized Swiggy Offers icon animation channels from a single
 * normalized cycle phase [0, 1] — guarantees mathematically zero inter-loop drift.
 */
export function evaluateOffersAnimationFrame(phase: number): OffersAnimationFrame {
  'worklet';
  const safePhase = safeFinite(phase, 0);
  const wrapped = safePhase - Math.floor(safePhase);
  const tMs = wrapped * 2800;

  // 1. Smooth 360deg rotation during [0, 1560ms], calm rest [1560, 2800ms]
  const spinProgress = tMs < 1560 ? easeInOutCubic(tMs / 1560) : 1;
  const rotateDeg = spinProgress * 360;

  // 2. Subtle synchronized pop pulse during [220, 860ms]
  let pulseScale = 1;
  if (tMs >= 220 && tMs < 500) {
    pulseScale = 1 + 0.1 * easeOutQuad((tMs - 220) / 280);
  } else if (tMs >= 500 && tMs <= 860) {
    pulseScale = 1.1 - 0.1 * easeInOutQuad((tMs - 500) / 360);
  }

  // 3. Clipped glossy diagonal shimmer sweep during [260, 1100ms]
  let shimmerNorm = -1;
  let shimmerOpacity = 0;
  if (tMs >= 260 && tMs <= 1100) {
    const raw = (tMs - 260) / 840;
    const eased = easeInOutQuad(raw);
    shimmerNorm = -1 + eased * 2;
    if (raw < 0.14) {
      shimmerOpacity = (raw / 0.14) * 0.96;
    } else if (raw > 0.86) {
      shimmerOpacity = ((1 - raw) / 0.14) * 0.96;
    } else {
      shimmerOpacity = 0.96;
    }
  }

  return {
    rotateDeg,
    pulseScale,
    shimmerNorm,
    shimmerOpacity,
  };
}

/**
 * Evaluates all synchronized Account ("SUTRA one" poster <-> Account icon) morph channels
 * from a single normalized cycle phase [0, 1] and focus blend [0 = unfocused, 1 = focused].
 * Guarantees zero phase drift and smooth transitions on tab focus/blur with no hard snaps.
 */
export function evaluateAccountMorphFrame(
  phase: number,
  focusBlend: number,
): AccountMorphFrame {
  'worklet';
  const safePhase = safeFinite(phase, 0);
  const wrapped = safePhase - Math.floor(safePhase);
  const fBlend = clamp01(focusBlend);
  const tMs = wrapped * 6840;

  // Timeline:
  // [0, 2800)      -> Hold "SUTRA one" sunburst mini-poster (baseMorph = 0)
  // [2800, 3220)   -> Morph poster -> Account icon (0 -> 1)
  // [3220, 6420)   -> Hold clean Account icon (baseMorph = 1)
  // [6420, 6840]   -> Morph Account icon -> poster (1 -> 0)
  let baseMorph = 0;
  if (tMs < 2800) {
    baseMorph = 0;
  } else if (tMs < 3220) {
    baseMorph = easeInOutCubic((tMs - 2800) / 420);
  } else if (tMs < 6420) {
    baseMorph = 1;
  } else {
    baseMorph = 1 - easeInOutCubic((tMs - 6420) / 420);
  }

  // Smoothly blend toward Account icon (1) when Account tab is focused
  const p = baseMorph + (1 - baseMorph) * fBlend;

  // Joyful swell when "one" poster settles in [80, 520ms]
  let popBoost = 0;
  if (tMs >= 80 && tMs < 300) {
    popBoost = 0.055 * easeOutQuad((tMs - 80) / 220);
  } else if (tMs >= 300 && tMs <= 520) {
    popBoost = 0.055 * (1 - easeInOutQuad((tMs - 300) / 220));
  }
  const onePop = 1 + popBoost * (1 - fBlend);

  // One poster visual transforms
  const oneOpacity = p <= 0 ? 1 : p >= 0.72 ? 0 : p < 0.45 ? 1 - (p / 0.45) * 0.65 : 0.35 * (1 - (p - 0.45) / 0.27);
  const oneScale = (1 - 0.44 * p) * onePop;
  const oneRotateDeg = -10 * p;
  const oneTranslateY = -4 * p;

  // Account icon visual transforms
  const accountOpacity = p <= 0.28 ? 0 : p >= 1 ? 1 : p < 0.62 ? ((p - 0.28) / 0.34) * 0.72 : 0.72 + ((p - 0.62) / 0.38) * 0.28;
  const accountScale = p < 0.78 ? 0.58 + (p / 0.78) * 0.49 : 1.07 - ((p - 0.78) / 0.22) * 0.07;
  const accountRotateDeg = 10 * (1 - p);
  const accountTranslateY = 4 * (1 - p);

  // Double glossy shimmer strictly while "SUTRA one" poster is held [340..1100ms] & [1540..2300ms]
  let shimmerNorm = -1;
  let shimmerOpacity = 0;
  const posterVisibility = clamp01(1 - p * 3);
  if (posterVisibility > 0) {
    let raw = -1;
    if (tMs >= 340 && tMs <= 1100) {
      raw = (tMs - 340) / 760;
    } else if (tMs >= 1540 && tMs <= 2300) {
      raw = (tMs - 1540) / 760;
    }
    if (raw >= 0) {
      const eased = easeInOutQuad(raw);
      shimmerNorm = -1 + eased * 2;
      const env = raw < 0.14 ? raw / 0.14 : raw > 0.86 ? (1 - raw) / 0.14 : 1;
      shimmerOpacity = env * 0.92 * posterVisibility;
    }
  }

  return {
    effectiveMorph: p,
    oneOpacity,
    oneScale,
    oneRotateDeg,
    oneTranslateY,
    accountOpacity,
    accountScale,
    accountRotateDeg,
    accountTranslateY,
    shimmerNorm,
    shimmerOpacity,
  };
}

/**
 * Computes responsive peek-ahead poster card dimensions across 320dp–440dp+ screens.
 */
export function computeBannerCardDimensions(
  windowWidth: number,
  gutter: number,
): BannerCardDimensions {
  const safeWidth = Number.isFinite(windowWidth) ? Math.max(320, windowWidth) : 393;
  const safeGutter = Number.isFinite(gutter) ? Math.max(8, Math.min(32, gutter)) : 14;

  const cardWidth = Math.max(252, Math.min(342, Math.round(safeWidth - safeGutter * 2 - 22)));
  const cardHeight = Math.round(cardWidth * 0.545);
  const snapStep = cardWidth + BANNER_CARD_GAP;
  const scale = Number((cardWidth / 334).toFixed(3));

  return { cardWidth, cardHeight, snapStep, scale };
}

/**
 * Computes the circular shimmer mask diameter for the Offers scalloped seal so
 * the shimmer is mathematically guaranteed to stay strictly inside the concave valleys
 * at every rotation angle and icon size (zero bleed into the navbar background).
 */
export function computeOffersShimmerClipSize(
  iconSize: number,
  innerR = OFFERS_SEAL_INNER_R,
): number {
  const safeSize = Number.isFinite(iconSize) && iconSize > 0 ? iconSize : 32;
  const safeInnerR =
    Number.isFinite(innerR) && innerR > 1 && innerR < OFFERS_SEAL_VIEWBOX / 2
      ? innerR
      : OFFERS_SEAL_INNER_R;
  const insetRadius = Math.max(1, safeInnerR - 0.4);
  return Math.max(12, Math.floor((safeSize * insetRadius * 2) / OFFERS_SEAL_VIEWBOX));
}

/**
 * Generates alternating triangular sunburst ray polygons radiating from (cx, cy).
 * Used for both the Sutra One editorial poster and the Account mini-poster morph badge.
 */
export function buildSunburstRayPolygons(
  cx: number,
  cy: number,
  radius: number,
  rayCount = 28,
  parity: 0 | 1 = 0,
): string[] {
  if (
    !Number.isFinite(cx) ||
    !Number.isFinite(cy) ||
    !Number.isFinite(radius) ||
    radius <= 0 ||
    !Number.isFinite(rayCount)
  ) {
    return [];
  }

  const safeCount = Math.max(4, Math.floor(rayCount / 2) * 2);
  const step = (Math.PI * 2) / safeCount;
  const polygons: string[] = [];

  for (let i = parity; i < safeCount; i += 2) {
    const a1 = i * step - Math.PI / 2;
    const a2 = (i + 1) * step - Math.PI / 2;
    const x1 = (cx + radius * Math.cos(a1)).toFixed(2);
    const y1 = (cy + radius * Math.sin(a1)).toFixed(2);
    const x2 = (cx + radius * Math.cos(a2)).toFixed(2);
    const y2 = (cy + radius * Math.sin(a2)).toFixed(2);
    polygons.push(`${cx.toFixed(2)},${cy.toFixed(2)} ${x1},${y1} ${x2},${y2}`);
  }

  return polygons;
}

/**
 * Generates a mathematically exact, rotationally symmetric scalloped discount seal path
 * centered at (cx, cy) so 360deg rotation has zero centroid wobble and seamless wraparound.
 */
export function buildScallopedSealPath(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  lobes = OFFERS_SEAL_LOBES,
): string {
  if (
    !Number.isFinite(cx) ||
    !Number.isFinite(cy) ||
    !Number.isFinite(outerR) ||
    !Number.isFinite(innerR) ||
    outerR <= 0 ||
    innerR <= 0 ||
    innerR >= outerR ||
    !Number.isFinite(lobes) ||
    lobes < 4
  ) {
    return '';
  }

  const safeLobes = Math.floor(lobes);
  const totalVerts = safeLobes * 2;
  const deltaTheta = (Math.PI * 2) / totalVerts;
  const handleFactor = deltaTheta * 0.42;

  const verts: Array<{
    x: number;
    y: number;
    tx: number;
    ty: number;
    h: number;
  }> = [];

  for (let k = 0; k < totalVerts; k += 1) {
    const theta = k * deltaTheta - Math.PI / 2;
    const r = k % 2 === 0 ? outerR : innerR;
    verts.push({
      x: cx + r * Math.cos(theta),
      y: cy + r * Math.sin(theta),
      tx: -Math.sin(theta),
      ty: Math.cos(theta),
      h: r * handleFactor,
    });
  }

  const first = verts[0]!;
  const commands: string[] = [`M ${first.x.toFixed(3)} ${first.y.toFixed(3)}`];

  for (let k = 0; k < totalVerts; k += 1) {
    const curr = verts[k]!;
    const next = verts[(k + 1) % totalVerts]!;
    const cp1x = curr.x + curr.h * curr.tx;
    const cp1y = curr.y + curr.h * curr.ty;
    const cp2x = next.x - next.h * next.tx;
    const cp2y = next.y - next.h * next.ty;
    commands.push(
      `C ${cp1x.toFixed(3)} ${cp1y.toFixed(3)} ${cp2x.toFixed(3)} ${cp2y.toFixed(3)} ${next.x.toFixed(3)} ${next.y.toFixed(3)}`,
    );
  }

  commands.push('Z');
  return commands.join(' ');
}

/**
 * Clamps the Account "one" morph badge width so it never crowds adjacent navbar slots
 * even on compact 320dp phones.
 */
export function computeOneBadgeWidth(slotWidth: number, targetWidth: number): number {
  const safeTarget = Number.isFinite(targetWidth) ? Math.max(40, targetWidth) : 56;
  if (!Number.isFinite(slotWidth) || slotWidth <= 0) {
    return Math.round(safeTarget);
  }
  const maxAllowed = Math.max(42, Math.floor(slotWidth - 8));
  return Math.round(Math.min(safeTarget, maxAllowed));
}

/**
 * Computes the mini Sutra One sticker scale bounded by BOTH badge width and badge height
 * so crimson sunburst rays remain clearly framed around the sticker on compact 320dp phones.
 */
export function computeOneMiniStickerScale(badgeWidth: number, badgeHeight: number): number {
  if (
    !Number.isFinite(badgeWidth) ||
    !Number.isFinite(badgeHeight) ||
    badgeWidth <= 0 ||
    badgeHeight <= 0
  ) {
    return 0.85;
  }
  const byWidth = (badgeWidth - 10) / 48;
  const byHeight = (badgeHeight - 8) / 28;
  return Number(Math.max(0.72, Math.min(1.05, Math.min(byWidth, byHeight))).toFixed(3));
}

export interface PartnerLogoBox {
  width: number;
  height: number;
}

/**
 * Computes aspect-ratio-aware dimensions for transparent partner wordmarks rendered
 * directly on poster surfaces (zero box wrappers) so wide wordmarks (e.g. 6:1 PVR)
 * and taller marks (e.g. 1.5:1 redBus) share a balanced optical height without overflow.
 */
export function computePartnerLogoBox(
  aspectRatio: number,
  targetHeight: number,
  maxWidth: number,
): PartnerLogoBox {
  const safeAspect =
    Number.isFinite(aspectRatio) && aspectRatio > 0.25 && aspectRatio < 12 ? aspectRatio : 3.0;
  const safeTargetH =
    Number.isFinite(targetHeight) && targetHeight > 0 ? Math.max(8, targetHeight) : 14;
  const safeMaxW = Number.isFinite(maxWidth) && maxWidth > 0 ? Math.max(16, maxWidth) : 64;

  const idealWidth = safeTargetH * safeAspect;
  if (idealWidth <= safeMaxW) {
    return {
      width: Math.max(12, Math.round(idealWidth)),
      height: Math.max(8, Math.round(safeTargetH)),
    };
  }

  return {
    width: Math.max(12, Math.round(safeMaxW)),
    height: Math.max(8, Math.round(safeMaxW / safeAspect)),
  };
}

/**
 * Resolves the active pagination dot index from a horizontal ScrollView offset,
 * handling negative iOS rubber-banding, invalid snap steps, and trailing-edge
 * clamping on wide tablets where maxOffsetX < (bannerCount - 1) * snapStep.
 */
export function computeActiveBannerIndex(
  offsetX: number,
  snapStep: number,
  bannerCount: number,
  contentWidth?: number,
  viewportWidth?: number,
): number {
  const safeCount = Number.isFinite(bannerCount) ? Math.floor(bannerCount) : 0;
  if (safeCount <= 1) return 0;

  const safeOffset = Number.isFinite(offsetX) ? Math.max(0, offsetX) : 0;
  if (
    Number.isFinite(contentWidth) &&
    Number.isFinite(viewportWidth) &&
    (contentWidth as number) > 0 &&
    (viewportWidth as number) > 0 &&
    (contentWidth as number) > (viewportWidth as number) &&
    safeOffset + (viewportWidth as number) >= (contentWidth as number) - 2
  ) {
    return safeCount - 1;
  }

  const safeStep = Number.isFinite(snapStep) && snapStep > 0 ? snapStep : 300;
  return Math.max(0, Math.min(safeCount - 1, Math.round(safeOffset / safeStep)));
}
