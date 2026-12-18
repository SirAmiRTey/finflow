import React from 'react';
import { CategoryIcon } from './CategoryIcon';
import { Language } from '../lib/i18n';
import {
  CATEGORY_SWATCHES,
  THEME_COLORS,
  formatCategoryTint,
  getCategoryFallbackColor,
} from '../lib/theme';

export interface CategoryBadgeProps {
  name: string;
  categoryName?: string | null;
  icon?: string | null;
  color?: string | null;
  subtitle?: string | null;
  size?: 'sm' | 'md';
  lang?: Language;
  className?: string;
}

const SWATCH_SET = new Set<string>(CATEGORY_SWATCHES.map((s) => s.toUpperCase()));

function parseHexRgb(hex: string): [number, number, number] | null {
  const cleaned = hex.trim().replace(/^#/, '');
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    return [r, g, b].some(Number.isNaN) ? null : [r, g, b];
  }
  if (cleaned.length === 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    return [r, g, b].some(Number.isNaN) ? null : [r, g, b];
  }
  return null;
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * Ensures even legacy vibrant or dark DB hexes render with calm contrast
 * on dark slate surfaces without neon glare or unreadable dark strokes.
 */
export function resolveCalmCategoryHex(color?: string | null, seed?: string | null): string {
  const raw = (color || '').trim();
  if (!raw) return getCategoryFallbackColor(seed);
  if (SWATCH_SET.has(raw.toUpperCase())) return raw;

  const rgb = parseHexRgb(raw);
  if (!rgb) return getCategoryFallbackColor(seed);

  // Mix 45% toward primary graphite text (#F4F5F7) so vibrant or dark legacy hexes
  // stay harmonious and pass WCAG contrast on dark elevated surfaces.
  const target = parseHexRgb(THEME_COLORS.textPrimary) ?? [244, 245, 247];
  const lum = relativeLuminance(rgb);
  const weight = lum < 0.32 ? 0.52 : 0.38;
  const r = Math.round(rgb[0] * (1 - weight) + target[0] * weight);
  const g = Math.round(rgb[1] * (1 - weight) + target[1] * weight);
  const b = Math.round(rgb[2] * (1 - weight) + target[2] * weight);
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export const CategoryBadge: React.FC<CategoryBadgeProps> = ({
  name,
  categoryName,
  icon,
  color,
  subtitle,
  size = 'sm',
  lang,
  className = '',
}) => {
  const calmHex = resolveCalmCategoryHex(color, categoryName ?? name);
  const boxSize = size === 'md' ? 'w-9 h-9 rounded-xl' : 'w-7 h-7 rounded-lg';
  const iconSize = size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  const titleClass = size === 'md' ? 'text-sm font-semibold' : 'text-xs font-medium';

  return (
    <div
      dir={lang ? (lang === 'fa' ? 'rtl' : 'ltr') : undefined}
      className={`inline-flex items-center gap-2.5 min-w-0 max-w-full ${className}`}
    >
      <span
        aria-hidden="true"
        className={`${boxSize} bg-elevated border flex items-center justify-center shrink-0`}
        style={{
          backgroundColor: formatCategoryTint(calmHex, 0.14),
          borderColor: formatCategoryTint(calmHex, 0.26),
          color: calmHex,
        }}
      >
        <CategoryIcon icon={icon} name={categoryName ?? name} className={iconSize} />
      </span>

      <span className="min-w-0 flex-1 flex flex-col">
        <span dir="auto" className={`${titleClass} text-primary truncate leading-snug`}>
          {name}
        </span>
        {subtitle ? (
          <span dir="auto" className="text-[11px] text-muted truncate leading-tight">
            {subtitle}
          </span>
        ) : null}
      </span>
    </div>
  );
};
