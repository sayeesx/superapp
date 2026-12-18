import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Path, Polygon, Rect } from 'react-native-svg';
import { getPartnerLogoAspectRatio, type SectionAdBanner } from '../lib/media';
import { computePartnerLogoBox } from '../lib/posterGeometry';
import { SutraOneStickerMark, SutraOneSunburstBg } from './SutraOneArtwork';

/**
 * Crisp geometric Sutra mini-mark (distinct independent brand pin/spark emblem, zero shadows).
 */
function SutraMiniMark({ size = 14, color = '#F95700' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20" fill="none">
      <Path
        d="M10 1.5C6.13 1.5 3 4.63 3 8.5C3 13.15 8.88 18.1 9.52 18.62C9.8 18.85 10.2 18.85 10.48 18.62C11.12 18.1 17 13.15 17 8.5C17 4.63 13.87 1.5 10 1.5Z"
        fill={color}
      />
      <Path
        d="M10 5.3L11.25 7.75L13.7 9L11.25 10.25L10 12.7L8.75 10.25L6.3 9L8.75 7.75L10 5.3Z"
        fill="#FFFFFF"
      />
    </Svg>
  );
}

/**
 * Playful cherry/berry stem accent matching the Insanely Good editorial poster motif.
 */
function BerryAccentSvg({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12.5 12C12.2 8.2 9.6 5.4 6.2 4.2"
        stroke="#15803D"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <Path
        d="M10.4 6.5C12.8 4.4 16 4.2 17.6 5.6C16.2 7.5 13.4 8.2 10.4 6.5Z"
        fill="#16A34A"
      />
      <Circle cx="13" cy="15.4" r="5.6" fill="#E11D48" />
      <Circle cx="11.2" cy="13.5" r="1.4" fill="#FDA4AF" />
    </Svg>
  );
}

/**
 * Flat crisp geometric gold confetti vector layer for dark editorial deal posters (zero blur/shadows).
 */
function GoldConfettiSvg({ width, height }: { width: number; height: number }) {
  return (
    <Svg
      width={width}
      height={height}
      viewBox="0 0 334 182"
      fill="none"
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
    >
      <Rect x="22" y="18" width="7" height="3.2" rx="1" fill="#FBBF24" transform="rotate(-24 22 18)" />
      <Rect x="54" y="34" width="5.5" height="2.8" rx="1" fill="#FDE68A" transform="rotate(32 54 34)" />
      <Rect x="38" y="64" width="6" height="2.8" rx="1" fill="#F59E0B" transform="rotate(-40 38 64)" />
      <Polygon points="86,18 89,22 86,26 83,22" fill="#FCD34D" />
      <Circle cx="106" cy="34" r="2.1" fill="#FB923C" />
      <Circle cx="26" cy="48" r="1.8" fill="#FEF3C7" />

      <Rect x="294" y="20" width="7" height="3.2" rx="1" fill="#FBBF24" transform="rotate(26 294 20)" />
      <Rect x="268" y="38" width="6" height="2.8" rx="1" fill="#FDE68A" transform="rotate(-28 268 38)" />
      <Rect x="298" y="62" width="6" height="2.8" rx="1" fill="#FB923C" transform="rotate(35 298 62)" />
      <Polygon points="244,18 247,22 244,26 241,22" fill="#FCD34D" />
      <Circle cx="228" cy="30" r="2.1" fill="#F59E0B" />
      <Circle cx="312" cy="44" r="1.8" fill="#FEF3C7" />

      <Rect x="16" y="102" width="5" height="2.5" rx="1" fill="#FCD34D" transform="rotate(18 16 102)" />
      <Rect x="308" y="98" width="5" height="2.5" rx="1" fill="#FCD34D" transform="rotate(-22 308 98)" />
    </Svg>
  );
}

/**
 * Pure code-rendered editorial poster card (zero drop shadows, zero overlaid buttons,
 * zero AI-slop stock banners) combining crisp display typography, vector accents,
 * and real isolated transparent product/food cutouts.
 */
