import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import {
  ACCOUNT_ONE_MORPH_TIMING,
  BANNER_CARD_GAP,
  OFFERS_ANIMATION_TIMING,
  OFFERS_SEAL_INNER_R,
  OFFERS_SEAL_LOBES,
  OFFERS_SEAL_OUTER_R,
  OFFERS_SEAL_VIEWBOX,
  buildScallopedSealPath,
  buildSunburstRayPolygons,
  computeActiveBannerIndex,
  computeBannerCardDimensions,
  computeOffersShimmerClipSize,
  computeOneBadgeWidth,
  computeOneMiniStickerScale,
  computePartnerLogoBox,
  evaluateAccountMorphFrame,
  evaluateOffersAnimationFrame,
} from '../posterGeometry';

const MOBILE_ROOT = resolve(__dirname, '../../..');

describe('posterGeometry — sunburst & scalloped seal SVG generators', () => {
  it('builds alternating radial sunburst wedges covering both parities without invalid coordinates', () => {
    const cx = 167;
    const cy = 80;
    const r = 380;
    const evenRays = buildSunburstRayPolygons(cx, cy, r, 28, 0);
    const oddRays = buildSunburstRayPolygons(cx, cy, r, 28, 1);

    expect(evenRays).toHaveLength(14);
    expect(oddRays).toHaveLength(14);

    for (const poly of [...evenRays, ...oddRays]) {
      const pairs = poly.split(' ').map((pair) => pair.split(',').map(Number));
      expect(pairs).toHaveLength(3);
      expect(pairs[0]).toEqual([cx, cy]);

      for (const [x, y] of pairs.slice(1)) {
        expect(Number.isFinite(x)).toBe(true);
        expect(Number.isFinite(y)).toBe(true);
        const dist = Math.hypot((x ?? 0) - cx, (y ?? 0) - cy);
        expect(dist).toBeCloseTo(r, 1);
      }
    }
  });

  it('handles invalid sunburst inputs safely without throwing', () => {
    expect(buildSunburstRayPolygons(10, 10, 0, 28)).toEqual([]);
    expect(buildSunburstRayPolygons(10, 10, -50, 28)).toEqual([]);
    expect(buildSunburstRayPolygons(Number.NaN, 10, 100, 28)).toEqual([]);
    expect(buildSunburstRayPolygons(10, 10, Number.POSITIVE_INFINITY, 28)).toEqual([]);
    // Small rayCount clamps up to minimum 4 (2 wedges per parity)
    expect(buildSunburstRayPolygons(10, 10, 50, 2, 0)).toHaveLength(2);
  });

  it('builds a closed, rotationally symmetric 10-lobe scalloped Offers seal centered at (16, 16)', () => {
    const path = buildScallopedSealPath(
      16,
      16,
      OFFERS_SEAL_OUTER_R,
      OFFERS_SEAL_INNER_R,
      OFFERS_SEAL_LOBES,
    );
    expect(path.startsWith('M ')).toBe(true);
    expect(path.endsWith(' Z')).toBe(true);

    // 10 lobes -> 20 alternating crest/valley cubic curve segments
    const cMatches = path.match(/ C /g) ?? [];
    expect(cMatches).toHaveLength(20);

    // Check rotational symmetry: average of all segment endpoints must equal exact center (16, 16)
    const segments = path.split(' C ').slice(1);
    let sumX = 0;
    let sumY = 0;
    for (const seg of segments) {
      const nums = seg.replace(' Z', '').trim().split(/\s+/).map(Number);
      expect(nums).toHaveLength(6);
      sumX += nums[4]!;
      sumY += nums[5]!;
    }
    expect(sumX / segments.length).toBeCloseTo(16, 2);
    expect(sumY / segments.length).toBeCloseTo(16, 2);
  });

  it('keeps the Offers shimmer clip radius strictly inside the scalloped valleys at all sizes', () => {
    for (let iconSize = 24; iconSize <= 48; iconSize += 1) {
      const clipDiameter = computeOffersShimmerClipSize(iconSize, OFFERS_SEAL_INNER_R);
      const clipRadiusInSvgUnits = (clipDiameter / 2) * (OFFERS_SEAL_VIEWBOX / iconSize);
      expect(
        clipRadiusInSvgUnits,
        `iconSize=${iconSize} shimmer clip must stay strictly inside valley innerR=${OFFERS_SEAL_INNER_R}`,
      ).toBeLessThan(OFFERS_SEAL_INNER_R);
      expect(clipDiameter).toBeGreaterThanOrEqual(12);
    }

    // Degenerate inputs fall back safely
    expect(computeOffersShimmerClipSize(Number.NaN)).toBeGreaterThanOrEqual(12);
    expect(computeOffersShimmerClipSize(-10)).toBeGreaterThanOrEqual(12);
  });

  it('rejects degenerate scalloped seal parameters gracefully', () => {
    expect(buildScallopedSealPath(16, 16, 12, 12, 10)).toBe('');
    expect(buildScallopedSealPath(16, 16, 10, 14, 10)).toBe('');
    expect(buildScallopedSealPath(16, 16, 0, -2, 10)).toBe('');
    expect(buildScallopedSealPath(16, 16, 14, 10, 3)).toBe('');
    expect(buildScallopedSealPath(Number.NaN, 16, 14, 10, 10)).toBe('');
  });
});

