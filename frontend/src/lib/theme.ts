/**
 * Sovereign Obsidian & Warm Brass central theme constants for ECharts,
 * heatmap buckets, and harmonized qualitative category swatches.
 *
 * Every value is sRGB gamut-safe and verified against WCAG 2.1 (>= 4.5:1 text)
 * contrast thresholds on warm charcoal surfaces.
 */

export const THEME_COLORS = {
  fontFamily: "'YekanBakh', 'Inter', system-ui, sans-serif",

  // Surfaces (Warm Obsidian Charcoal)
  bgSunken: '#0B0C0B',
  bgCanvas: '#101210',
  bgSurface: '#171917',
  bgElevated: '#202320',
  bgHover: '#282C28',

  // Borders
  borderSubtle: '#262A26',
  borderDefault: '#323732',
  borderStrong: '#525750',
  separator: '#262A26',

  // Text (Warm Ivory)
  textPrimary: '#F2F0EA',
  textSecondary: '#CFCBC0',
  textMuted: '#A5A196',
  textDisabled: '#868279',
  textOnAccent: '#0B0C0B',

  // Primary Brand Accent (Matte Warm Brass)
  accentSolid: '#C89B4B',
  accentSolidHover: '#B38637',
  accentSubtle: '#2A2213',
  accentBorder: '#4F3D1E',
  accentText: '#E5C483',
  accentMid: '#D4AE62',
  accentLight: '#F2DFB6',

  // Semantic Status (strictly separated from brass)
  incomeSubtle: '#11241A',
  incomeBorder: '#1F4A34',
  incomeSolid: '#2F855A',
  incomeText: '#6BCB97',

  expenseSubtle: '#2C1717',
  expenseBorder: '#5E2C2B',
  expenseSolid: '#AD4845',
  expenseText: '#EC9491',

  warningSubtle: '#2A2112',
  warningBorder: '#57421D',
  warningSolid: '#9A7225',
  warningText: '#E5B965',

  // Chart-specific semantic tokens
  chart: {
    tooltipBg: '#171917',
    tooltipBorder: '#323732',
    tooltipText: '#F2F0EA',
    axisLine: '#323732',
    splitLine: '#202320',
    idealLine: '#868279',
    actualLine: '#E5C483',
    actualAreaStart: 'rgba(229, 196, 131, 0.22)',
    actualAreaEnd: 'rgba(229, 196, 131, 0.0)',
    projectedLine: '#EC9491',
    sankeyIncomeNode: '#6BCB97',
    sankeyAccountNode: '#C89B4B',
    sankeyExpenseNode: '#AD4845',
  },

  // 4-step Warm Brass / Amber-Gold intensity ramp for JalaliHeatmapChart (all text pairs >= 5.96:1 WCAG AA)
  heatmap: {
    zero: {
      bg: '#101210',
      border: '#262A26',
      text: '#A5A196',
    },
    low: {
      bg: '#2A2213',
      border: '#4F3D1E',
      text: '#E5C483',
    },
    moderate: {
      bg: '#42341A',
      border: '#8A672C',
      text: '#F2DFB6',
    },
    high: {
      bg: '#B38637',
      border: '#D4AE62',
      text: '#0B0C0B',
    },
    peak: {
      bg: '#C89B4B',
      border: '#F2DFB6',
      text: '#0B0C0B',
    },
  },
} as const;

export interface CategorySwatchMeta {
  name: string;
  hex: string;
}

/**
 * 12 harmonized, sRGB-safe, perceptually lightness-matched
 * qualitative category colors. Every swatch passes >= 7.0:1 WCAG contrast on bgSurface.
 */
export const CATEGORY_SWATCH_META: readonly CategorySwatchMeta[] = [
  { name: 'Brass', hex: '#E5C483' },
  { name: 'Bronze', hex: '#D4A56A' },
  { name: 'Copper', hex: '#DA9274' },
  { name: 'Coral', hex: '#EC9491' },
  { name: 'Rose', hex: '#E89EB0' },
  { name: 'Mauve', hex: '#CFA0C8' },
  { name: 'Slate', hex: '#A9B2C0' },
  { name: 'Steel', hex: '#8DB3CC' },
  { name: 'Teal', hex: '#6EC4B4' },
  { name: 'Emerald', hex: '#6BCB97' },
  { name: 'Sage', hex: '#9EC486' },
  { name: 'Olive', hex: '#BFC072' },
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