export function EditorialPosterCard({
  banner,
  width,
  height,
}: {
  banner: SectionAdBanner;
  width: number;
  height: number;
}) {
  const k = Math.max(0.76, Math.min(1.06, width / 334));

  if (banner.template === 'sutra_one') {
    return (
      <View style={[styles.posterRoot, styles.sutraOneBorder, { width, height }]}>
        <SutraOneSunburstBg width={width} height={height} rayCount={28} centerYRatio={0.44} />
        <View style={[styles.sutraOneInner, { gap: Math.round(7 * k) }]}>
          <SutraOneStickerMark variant="poster" scale={0.94 * k} />
          <View style={styles.taglineStack}>
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              style={[
                styles.sutraOneTagline,
                { fontSize: Math.round(13.5 * k), lineHeight: Math.round(17 * k) },
              ]}
            >
              {banner.headlinePrimary || 'One membership.'}
            </Text>
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              style={[
                styles.sutraOneTagline,
                { fontSize: Math.round(13.5 * k), lineHeight: Math.round(17 * k) },
              ]}
            >
              {banner.headlineSecondary || 'Unlimited convenience.'}
            </Text>
          </View>
        </View>
      </View>
    );
  }

  if (banner.template === 'grocery_pink') {
    const [bag, veg, avocado, fruit, mango] = banner.cutouts || [];
    return (
      <View style={[styles.posterRoot, { width, height, borderColor: 'rgba(110, 15, 71, 0.10)' }]}>
        <LinearGradient
          colors={['#FFF6FB', '#FFE5F2', '#FFD4E9']}
          locations={[0, 0.52, 1]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFill}
        />

        {/* Flanking transparent produce cutouts */}
        {veg && (
          <Image
            source={veg}
            resizeMode="contain"
            style={[
              styles.absCutout,
              {
                width: Math.round(54 * k),
                height: Math.round(54 * k),
                left: Math.round(6 * k),
                bottom: Math.round(24 * k),
                transform: [{ rotate: '-14deg' }],
              },
            ]}
          />
        )}
        {avocado && (
          <Image
            source={avocado}
            resizeMode="contain"
            style={[
              styles.absCutout,
              {
                width: Math.round(48 * k),
                height: Math.round(48 * k),
                left: Math.round(54 * k),
                bottom: Math.round(-6 * k),
                transform: [{ rotate: '12deg' }],
              },
            ]}
          />
        )}
        {fruit && (
          <Image
            source={fruit}
            resizeMode="contain"
            style={[
              styles.absCutout,
              {
                width: Math.round(48 * k),
                height: Math.round(48 * k),
                right: Math.round(8 * k),
                bottom: Math.round(28 * k),
                transform: [{ rotate: '12deg' }],
              },
            ]}
          />
        )}
        {mango && (
          <Image
            source={mango}
            resizeMode="contain"
            style={[
              styles.absCutout,
              {
                width: Math.round(56 * k),
                height: Math.round(48 * k),
                right: Math.round(50 * k),
                bottom: Math.round(-6 * k),
                transform: [{ rotate: '-8deg' }],
              },
            ]}
          />
        )}
        {bag && (
          <Image
            source={bag}
            resizeMode="contain"
            style={[
              styles.absCutout,
              {
                width: Math.round(114 * k),
                height: Math.round(110 * k),
                bottom: Math.round(-20 * k),
                left: Math.round((width - 114 * k) / 2),
              },
            ]}
          />
        )}

        {/* Centered Editorial Typography */}
        <View style={[styles.topCenterCopy, { paddingTop: Math.round(11 * k) }]}>
          <View style={styles.brandInlineRow}>
            <SutraMiniMark size={Math.round(14 * k)} color="#F95700" />
            <View style={styles.brandTwoLine}>
              <Text
                allowFontScaling={false}
                numberOfLines={1}
                style={[styles.brandSuperMini, { fontSize: Math.round(8 * k), color: '#F95700' }]}
              >
                SUTRA
              </Text>
              <Text
                allowFontScaling={false}
                numberOfLines={1}
                style={[
                  styles.brandSubBold,
                  {
                    fontSize: Math.round(12 * k),
                    lineHeight: Math.round(13 * k),
                    color: '#7A104B',
                  },
                ]}
              >
                {banner.brandSub || 'instamart'}
              </Text>
            </View>
          </View>

          <Text
            allowFontScaling={false}
            numberOfLines={1}
            style={[
              styles.groceryHeadline,
              {
                fontSize: Math.round(31 * k),
                lineHeight: Math.round(33 * k),
                marginTop: Math.round(2 * k),
              },
            ]}
          >
            {banner.headlinePrimary || 'GROCERY'}
          </Text>

          <Text
            allowFontScaling={false}
            numberOfLines={1}
            style={[
              styles.grocerySub,
              { fontSize: Math.round(12.5 * k), lineHeight: Math.round(16 * k) },
            ]}
          >
            {banner.subtitlePrefix || 'delivery in '}
            <Text style={styles.grocerySubStrong}>{banner.subtitleHighlight || '8 minutes.'}</Text>
          </Text>
        </View>
      </View>
    );
  }

  if (banner.template === 'insanely_good') {
    const [bag, milk, fruit] = banner.cutouts || [];
    return (
      <View style={[styles.posterRoot, { width, height, borderColor: 'rgba(15, 118, 110, 0.10)' }]}>
        <LinearGradient
          colors={['#B4F2F3', '#DDFBFB', '#FFFFFF']}
          locations={[0, 0.54, 1]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />

        {/* Left brimming grocery cutout spread */}
        {milk && (
          <Image
            source={milk}
            resizeMode="contain"
            style={[
              styles.absCutout,
              {
                width: Math.round(42 * k),
                height: Math.round(80 * k),
                left: Math.round(6 * k),
                bottom: Math.round(20 * k),
                transform: [{ rotate: '-9deg' }],
              },
            ]}
          />
        )}
        {bag && (
          <Image
            source={bag}
            resizeMode="contain"
            style={[
              styles.absCutout,
              {
                width: Math.round(124 * k),
                height: Math.round(142 * k),
                left: Math.round(16 * k),
                bottom: Math.round(-16 * k),
              },
            ]}
          />
        )}
        {fruit && (
          <Image
            source={fruit}
            resizeMode="contain"
            style={[
              styles.absCutout,
              {
                width: Math.round(42 * k),
                height: Math.round(42 * k),
                left: Math.round(108 * k),
                bottom: Math.round(-4 * k),
              },
            ]}
          />
        )}

        {/* Right expressive berry-magenta editorial stack */}
        <View
          style={[
            styles.splitRightCol,
            {
              paddingLeft: Math.round(width * 0.46),
              paddingRight: Math.round(14 * k),
            },
          ]}
        >
          <View style={{ marginBottom: Math.round(-4 * k), marginLeft: Math.round(-2 * k) }}>
            <BerryAccentSvg size={Math.round(18 * k)} />
          </View>
          <Text
            allowFontScaling={false}
            numberOfLines={1}
            style={[
              styles.insanelyWord,
              { fontSize: Math.round(27 * k), lineHeight: Math.round(28.5 * k) },
            ]}
          >
            {banner.headlinePrimary || 'insanely'}
          </Text>
          <View style={styles.goodByRow}>
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              style={[
                styles.insanelyWord,
                { fontSize: Math.round(27 * k), lineHeight: Math.round(28.5 * k) },
              ]}
            >
              {banner.headlineSecondary || 'good'}
            </Text>
            <View style={styles.bySutraStack}>
              <Text
                allowFontScaling={false}
                numberOfLines={1}
                style={[
                  styles.byMini,
                  { fontSize: Math.round(7.5 * k), lineHeight: Math.round(9.5 * k) },
                ]}
              >
                by
              </Text>
              <Text
                allowFontScaling={false}
                numberOfLines={1}
                style={[
                  styles.byBrand,
                  { fontSize: Math.round(8.5 * k), lineHeight: Math.round(10.5 * k) },
                ]}
              >
                SUTRA
              </Text>
            </View>
          </View>
          <Text
            allowFontScaling={false}
            numberOfLines={2}
            style={[
              styles.insanelySub,
              {
                fontSize: Math.round(11.5 * k),
                lineHeight: Math.round(15 * k),
                marginTop: Math.round(6 * k),
              },
            ]}
          >
            {banner.subtitlePrefix || 'for Insanely Good groceries!'}
          </Text>
        </View>
      </View>
    );
  }

  if (banner.template === 'minis_mint') {
    const cutouts = banner.cutouts || [];
    const logos = banner.partnerLogos || [];
    return (
      <View style={[styles.posterRoot, { width, height, borderColor: 'rgba(13, 141, 92, 0.12)' }]}>
        <LinearGradient
          colors={['#FFFFFF', '#F5FDE8', '#C0F5D1']}
          locations={[0, 0.5, 1]}
          start={{ x: 0.05, y: 0.1 }}
          end={{ x: 0.95, y: 0.95 }}
          style={StyleSheet.absoluteFill}
        />

        <View
          style={[
            styles.splitRow,
            {
              paddingHorizontal: Math.round(18 * k),
              gap: Math.round(8 * k),
            },
          ]}
        >
          <View style={styles.minisLeftCol}>
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              style={[
                styles.minisWord,
                { fontSize: Math.round(35 * k), lineHeight: Math.round(37 * k) },
              ]}
            >
              {banner.headlinePrimary || 'minis'}
            </Text>
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              style={[
                styles.minisEyebrow,
                { fontSize: Math.round(10.5 * k), letterSpacing: 1.6 * k },
              ]}
            >
              {banner.brandSub || 'ON SUTRA'}
            </Text>
            <Text
              allowFontScaling={false}
              numberOfLines={2}
              style={[
                styles.minisSub,
                {
                  fontSize: Math.round(12 * k),
                  lineHeight: Math.round(16 * k),
                  marginTop: Math.round(7 * k),
                },
              ]}
            >
              {banner.subtitlePrefix || 'Explore homegrown brands'}
            </Text>
          </View>

          <View style={styles.minisRightArt}>
            {cutouts.length >= 3 ? (
              <View style={[styles.cutoutCluster, { width: Math.round(120 * k), height: Math.round(124 * k) }]}>
                <Image
                  source={cutouts[2]!}
                  resizeMode="contain"
                  style={[
                    styles.absCutout,
                    {
                      width: Math.round(62 * k),
                      height: Math.round(74 * k),
                      right: Math.round(0 * k),
                      top: Math.round(10 * k),
                      transform: [{ rotate: '12deg' }],
                    },
                  ]}
                />
                <Image
                  source={cutouts[0]!}
                  resizeMode="contain"
                  style={[
                    styles.absCutout,
                    {
                      width: Math.round(68 * k),
                      height: Math.round(76 * k),
                      left: Math.round(14 * k),
                      top: Math.round(18 * k),
                    },
                  ]}
                />
                <Image
                  source={cutouts[1]!}
                  resizeMode="contain"
                  style={[
                    styles.absCutout,
                    {
                      width: Math.round(52 * k),
                      height: Math.round(52 * k),
                      left: Math.round(0 * k),
                      bottom: Math.round(6 * k),
                      transform: [{ rotate: '-10deg' }],
                    },
                  ]}
                />
              </View>
            ) : (
              <View style={styles.singleArtStack}>
                {cutouts[0] && (
                  <Image
                    source={cutouts[0]}
                    resizeMode="contain"
                    style={{ width: Math.round(92 * k), height: Math.round(86 * k) }}
                  />
                )}
                {logos.length > 0 && (
                  <View style={[styles.partnerLogoRow, { gap: Math.round(8 * k) }]}>
                    {logos.map((logo, idx) => {
                      const box = computePartnerLogoBox(
                        getPartnerLogoAspectRatio(logo),
                        13.5 * k,
                        52 * k,
                      );
                      return (
                        <Image
                          key={`ml-${idx}`}
                          source={logo}
                          resizeMode="contain"
                          style={box}
                        />
                      );
                    })}
                  </View>
                )}
              </View>
            )}
          </View>
        </View>
      </View>
    );
  }

  if (banner.template === 'food_cream') {
    const plates = banner.cutouts || [];
    return (
      <View style={[styles.posterRoot, { width, height, borderColor: 'rgba(249, 87, 0, 0.12)' }]}>
        <LinearGradient
          colors={['#FFFBF7', '#FFF5EC', '#FFEBD8']}
          locations={[0, 0.55, 1]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFill}
        />

        {/* Editorial Top Typography */}
        <View style={[styles.topCenterCopy, { paddingTop: Math.round(10 * k) }]}>
          <View style={styles.brandInlineRow}>
            <SutraMiniMark size={Math.round(13 * k)} color="#F95700" />
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              style={[
                styles.foodBrandWord,
                { fontSize: Math.round(10.5 * k), letterSpacing: 1.4 * k },
              ]}
            >
              SUTRA
            </Text>
          </View>

          <Text
            allowFontScaling={false}
            numberOfLines={1}
            style={[
              styles.foodHeroOrange,
              {
                fontSize: Math.round(31 * k),
                lineHeight: Math.round(32 * k),
                marginTop: Math.round(2 * k),
              },
            ]}
          >
            {banner.headlinePrimary || 'FOOD'}
          </Text>
          <Text
            allowFontScaling={false}
            numberOfLines={1}
            style={[
              styles.foodHeroDark,
              {
                fontSize: Math.round(23 * k),
                lineHeight: Math.round(25 * k),
              },
            ]}
          >
            {banner.headlineSecondary || 'DELIVERY'}
          </Text>

          <Text
            allowFontScaling={false}
            numberOfLines={1}
            style={[
              styles.foodSub,
              {
                fontSize: Math.round(11.5 * k),
                lineHeight: Math.round(15 * k),
                marginTop: Math.round(2 * k),
              },
            ]}
          >
            {banner.subtitlePrefix || 'from '}
            <Text style={styles.foodSubHighlight}>{banner.subtitleHighlight || '3,000+'}</Text>
            {banner.subtitleSuffix || ' local kitchens.'}
          </Text>
        </View>

        {/* Bottom food plates spread peeking upward along the card edge */}
        <View style={[styles.foodPlatesSpread, { bottom: Math.round(-24 * k) }]}>
          {plates.map((plate, idx) => {
            const isCenter = idx === Math.floor(plates.length / 2);
            const sz = Math.round((isCenter ? 84 : idx === 1 || idx === 3 ? 74 : 66) * k);
            const liftY = isCenter ? -6 * k : idx === 1 || idx === 3 ? -2 * k : 4 * k;
            return (
              <Image
                key={`fp-${idx}`}
                source={plate}
                resizeMode="contain"
                style={{
                  width: sz,
                  height: sz,
                  marginHorizontal: Math.round(-6 * k),
                  transform: [{ translateY: liftY }],
                }}
              />
            );
          })}
        </View>
      </View>
    );
  }

  if (banner.template === 'dark_deals') {
    const isVelvet = banner.tone === 'velvet';
    const gradColors: readonly [string, string, string] = isVelvet
      ? ['#4C0C2A', '#2D0618', '#17030D']
      : ['#4C1F10', '#2E1107', '#1B0803'];
    const headlineColor = isVelvet ? '#FF7EA1' : '#FF8672';
    const cutouts = banner.cutouts || [];
    const logos = banner.partnerLogos || [];

    return (
      <View
        style={[
          styles.posterRoot,
          {
            width,
            height,
            borderColor: isVelvet ? 'rgba(255, 190, 215, 0.24)' : 'rgba(253, 216, 172, 0.22)',
          },
        ]}
      >
        <LinearGradient
          colors={gradColors}
          locations={[0, 0.55, 1]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <GoldConfettiSvg width={width} height={height} />

        <View style={[styles.topCenterCopy, { paddingTop: Math.round(12 * k) }]}>
          <View style={styles.brandInlineRow}>
            <SutraMiniMark size={Math.round(12 * k)} color="#FFFFFF" />
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              style={[styles.darkBrandText, { fontSize: Math.round(10.5 * k) }]}
            >
              SUTRA{' '}
              <Text style={styles.darkBrandAccent}>{banner.brandSub || 'dineout'}</Text>
            </Text>
          </View>

          <Text
            allowFontScaling={false}
            numberOfLines={1}
            style={[
              styles.darkHeadline,
              {
                color: headlineColor,
                fontSize: Math.round(24 * k),
                lineHeight: Math.round(27 * k),
                marginTop: Math.round(4 * k),
              },
            ]}
          >
            {banner.headlinePrimary || 'DINEOUT DEALS'}
          </Text>

          <Text
            allowFontScaling={false}
            numberOfLines={1}
            style={[
              styles.darkSub,
              {
                fontSize: Math.round(12.5 * k),
                lineHeight: Math.round(16 * k),
                marginTop: Math.round(1 * k),
              },
            ]}
          >
            {banner.subtitlePrefix || 'with flat discounts'}
          </Text>
        </View>

        {logos.length > 0 ? (
          <View style={[styles.darkCinemaFooter, { bottom: Math.round(12 * k) }]}>
            {cutouts[0] && (
              <Image
                source={cutouts[0]}
                resizeMode="contain"
                style={{ width: Math.round(58 * k), height: Math.round(56 * k) }}
              />
            )}
            <View style={[styles.partnerLogoRow, { gap: Math.round(12 * k) }]}>
              {logos.map((logo, idx) => {
                const box = computePartnerLogoBox(
                  getPartnerLogoAspectRatio(logo),
                  15 * k,
                  82 * k,
                );
                return (
                  <Image
                    key={`dl-${idx}`}
                    source={logo}
                    resizeMode="contain"
                    style={box}
                  />
                );
              })}
            </View>
          </View>
        ) : (
          <View style={[styles.darkPlatesFooter, { bottom: Math.round(-22 * k) }]}>
            {cutouts.map((plate, idx) => {
              const isMid = idx === Math.floor(cutouts.length / 2);
              const sz = Math.round((isMid ? 94 : 78) * k);
              return (
                <Image
                  key={`dp-${idx}`}
                  source={plate}
                  resizeMode="contain"
                  style={{
                    width: sz,
                    height: sz,
                    marginHorizontal: Math.round(1 * k),
                    transform: [{ translateY: isMid ? -6 * k : 4 * k }],
                  }}
                />
              );
            })}
          </View>
        )}
      </View>
    );
  }

  // Default / 'rides_lavender' (and 'sky' travel variant)
  const isSky = banner.tone === 'sky';
  const gradColors: readonly [string, string, string] = isSky
    ? ['#F4FBFF', '#E2F3FF', '#CAE8FF']
    : ['#FAF9FF', '#ECE8FF', '#DDD7FF'];
  const accentColor = isSky ? '#0369A1' : '#5046E5';
  const subColor = isSky ? '#0C4A6E' : '#1E1B4B';
  const cutouts = banner.cutouts || [];
  const logos = banner.partnerLogos || [];

  return (
    <View
      style={[
        styles.posterRoot,
        {
          width,
          height,
          borderColor: isSky ? 'rgba(3, 105, 161, 0.12)' : 'rgba(80, 70, 229, 0.12)',
        },
      ]}
    >
      <LinearGradient
        colors={gradColors}
        locations={[0, 0.52, 1]}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      <View style={[styles.splitRow, { paddingHorizontal: Math.round(16 * k) }]}>
        <View style={styles.ridesLeftCol}>
          <Text
            allowFontScaling={false}
            numberOfLines={1}
            style={[
              styles.ridesHeadline,
              {
                color: accentColor,
                fontSize: Math.round(24.5 * k),
                lineHeight: Math.round(26 * k),
              },
            ]}
          >
            {banner.headlinePrimary || 'PICK UP'}
          </Text>
          {banner.headlineSecondary ? (
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              style={[
                styles.ridesHeadline,
                {
                  color: accentColor,
                  fontSize: Math.round(24.5 * k),
                  lineHeight: Math.round(26 * k),
                },
              ]}
            >
              {banner.headlineSecondary}
            </Text>
          ) : null}

          <Text
            allowFontScaling={false}
            numberOfLines={2}
            style={[
              styles.ridesSub,
              {
                color: subColor,
                fontSize: Math.round(11.5 * k),
                lineHeight: Math.round(14.5 * k),
                marginTop: Math.round(4 * k),
              },
            ]}
          >
            {banner.subtitlePrefix || 'Zero surge • 3 min pickup'}
          </Text>

          <View style={[styles.ridesBrandStrip, { marginTop: Math.round(9 * k) }]}>
            <SutraMiniMark size={Math.round(13 * k)} color="#F95700" />
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              style={[styles.ridesBrandText, { color: accentColor, fontSize: Math.round(11 * k) }]}
            >
              {banner.brandSub || 'rides'}
            </Text>
            {logos.map((logo, idx) => {
              const box = computePartnerLogoBox(
                getPartnerLogoAspectRatio(logo),
                12 * k,
                44 * k,
              );
              return (
                <Image
                  key={`rl-${idx}`}
                  source={logo}
                  resizeMode="contain"
                  style={box}
                />
              );
            })}
          </View>
        </View>

        <View style={[styles.ridesRightArt, { width: Math.round(130 * k), height: Math.round(146 * k) }]}>
          {cutouts[1] && (
            <Image
              source={cutouts[1]}
              resizeMode="contain"
              style={[
                styles.absCutout,
                {
                  width: Math.round(80 * k),
                  height: Math.round(68 * k),
                  right: Math.round(0 * k),
                  top: Math.round(12 * k),
                },
              ]}
            />
          )}
          {cutouts[0] && (
            <Image
              source={cutouts[0]}
              resizeMode="contain"
              style={[
                styles.absCutout,
                {
                  width: Math.round(112 * k),
                  height: Math.round(82 * k),
                  left: Math.round(-2 * k),
                  bottom: Math.round(12 * k),
                },
              ]}
            />
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  posterRoot: {
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.08)',
    position: 'relative',
  },
  sutraOneBorder: {
    borderWidth: 1.5,
    borderColor: 'rgba(255, 246, 238, 0.85)',
  },
  sutraOneInner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  taglineStack: {
    alignItems: 'center',
  },
  sutraOneTagline: {
    color: '#FCE4C2',
    fontFamily: 'Manrope_700Bold',
    textAlign: 'center',
    letterSpacing: -0.1,
    includeFontPadding: false,
  },

  absCutout: {
    position: 'absolute',
  },
  topCenterCopy: {
    alignItems: 'center',
    zIndex: 2,
    paddingHorizontal: 12,
  },
  brandInlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  brandTwoLine: {
    alignItems: 'flex-start',
  },
  brandSuperMini: {
    fontFamily: 'Rubik_800ExtraBold',
    letterSpacing: 1,
    includeFontPadding: false,
  },
  brandSubBold: {
    fontFamily: 'Rubik_800ExtraBold',
    letterSpacing: -0.3,
    includeFontPadding: false,
  },
  groceryHeadline: {
    fontFamily: 'Rubik_900Black',
    color: '#6E0F47',
    letterSpacing: -0.7,
    includeFontPadding: false,
  },
  grocerySub: {
    fontFamily: 'Manrope_600SemiBold',
    color: '#4A0E32',
    includeFontPadding: false,
  },
  grocerySubStrong: {
    fontFamily: 'Manrope_800ExtraBold',
    color: '#4A0E32',
  },

  splitRightCol: {
    flex: 1,
    justifyContent: 'center',
    zIndex: 2,
  },
  insanelyWord: {
    fontFamily: 'Rubik_900Black',
    color: '#D81B60',
    letterSpacing: -0.8,
    includeFontPadding: false,
  },
  goodByRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bySutraStack: {
    justifyContent: 'center',
  },
  byMini: {
    fontFamily: 'Manrope_700Bold',
    color: '#E11D48',
    includeFontPadding: false,
  },
  byBrand: {
    fontFamily: 'Rubik_800ExtraBold',
    color: '#E11D48',
    letterSpacing: 0.6,
    includeFontPadding: false,
  },
  insanelySub: {
    fontFamily: 'Manrope_700Bold',
    color: '#1E293B',
    includeFontPadding: false,
  },

  splitRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 2,
  },
  minisLeftCol: {
    flex: 1,
    justifyContent: 'center',
  },
  minisWord: {
    fontFamily: 'Rubik_900Black',
    color: '#258851',
    letterSpacing: -1.1,
    includeFontPadding: false,
  },
  minisEyebrow: {
    fontFamily: 'Rubik_800ExtraBold',
    color: '#F95700',
    marginTop: 1,
    includeFontPadding: false,
  },
  minisSub: {
    fontFamily: 'Manrope_700Bold',
    color: '#1E293B',
    includeFontPadding: false,
  },
  minisRightArt: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  cutoutCluster: {
    position: 'relative',
  },
  singleArtStack: {
    alignItems: 'center',
    gap: 6,
  },

  foodBrandWord: {
    fontFamily: 'Rubik_800ExtraBold',
    color: '#F95700',
    includeFontPadding: false,
  },
  foodHeroOrange: {
    fontFamily: 'Rubik_900Black',
    color: '#F95700',
    letterSpacing: -0.8,
    includeFontPadding: false,
  },
  foodHeroDark: {
    fontFamily: 'Rubik_900Black',
    color: '#1D1E22',
    letterSpacing: -0.5,
    includeFontPadding: false,
  },
  foodSub: {
    fontFamily: 'Manrope_600SemiBold',
    color: '#374151',
    includeFontPadding: false,
  },
  foodSubHighlight: {
    fontFamily: 'Manrope_800ExtraBold',
    color: '#EA580C',
  },
  foodPlatesSpread: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    zIndex: 1,
  },

  darkBrandText: {
    fontFamily: 'Rubik_800ExtraBold',
    color: '#FFFFFF',
    letterSpacing: 0.7,
    includeFontPadding: false,
  },
  darkBrandAccent: {
    fontFamily: 'Rubik_700Bold',
    color: '#FDE68A',
    letterSpacing: 0,
  },
  darkHeadline: {
    fontFamily: 'Rubik_900Black',
    letterSpacing: -0.4,
    includeFontPadding: false,
  },
  darkSub: {
    fontFamily: 'Manrope_700Bold',
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  darkCinemaFooter: {
    position: 'absolute',
    left: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    zIndex: 2,
  },
  darkPlatesFooter: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    zIndex: 1,
  },
  partnerLogoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  ridesLeftCol: {
    flex: 1,
    justifyContent: 'center',
    paddingRight: 4,
  },
  ridesHeadline: {
    fontFamily: 'Rubik_900Black',
    letterSpacing: -0.6,
    includeFontPadding: false,
  },
  ridesSub: {
    fontFamily: 'Manrope_700Bold',
    includeFontPadding: false,
  },
  ridesBrandStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexWrap: 'nowrap',
  },
  ridesBrandText: {
    fontFamily: 'Rubik_800ExtraBold',
    letterSpacing: -0.2,
    includeFontPadding: false,
  },
  ridesRightArt: {
    position: 'relative',
  },
});