describe('posterGeometry — responsive sizing & single-clock animation evaluators', () => {
  it('computes responsive peek-ahead banner dimensions across compact, standard, large, and tablet viewports', () => {
    const compact = computeBannerCardDimensions(320, 11);
    const standard = computeBannerCardDimensions(393, 14);
    const large = computeBannerCardDimensions(430, 16);
    const tablet = computeBannerCardDimensions(768, 16);

    for (const dim of [compact, standard, large, tablet]) {
      expect(dim.cardWidth).toBeGreaterThanOrEqual(252);
      expect(dim.cardWidth).toBeLessThanOrEqual(342);
      expect(dim.cardHeight).toBeGreaterThanOrEqual(135);
      expect(dim.snapStep).toBe(dim.cardWidth + BANNER_CARD_GAP);
      expect(dim.scale).toBeGreaterThan(0.7);
      expect(dim.scale).toBeLessThanOrEqual(1.05);
    }

    const fallback = computeBannerCardDimensions(Number.NaN, Number.NaN);
    expect(fallback.cardWidth).toBe(standard.cardWidth);
    expect(fallback.cardHeight).toBe(standard.cardHeight);
  });

  it('clamps Account One mini-poster width and height-bounded sticker scale on compact phones', () => {
    // 320dp viewport: 5 tabs -> slotWidth ≈ 60.8 -> badge stays <= 52dp
    expect(computeOneBadgeWidth(60.8, 58)).toBe(52);
    // 393dp viewport: 5 tabs -> slotWidth ≈ 75.4 -> badge uses full 58dp target
    expect(computeOneBadgeWidth(75.4, 58)).toBe(58);
    expect(computeOneBadgeWidth(0, 56)).toBe(56);

    // Compact 52x34 badge must scale sticker < 1 so crimson sunburst rays stay visible vertically
    const compactScale = computeOneMiniStickerScale(52, 34);
    expect(compactScale).toBeGreaterThanOrEqual(0.72);
    expect(compactScale).toBeLessThan(0.95);

    // Standard 58x40 badge uses full crisp 1.0 scale
    const standardScale = computeOneMiniStickerScale(58, 40);
    expect(standardScale).toBeCloseTo(1.0, 2);

    // Invalid dimensions fall back cleanly
    expect(computeOneMiniStickerScale(Number.NaN, 0)).toBe(0.85);
  });

  it('evaluates Swiggy Offers single-clock animation with zero drift and seamless wraparound', () => {
    const start = evaluateOffersAnimationFrame(0);
    const almostEnd = evaluateOffersAnimationFrame(0.9999);
    const wrapped = evaluateOffersAnimationFrame(1.5);
    const half = evaluateOffersAnimationFrame(0.5);

    // Seamless modulo-360 wraparound (0deg == 360deg, pulse == 1, shimmer == 0)
    expect(start.rotateDeg).toBe(0);
    expect(almostEnd.rotateDeg).toBe(360);
    expect(start.pulseScale).toBe(1);
    expect(almostEnd.pulseScale).toBe(1);
    expect(start.shimmerOpacity).toBe(0);
    expect(almostEnd.shimmerOpacity).toBe(0);

    // Exact phase periodicity (zero drift)
    expect(wrapped.rotateDeg).toBeCloseTo(half.rotateDeg, 5);
    expect(wrapped.pulseScale).toBeCloseTo(half.pulseScale, 5);
    expect(wrapped.shimmerOpacity).toBeCloseTo(half.shimmerOpacity, 5);

    // Mid-spin peak: rotating smoothly, pulsing up, and shimmering brightly
    const midSpinPhase = 500 / OFFERS_ANIMATION_TIMING.cycleMs;
    const midSpin = evaluateOffersAnimationFrame(midSpinPhase);
    expect(midSpin.rotateDeg).toBeGreaterThan(20);
    expect(midSpin.rotateDeg).toBeLessThan(340);
    expect(midSpin.pulseScale).toBeCloseTo(1.1, 2);
    expect(midSpin.shimmerOpacity).toBeGreaterThan(0.9);

    // Calm rest period: rotation settled at 360, pulse 1, shimmer hidden
    const restPhase = 2200 / OFFERS_ANIMATION_TIMING.cycleMs;
    const rest = evaluateOffersAnimationFrame(restPhase);
    expect(rest.rotateDeg).toBe(360);
    expect(rest.pulseScale).toBe(1);
    expect(rest.shimmerOpacity).toBe(0);
  });

  it('evaluates Account One morph single-clock animation with locked double shimmer and smooth focus blend', () => {
    const cycleMs = ACCOUNT_ONE_MORPH_TIMING.totalCycleMs;

    // Starts on Sutra One poster
    const t0 = evaluateAccountMorphFrame(0, 0);
    const tEnd = evaluateAccountMorphFrame(1, 0);
    expect(t0.oneOpacity).toBe(1);
    expect(t0.accountOpacity).toBe(0);
    expect(t0.shimmerOpacity).toBe(0);
    expect(tEnd.oneOpacity).toBe(t0.oneOpacity);
    expect(tEnd.accountOpacity).toBe(t0.accountOpacity);

    // Sweep 1 (720ms) and Sweep 2 (1920ms) shimmer brightly while poster is fully visible
    const sweep1 = evaluateAccountMorphFrame(720 / cycleMs, 0);
    const sweep2 = evaluateAccountMorphFrame(1920 / cycleMs, 0);
    expect(sweep1.oneOpacity).toBe(1);
    expect(sweep1.shimmerOpacity).toBeGreaterThan(0.85);
    expect(sweep2.oneOpacity).toBe(1);
    expect(sweep2.shimmerOpacity).toBeGreaterThan(0.85);

    // Mid-gap between sweeps (1300ms): shimmer rests at 0
    const gap = evaluateAccountMorphFrame(1300 / cycleMs, 0);
    expect(gap.oneOpacity).toBe(1);
    expect(gap.shimmerOpacity).toBe(0);

    // Account hold (4800ms): clean Account icon, poster hidden, shimmer strictly 0
    const accountHold = evaluateAccountMorphFrame(4800 / cycleMs, 0);
    expect(accountHold.effectiveMorph).toBe(1);
    expect(accountHold.accountOpacity).toBe(1);
    expect(accountHold.oneOpacity).toBe(0);
    expect(accountHold.shimmerOpacity).toBe(0);

    // Focused (focusBlend = 1): settles cleanly on Account icon at EVERY phase with zero shimmer
    for (let step = 0; step <= 20; step += 1) {
      const focusedFrame = evaluateAccountMorphFrame(step / 20, 1);
      expect(focusedFrame.effectiveMorph).toBe(1);
      expect(focusedFrame.accountOpacity).toBe(1);
      expect(focusedFrame.oneOpacity).toBe(0);
      expect(focusedFrame.shimmerOpacity).toBe(0);
    }

    // Mid focus-leave transition (focusBlend = 0.5 at phase = 0): smooth intermediate crossfade
    const midUnfocus = evaluateAccountMorphFrame(0, 0.5);
    expect(midUnfocus.effectiveMorph).toBeCloseTo(0.5, 4);
    expect(midUnfocus.oneOpacity).toBeGreaterThan(0);
    expect(midUnfocus.accountOpacity).toBeGreaterThan(0);
  });

  it('guards worklet animation evaluators against NaN, Infinity, and negative phases without producing NaN styles', () => {
    for (const badPhase of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -0.25]) {
      const offersFrame = evaluateOffersAnimationFrame(badPhase);
      expect(Number.isFinite(offersFrame.rotateDeg)).toBe(true);
      expect(Number.isFinite(offersFrame.pulseScale)).toBe(true);
      expect(Number.isFinite(offersFrame.shimmerNorm)).toBe(true);
      expect(Number.isFinite(offersFrame.shimmerOpacity)).toBe(true);

      const morphFrame = evaluateAccountMorphFrame(badPhase, Number.NaN);
      expect(Number.isFinite(morphFrame.effectiveMorph)).toBe(true);
      expect(Number.isFinite(morphFrame.oneOpacity)).toBe(true);
      expect(Number.isFinite(morphFrame.oneScale)).toBe(true);
      expect(Number.isFinite(morphFrame.oneRotateDeg)).toBe(true);
      expect(Number.isFinite(morphFrame.accountOpacity)).toBe(true);
      expect(Number.isFinite(morphFrame.accountScale)).toBe(true);
      expect(Number.isFinite(morphFrame.shimmerNorm)).toBe(true);
      expect(Number.isFinite(morphFrame.shimmerOpacity)).toBe(true);
    }

    // Positive/negative infinity focusBlend clamps safely to 0..1
    expect(evaluateAccountMorphFrame(0, Number.POSITIVE_INFINITY).effectiveMorph).toBe(0);
    expect(evaluateAccountMorphFrame(0, 2).effectiveMorph).toBe(1);
    expect(evaluateAccountMorphFrame(0, -1).effectiveMorph).toBe(0);
  });

  it('computes aspect-ratio-aware partner logo boxes with balanced optical height and maxWidth clamping', () => {
    // dark_deals cinema footer: PVR (6:1) vs Cinépolis (3.69:1)
    const pvrDark = computePartnerLogoBox(192 / 32, 15, 82);
    const cinepolisDark = computePartnerLogoBox(192 / 52, 15, 82);
    expect(pvrDark.width).toBe(82);
    expect(pvrDark.height).toBeGreaterThanOrEqual(13);
    expect(cinepolisDark.height).toBe(15);
    expect(Math.abs(pvrDark.height - cinepolisDark.height)).toBeLessThanOrEqual(2);

    // rides_lavender travel strip: IndiGo (3.62:1) vs redBus (1.51:1) share identical 12dp optical height
    const indigoRide = computePartnerLogoBox(192 / 53, 12, 44);
    const redbusRide = computePartnerLogoBox(192 / 127, 12, 44);
    expect(indigoRide.height).toBe(12);
    expect(redbusRide.height).toBe(12);
    expect(indigoRide.width).toBeLessThanOrEqual(44);
    expect(redbusRide.width).toBeLessThanOrEqual(44);

    // Degenerate / NaN inputs fall back safely
    const fallback = computePartnerLogoBox(Number.NaN, -5, 0);
    expect(fallback.width).toBeGreaterThanOrEqual(12);
    expect(fallback.height).toBeGreaterThanOrEqual(8);
  });

  it('computes active banner carousel index across phones, negative iOS overscroll, and wide tablets', () => {
    // Standard 393dp phone: 3 banners, snapStep=352
    expect(computeActiveBannerIndex(-18, 352, 3, 1074, 393)).toBe(0);
    expect(computeActiveBannerIndex(0, 352, 3, 1074, 393)).toBe(0);
    expect(computeActiveBannerIndex(352, 352, 3, 1074, 393)).toBe(1);
    expect(computeActiveBannerIndex(681, 352, 3, 1074, 393)).toBe(2);

    // Wide 768dp tablet: 3 banners, contentWidth=1078, maxOffsetX=310 (< 2 * 352)
    // Reaching trailing edge (310 + 768 >= 1078 - 2) must select last banner dot (index 2)
    expect(computeActiveBannerIndex(310, 352, 3, 1078, 768)).toBe(2);

    // Degenerate counts & steps
    expect(computeActiveBannerIndex(500, 352, 0)).toBe(0);
    expect(computeActiveBannerIndex(500, 352, 1)).toBe(0);
    expect(computeActiveBannerIndex(Number.NaN, Number.NaN, 3)).toBe(0);
  });
});

