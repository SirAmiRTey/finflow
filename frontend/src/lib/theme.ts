/**
 * Calm Wealth Slate central theme constants for ECharts, heatmap buckets,
 * and harmonized qualitative category swatches.
 *
 * Every value is derived from OKLCH ramps mapped to gamut-safe sRGB hexes
 * and verified against WCAG 2.1 (>= 4.5:1 text) and APCA Lc thresholds.
 */

export const THEME_COLORS = {
  fontFamily: "'YekanBakh', 'Inter', system-ui, sans-serif",

  // Surfaces
  bgSunken: '#04070C',
  bgCanvas: '#080E15',
  bgSurface: '#101821',
  bgElevated: '#1A212B',
  bgHover: '#232B35',

  // Borders
  borderSubtle: '#232B35',
  borderDefault: '#303943',
  borderStrong: '#5D6570',
  separator: '#232B35',

  // Text
  textPrimary: '#F5F8FB',
  textSecondary: '#CED5DE',
  textMuted: '#AFB7C1',
  textDisabled: '#717A84',
  textOnAccent: '#F5F8FB',

  // Primary Accent (Calm Trust Cobalt, H=255deg)
  accentSolid: '#1F6ABF',
  accentSolidHover: '#1357A2',
  accentSubtle: '#0C213A',
  accentBorder: '#11437C',
  accentText: '#84B9FC',
  accentMid: '#387CCF',
  accentLight: '#9FC9FE',

  // Semantic Status
  incomeSubtle: '#0E2617',
  incomeBorder: '#1C4F32',
  incomeSolid: '#247C4C',
  incomeText: '#79C795',

  expenseSubtle: '#351616',
  expenseBorder: '#6C2D2F',
  expenseSolid: '#AE3F46',
  expenseText: '#F89C9C',

  warningSubtle: '#2B1E06',
  warningBorder: '#593E09',
  warningSolid: '#8E6308',
  warningText: '#E0B061',

  // Chart-specific semantic tokens
  chart: {
    tooltipBg: '#101821',
    tooltipBorder: '#303943',
    tooltipText: '#F5F8FB',
    axisLine: '#303943',
    splitLine: '#1A212B',
    idealLine: '#717A84',
    actualLine: '#84B9FC',
    actualAreaStart: 'rgba(132, 185, 252, 0.28)',
    actualAreaEnd: 'rgba(132, 185, 252, 0.0)',
    projectedLine: '#F89C9C',
    sankeyIncomeNode: '#79C795',
    sankeyAccountNode: '#387CCF',
    sankeyExpenseNode: '#AE3F46',
  },

  // 4-step Calm Cobalt intensity ramp for JalaliHeatmapChart (all text pairs >= 5.0:1 WCAG AA)
  heatmap: {
    zero: {
      bg: '#04070C',
      border: '#232B35',
      text: '#AFB7C1',
    },
    low: {
      bg: '#0C213A',
      border: '#11437C',
      text: '#9FC9FE',
    },
    moderate: {
      bg: '#0D305A',
      border: '#1357A2',
      text: '#9FC9FE',
    },
    high: {
      bg: '#1357A2',
      border: '#387CCF',
      text: '#F5F8FB',
    },
    peak: {
      bg: '#1F6ABF',
      border: '#84B9FC',
      text: '#F5F8FB',
    },
  },
} as const;

export interface CategorySwatchMeta {
  name: string;
  hex: string;
}

/**
 * 12 harmonized, sRGB-safe, perceptually lightness-matched (OKLCH L ~ 0.77-0.78)
 * qualitative category colors. Every swatch passes >= 8.2:1 WCAG contrast on bgSurface.
 */
export const CATEGORY_SWATCH_META: readonly CategorySwatchMeta[] = [
  { name: 'Cobalt', hex: '#84B7F9' },
  { name: 'Indigo', hex: '#A9ACF9' },
  { name: 'Plum', hex: '#D29EE2' },
  { name: 'Mauve', hex: '#E699C0' },
  { name: 'Terracotta', hex: '#F29894' },
  { name: 'Coral', hex: '#F09C7C' },
  { name: 'Amber', hex: '#E0AE62' },
  { name: 'Olive', hex: '#B9BE6D' },
  { name: 'Sage', hex: '#7FC893' },
  { name: 'Teal', hex: '#60C9BB' },
  { name: 'Cerulean', hex: '#5AC4E1' },
  { name: 'SlateBlue', hex: '#8FBADA' },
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
