import React from 'react';
import { CategoryIcon } from './CategoryIcon';
import { resolveCalmCategoryHex } from './CategoryBadge';
import { formatCategoryTint } from '../lib/theme';

export interface CategoryTileProps {
  name: string;
  icon?: string | null;
  color?: string | null;
  selected?: boolean;
  onClick: () => void;
  badgeText?: string;
  className?: string;
}

export const CategoryTile: React.FC<CategoryTileProps> = ({
  name,
  icon,
  color,
  selected = false,
  onClick,
  badgeText,
  className = '',
}) => {
  const calmHex = resolveCalmCategoryHex(color, name);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`relative p-2.5 min-h-[68px] rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
        selected
          ? 'border-accent-solid bg-accent-subtle text-primary shadow-sm'
          : 'border-subtle bg-sunken/70 text-secondary hover:bg-hover hover:border-default hover:text-primary'
      } ${className}`}
    >
      {badgeText ? (
        <span className="absolute top-1 end-1.5 text-[9px] font-medium text-accent-text leading-none">
          {badgeText}
        </span>
      ) : null}

      <span
        aria-hidden="true"
        className="w-7 h-7 rounded-lg border flex items-center justify-center shrink-0"
        style={{
          backgroundColor: formatCategoryTint(calmHex, selected ? 0.2 : 0.14),
          borderColor: formatCategoryTint(calmHex, selected ? 0.38 : 0.24),
          color: calmHex,
        }}
      >
        <CategoryIcon icon={icon} name={name} className="w-3.5 h-3.5" />
      </span>

      <span dir="auto" className="text-[11px] font-medium truncate w-full text-center leading-tight">
        {name}
      </span>
    </button>
  );
};