describe('UI guardrails — zero AI-slop ad banners, zero drop shadows, icon-only navbar', () => {
  it('removes all legacy raster AI ad images from media.ts and defines editorial posters for all 4 home sections', () => {
    const mediaSrc = readFileSync(resolve(MOBILE_ROOT, 'src/lib/media.ts'), 'utf8');
    expect(mediaSrc).not.toContain('assets/ads/');
    expect(mediaSrc).toContain("template: 'grocery_pink'");
    expect(mediaSrc).toContain("template: 'sutra_one'");
    expect(mediaSrc).toContain("template: 'insanely_good'");
    expect(mediaSrc).toContain("template: 'minis_mint'");
    expect(mediaSrc).toContain("template: 'food_cream'");
    expect(mediaSrc).toContain("template: 'dark_deals'");
    expect(mediaSrc).toContain("template: 'rides_lavender'");
    expect(mediaSrc).toContain('shopping: [');
    expect(mediaSrc).toContain('food: [');
    expect(mediaSrc).toContain('entertainment: [');
    expect(mediaSrc).toContain('mobility: [');
    expect(mediaSrc).toContain("targetRoute: '/(tabs)/profile'");
  });

  it('loads Rubik display font weights in root layout for poster and One membership typography', () => {
    const rootLayoutSrc = readFileSync(resolve(MOBILE_ROOT, 'app/_layout.tsx'), 'utf8');
    expect(rootLayoutSrc).toContain('@expo-google-fonts/rubik');
    expect(rootLayoutSrc).toContain('Rubik_800ExtraBold');
    expect(rootLayoutSrc).toContain('Rubik_900Black');
  });

  it('enforces zero drop shadows across all new and updated poster & navbar components', () => {
    const filesToCheck = [
      'src/components/EditorialPosterCard.tsx',
      'src/components/HomeAdBannerCarousel.tsx',
      'src/components/SutraOneArtwork.tsx',
      'src/components/NavbarAnimatedIcons.tsx',
      'app/(tabs)/_layout.tsx',
    ];

    for (const relPath of filesToCheck) {
      const content = readFileSync(resolve(MOBILE_ROOT, relPath), 'utf8');
      expect(content, `${relPath} must not use shadowOpacity`).not.toMatch(/shadowOpacity\s*:/);
      expect(content, `${relPath} must not use shadowRadius`).not.toMatch(/shadowRadius\s*:/);
      expect(content, `${relPath} must not use shadowOffset`).not.toMatch(/shadowOffset\s*:/);
      expect(content, `${relPath} must not use boxShadow`).not.toMatch(/boxShadow\s*:/);
      expect(content, `${relPath} must not use textShadow`).not.toMatch(/textShadow/);
      const positiveElevation = content.match(/elevation\s*:\s*[1-9]/);
      expect(positiveElevation, `${relPath} must not set positive elevation`).toBeNull();
    }
  });

  it('drives navbar micro-animations from single shared clocks without fragile withSequence tail holds', () => {
    const navAnimSrc = readFileSync(
      resolve(MOBILE_ROOT, 'src/components/NavbarAnimatedIcons.tsx'),
      'utf8',
    );
    expect(navAnimSrc).toContain('evaluateOffersAnimationFrame');
    expect(navAnimSrc).toContain('evaluateAccountMorphFrame');
    expect(navAnimSrc).toContain('computeOffersShimmerClipSize');
    expect(navAnimSrc).not.toContain('withSequence(');
    expect(navAnimSrc).not.toContain('duration: 1');
  });

  it('renders icon-only bottom navbar with no visible tab text labels and keeps LivingMuseCharacter intact', () => {
    const layoutSrc = readFileSync(resolve(MOBILE_ROOT, 'app/(tabs)/_layout.tsx'), 'utf8');
    expect(layoutSrc).not.toContain('<Reanimated.Text');
    expect(layoutSrc).not.toContain('<Text');
    expect(layoutSrc).not.toContain('tabLabel');
    expect(layoutSrc).toContain('LivingMuseCharacter');
    expect(layoutSrc).toContain('SwiggyOffersAnimatedIcon');
    expect(layoutSrc).toContain('AccountOneMorphButton');
    expect(layoutSrc).toContain('accessibilityLabel');
  });

  it('never passes dependency arrays to Reanimated worklet hooks anywhere in apps/mobile (TypeScript AST guardrail)', () => {
    const REANIMATED_HOOK_MAX_ARGS: Record<string, number> = {
      useAnimatedStyle: 1,
      useAnimatedProps: 1,
      useDerivedValue: 1,
      useAnimatedScrollHandler: 1,
      useAnimatedReaction: 2,
    };

    function walkSourceFiles(dir: string, out: string[] = []): string[] {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name === '.expo' || entry.name === 'android') {
          continue;
        }
        const fullPath = join(dir, entry.name);
        if (entry.isDirectory()) {
          walkSourceFiles(fullPath, out);
        } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.spec.ts')) {
          out.push(fullPath);
        }
      }
      return out;
    }

    const mobileFiles = walkSourceFiles(MOBILE_ROOT);
    const violations: string[] = [];
    let totalUseAnimatedStyleCalls = 0;
    let navAnimStyleCalls = 0;
    let tabLayoutStyleCalls = 0;

    for (const filePath of mobileFiles) {
      const source = readFileSync(filePath, 'utf8');
      if (!source.includes('react-native-reanimated')) continue;
      const sf = ts.createSourceFile(
        filePath,
        source,
        ts.ScriptTarget.Latest,
        true,
        filePath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
      );

      const visit = (node: ts.Node) => {
        if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
          const hookName = node.expression.text;
          const maxArgs = REANIMATED_HOOK_MAX_ARGS[hookName];
          if (maxArgs !== undefined) {
            if (hookName === 'useAnimatedStyle') {
              totalUseAnimatedStyleCalls += 1;
              if (filePath.endsWith('NavbarAnimatedIcons.tsx')) navAnimStyleCalls += 1;
              if (filePath.endsWith('_layout.tsx') && filePath.includes('(tabs)')) {
                tabLayoutStyleCalls += 1;
              }
            }
            if (node.arguments.length > maxArgs) {
              const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
              violations.push(`${filePath}:${line + 1} ${hookName} passed ${node.arguments.length} args`);
            }
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(sf);
    }

    expect(navAnimStyleCalls).toBe(6);
    expect(tabLayoutStyleCalls).toBeGreaterThanOrEqual(3);
    expect(totalUseAnimatedStyleCalls).toBeGreaterThanOrEqual(9);
    expect(violations).toEqual([]);

    const navAnimSrc = readFileSync(
      resolve(MOBILE_ROOT, 'src/components/NavbarAnimatedIcons.tsx'),
      'utf8',
    );
    expect(navAnimSrc).toContain('reduceMotionSV');
    expect(navAnimSrc).toContain('shimmerClipSizeSV');
    expect(navAnimSrc).toContain('badgeWidthSV');
  });

  it('renders partner logos directly on poster surfaces with zero white chip boxes, optical sizing, and surface-matched contrast', () => {
    const posterSrc = readFileSync(
      resolve(MOBILE_ROOT, 'src/components/EditorialPosterCard.tsx'),
      'utf8',
    );
    expect(posterSrc).not.toContain('partnerWhiteChip');
    expect(posterSrc).not.toContain('partnerWhiteChipCompact');
    expect(posterSrc).not.toMatch(/backgroundColor\s*:/);
    expect(posterSrc).not.toContain('logos.slice(0, 2)');
    expect(posterSrc).toContain('computePartnerLogoBox');
    expect(posterSrc).toContain('getPartnerLogoAspectRatio');

    const mediaSrc = readFileSync(resolve(MOBILE_ROOT, 'src/lib/media.ts'), 'utf8');
    // Dark velvet cinema poster keeps gold PVR + Cinépolis (omits dark-text BookMyShow)
    const cinemaDealsMatch = mediaSrc.match(
      /id:\s*'poster-movies-deals'[\s\S]*?partnerLogos:\s*\[([^\]]*)\]/,
    );
    expect(cinemaDealsMatch).not.toBeNull();
    const cinemaLogos = cinemaDealsMatch![1]!;
    expect(cinemaLogos).toContain('BRAND_LOGOS.pvr');
    expect(cinemaLogos).toContain('BRAND_LOGOS.cinepolis');
    expect(cinemaLogos).not.toContain('BRAND_LOGOS.bookmyshow');

    // Light mint cinema poster omits low-contrast pale-gold PVR and uses high-contrast logos
    const cinemaMinisMatch = mediaSrc.match(
      /id:\s*'poster-movies-minis'[\s\S]*?partnerLogos:\s*\[([^\]]*)\]/,
    );
    expect(cinemaMinisMatch).not.toBeNull();
    const minisLogos = cinemaMinisMatch![1]!;
    expect(minisLogos).toContain('BRAND_LOGOS.bookmyshow');
    expect(minisLogos).toContain('BRAND_LOGOS.cinepolis');
    expect(minisLogos).not.toContain('BRAND_LOGOS.pvr');
  });

  it('prevents carousel auto-scroll deadlock on edge flicks and respects reduce motion in HomeAdBannerCarousel & tab bar', () => {
    const carouselSrc = readFileSync(
      resolve(MOBILE_ROOT, 'src/components/HomeAdBannerCarousel.tsx'),
      'utf8',
    );
    expect(carouselSrc).toContain('onMomentumScrollBegin');
    expect(carouselSrc).toContain('computeActiveBannerIndex');
    expect(carouselSrc).toContain('clearDragFallback');
    expect(carouselSrc).not.toContain('setInterval(');

    const layoutSrc = readFileSync(resolve(MOBILE_ROOT, 'app/(tabs)/_layout.tsx'), 'utf8');
    expect(layoutSrc).toContain('useReducedMotion');
    expect(layoutSrc).toContain('cancelAnimation');
  });
});
