import React, { useMemo } from 'react';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatDigits } from '../../lib/currency';
import {
  getCurrentJalali,
  JALALI_MONTH_NAMES_EN,
  JALALI_MONTH_NAMES_FA,
} from '../../lib/jalali';
import { Language, translations } from '../../lib/i18n';

export type TimeRange = 'month' | '7d' | '30d' | '1y' | 'all';

export interface PeriodRangeSelectorProps {
  range: TimeRange;
  onChangeRange: (r: TimeRange) => void;
  selectedYear: number;
  selectedMonth: number;
  onChangeYear: (y: number) => void;
  onChangeMonth: (m: number) => void;
  lang: Language;
  compact?: boolean;
}

export function getDynamicJalaliYears(): number[] {
  const curYear = getCurrentJalali().year;
  const minYear = Math.min(1400, curYear - 3);
  const maxYear = Math.max(1405, curYear + 2);
  return Array.from({ length: maxYear - minYear + 1 }, (_, i) => minYear + i);
}

const RANGE_OPTIONS: readonly TimeRange[] = ['7d', '30d', 'month', '1y', 'all'];

export const PeriodRangeSelector: React.FC<PeriodRangeSelectorProps> = ({
  range,
  onChangeRange,
  selectedYear,
  selectedMonth,
  onChangeYear,
  onChangeMonth,
  lang,
  compact = false,
}) => {
  const t = translations[lang];
  const monthNames = lang === 'fa' ? JALALI_MONTH_NAMES_FA : JALALI_MONTH_NAMES_EN;

  const jalaliYears = useMemo(() => {
    const base = getDynamicJalaliYears();
    if (base.includes(selectedYear)) return base;
    return [...base, selectedYear].sort((a, b) => a - b);
  }, [selectedYear]);

  const rangeLabels: Record<TimeRange, string> = {
    '7d': t.range7d,
    '30d': t.range30d,
    month: t.rangeMonth,
    '1y': t.range1y,
    all: t.rangeAll,
  };

  const handlePrevMonth = () => {
    if (selectedMonth <= 1) {
      onChangeYear(selectedYear - 1);
      onChangeMonth(12);
    } else {
      onChangeMonth(selectedMonth - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth >= 12) {
      onChangeYear(selectedYear + 1);
      onChangeMonth(1);
    } else {
      onChangeMonth(selectedMonth + 1);
    }
  };

  const PrevIcon = lang === 'fa' ? ChevronRight : ChevronLeft;
  const NextIcon = lang === 'fa' ? ChevronLeft : ChevronRight;

  return (
    <div
      className={`flex flex-wrap items-center gap-2 ${
        compact ? 'justify-between w-full' : ''
      }`}
    >
      {/* Segmented Quick-Range Pill */}
      <div
        role="group"
        aria-label={t.periodLabel}
        className="inline-flex items-center h-8 p-0.5 rounded-lg bg-sunken border border-subtle"
      >
        {RANGE_OPTIONS.map((opt) => {
          const isActive = range === opt;
          return (
            <button
              key={opt}
              type="button"
              onClick={() => onChangeRange(opt)}
              aria-pressed={isActive}
              data-testid={compact ? `range-btn-${opt}-mobile` : `range-btn-${opt}`}
              className={`inline-flex items-center justify-center h-7 px-2 sm:px-2.5 rounded-md text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                isActive
                  ? 'bg-accent-subtle text-accent-text border border-accent-border shadow-sm'
                  : 'text-muted hover:text-primary border border-transparent'
              }`}
            >
              {rangeLabels[opt]}
            </button>
          );
        })}
      </div>

      {/* Jalali Month & Year Stepper Pill (visible when range === 'month') */}
      {range === 'month' && (
        <div className="inline-flex items-center justify-center h-8 rounded-lg bg-elevated border border-default px-1 gap-0.5">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label={t.prevMonth}
            title={t.prevMonth}
            className="inline-flex items-center justify-center w-6 h-6 rounded-md text-muted hover:text-primary hover:bg-hover transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <PrevIcon className="w-3.5 h-3.5" />
          </button>

          <Calendar className="w-3.5 h-3.5 text-accent-text shrink-0 mx-0.5 hidden sm:inline" />

          {/* Month Select (overlay pattern prevents native caret double-arrow) */}
          <div className="relative inline-flex items-center justify-center gap-1 h-6 px-2 rounded-md hover:bg-hover focus-within:ring-2 focus-within:ring-ring transition-colors cursor-pointer">
            <span className="text-xs font-semibold text-primary leading-none whitespace-nowrap">
              {monthNames[selectedMonth - 1]}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-muted shrink-0" />
            <select
              aria-label={compact ? `${t.periodLabel} Month Mobile` : `${t.periodLabel} Month`}
              value={selectedMonth}
              onChange={(e) => onChangeMonth(Number(e.target.value))}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            >
              {monthNames.map((name, idx) => (
                <option key={name} value={idx + 1} className="bg-surface text-primary">
                  {name}
                </option>
              ))}
            </select>
          </div>

          <span className="h-3.5 w-px bg-separator shrink-0" aria-hidden="true" />

          {/* Year Select (overlay pattern prevents native caret double-arrow) */}
          <div className="relative inline-flex items-center justify-center gap-1 h-6 px-2 rounded-md hover:bg-hover focus-within:ring-2 focus-within:ring-ring transition-colors cursor-pointer">
            <span className="text-xs font-semibold text-primary tabular-nums leading-none whitespace-nowrap">
              {formatDigits(selectedYear, lang)}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-muted shrink-0" />
            <select
              aria-label={compact ? `${t.periodLabel} Year Mobile` : `${t.periodLabel} Year`}
              data-testid={compact ? 'jalali-year-select-mobile' : 'jalali-year-select'}
              value={selectedYear}
              onChange={(e) => onChangeYear(Number(e.target.value))}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            >
              {jalaliYears.map((yr) => (
                <option key={yr} value={yr} className="bg-surface text-primary">
                  {formatDigits(yr, lang)}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleNextMonth}
            aria-label={t.nextMonth}
            title={t.nextMonth}
            className="inline-flex items-center justify-center w-6 h-6 rounded-md text-muted hover:text-primary hover:bg-hover transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <NextIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
