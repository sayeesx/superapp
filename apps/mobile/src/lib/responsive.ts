import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';

/**
 * Responsive sizing utilities tuned for Android & iOS phones across 340dp–440dp+
 * viewports so screens never look zoomed-in on compact devices or overstretched on tablets.
 */
export const MAX_FONT_MULTIPLIER = 1.08;

export function useResponsive() {
  const { width, height, fontScale } = useWindowDimensions();

  return useMemo(() => {
    const safeWidth = Math.max(320, width);
    const isTiny = safeWidth <= 355;
    const isCompact = safeWidth <= 375;
    const isLarge = safeWidth >= 428;
    const isTablet = safeWidth >= 600;

    // Clamped spatial scale relative to a 393dp baseline phone
    const scale = Math.min(1.02, Math.max(0.84, safeWidth / 393));
    // Gentle font scale: never inflates past 1.0x, scales down up to 12% on compact phones
    const fontRatio = Math.min(1.0, Math.max(0.88, safeWidth / 393));

    const gutter = isTiny ? 11 : isCompact ? 13 : isLarge ? 16 : 14;
    const contentWidth = Math.min(safeWidth, 560);

    const rs = (px: number) => Math.round(px * scale);
    const rf = (px: number) => Math.round(px * fontRatio * 2) / 2;

    return {
      width: safeWidth,
      height,
      fontScale,
      isTiny,
      isCompact,
      isLarge,
      isTablet,
      scale,
      gutter,
      contentWidth,
      rs,
      rf,
    };
  }, [width, height, fontScale]);
}
