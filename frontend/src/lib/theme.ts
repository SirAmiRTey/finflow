/**
 * Linear Minimal Graphite central theme constants for ECharts, heatmap buckets,
 * and harmonized qualitative category swatches.
 *
 * Every value is derived from OKLCH ramps mapped to gamut-safe sRGB hexes
 * and verified against WCAG 2.1 (>= 4.5:1 text) and APCA Lc thresholds.
 */

export const THEME_COLORS = {
  fontFamily: "'YekanBakh', 'Inter', system-ui, sans-serif",

  // Surfaces
  bgSunken: '#08090B',
  bgCanvas: '#0E0F12',
  bgSurface: '#16171C',
  bgElevated: '#1F2028',
  bgHover: '#262832',

  // Borders
  borderSubtle: '#2B2D37',
  borderDefault: '#383B47',
  borderStrong: '#626572',
  separator: '#2B2D37',

  // Text
  textPrimary: '#F4F5F7',
  textSecondary: '#CCD0D9',
  textMuted: '#A9AEBA',
  textDisabled: '#7C8190',
  textOnAccent: '#F7F8FA',

  // Primary Accent (Linear Indigo)
  accentSolid: '#5B66CE',
  accentSolidHover: '#4C57BE',
  accentSubtle: '#222544',
  accentBorder: '#383E73',
  accentText: '#ADB6FF',
  accentMid: '#717CE0',
  accentLight: '#C5CCFF',

  // Semantic Status
  incomeSubtle: '#11291D',
  incomeBorder: '#1D4B34',
  incomeSolid: '#268051',
  incomeText: '#6ED39D',

  expenseSubtle: '#371A1D',
  expenseBorder: '#6D2F35',
  expenseSolid: '#BD464F',
  expenseText: '#FF9CA1',

  warningSubtle: '#302611',
  warningBorder: '#5D481A',
  warningSolid: '#906A14',
  warningText: '#E8BF62',

  // Chart-specific semantic tokens
  chart: {
    tooltipBg: '#16171C',
    tooltipBorder: '#383B47',
    tooltipText: '#F4F5F7',
    axisLine: '#383B47',
    splitLine: '#1F2028',
    idealLine: '#7C8190',
    actualLine: '#ADB6FF',
    actualAreaStart: 'rgba(173, 182, 255, 0.24)',
    actualAreaEnd: 'rgba(173, 182, 255, 0.0)',
    projectedLine: '#FF9CA1',
    sankeyIncomeNode: '#6ED39D',
    sankeyAccountNode: '#717CE0',
    sankeyExpenseNode: '#BD464F',
  },

  // 4-step Linear Indigo intensity ramp for JalaliHeatmapChart (all text pairs >= 4.66:1 WCAG AA)
  heatmap: {
    zero: {
      bg: '#0E0F12',
      border: '#2B2D37',
      text: '#A9AEBA',
    },
    low: {
      bg: '#222544',
      border: '#383E73',
      text: '#C5CCFF',
    },
    moderate: {
      bg: '#2E3361',
      border: '#4C57BE',
      text: '#D5DAFF',
    },
    high: {
      bg: '#4C57BE',
      border: '#717CE0',
      text: '#F7F8FA',
    },
    peak: {
      bg: '#5B66CE',
      border: '#ADB6FF',
      text: '#F7F8FA',
    },
  },
} as const;

export interface CategorySwatchMeta {
  name: string;
  hex: string;
}

/**
 * 12 harmonized, sRGB-safe, perceptually lightness-matched
 * qualitative category colors. Every swatch passes >= 8.5:1 WCAG contrast on bgSurface.
 */
export const CATEGORY_SWATCH_META: readonly CategorySwatchMeta[] = [
  { name: 'Indigo', hex: '#ADB6FF' },
  { name: 'Cobalt', hex: '#87B8FF' },
  { name: 'Sky', hex: '#6BC5E8' },
  { name: 'Teal', hex: '#62CCB8' },
  { name: 'Mint', hex: '#6ED39D' },
  { name: 'Olive', hex: '#B8C26E' },
  { name: 'Amber', hex: '#E8BF62' },
  { name: 'Coral', hex: '#F5A17D' },
  { name: 'Rose', hex: '#FF9CA1' },
  { name: 'Mauve', hex: '#EB9BC4' },
  { name: 'Plum', hex: '#D2A2EA' },
  { name: 'Lavender', hex: '#B8ADFA' },
] as const;

export const CATEGORY_SWATCHES: readonly string[] = CATEGORY_SWATCH_META.map((s) => s.hex);

/**
 * Returns a deterministic fallback swatch hex from CATEGORY_SWATCHES when a
 * category color is missing or empty.
 */
export function getCategoryFallbackColor(seed?: string | null): string {
  if (!seed || !seed.trim()) {
    return THEME_COLORS.accentText;
  }
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return CATEGORY_SWATCHES[hash % CATEGORY_SWATCHES.length];
}

function parseHexRgb(hex?: string | null): [number, number, number] | null {
  if (!hex) return null;
  const cleaned = hex.trim().replace(/^#/, '');
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    if ([r, g, b].some(Number.isNaN)) return null;
    return [r, g, b];
  }
  if (cleaned.length === 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    if ([r, g, b].some(Number.isNaN)) return null;
    return [r, g, b];
  }
  return null;
}

/**
 * Converts a category hex color into a calm translucent surface tint (`rgba(...)`).
 */
export function formatCategoryTint(hex?: string | null, alpha = 0.14): string {
  const rgb = parseHexRgb(hex) ?? parseHexRgb(THEME_COLORS.accentText)!;
  const clampedAlpha = Math.min(1, Math.max(0, alpha));
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${clampedAlpha})`;
}
