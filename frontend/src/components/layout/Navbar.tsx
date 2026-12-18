import React, { useMemo } from 'react';
import {
  Layers,
  Calendar,
  Sparkles,
  RotateCw,
  Globe,
  Tag,
  LogOut,
  User as UserIcon,
} from 'lucide-react';
import { BalanceSheetDTO, UserDTO } from '../../lib/api';
import { formatKToman, formatDigits } from '../../lib/currency';
import {
  getCurrentJalali,
  JALALI_MONTH_NAMES_EN,
  JALALI_MONTH_NAMES_FA,
} from '../../lib/jalali';
import { Language, translations } from '../../lib/i18n';

export interface NavbarProps {
  lang: Language;
  onToggleLanguage: () => void;
  selectedYear: number;
  selectedMonth: number;
  onChangeYear: (year: number) => void;
  onChangeMonth: (month: number) => void;
  balanceSheet: BalanceSheetDTO | null;
  loading: boolean;
  onRefresh: () => void;
  onOpenQuickEntry: () => void;
  onOpenAddCategory: () => void;
  user: UserDTO | null;
  onLogout: () => void;
}

export function getDynamicJalaliYears(): number[] {
  const curYear = getCurrentJalali().year;
  const minYear = Math.min(1400, curYear - 3);
  const maxYear = Math.max(1405, curYear + 2);
  return Array.from({ length: maxYear - minYear + 1 }, (_, i) => minYear + i);
}

export const Navbar: React.FC<NavbarProps> = ({
  lang,
  onToggleLanguage,
  selectedYear,
  selectedMonth,
  onChangeYear,
  onChangeMonth,
  balanceSheet,
  loading,
  onRefresh,
  onOpenQuickEntry,
  onOpenAddCategory,
  user,
  onLogout,
}) => {
  const t = translations[lang];
  const monthNames = lang === 'fa' ? JALALI_MONTH_NAMES_FA : JALALI_MONTH_NAMES_EN;
  const jalaliYears = useMemo(() => getDynamicJalaliYears(), []);

  const displayUser = user?.full_name || user?.username || user?.email || '';

  return (
    <header className="border-b border-separator bg-surface/95 backdrop-blur-md sticky top-0 z-40 px-3 sm:px-6 py-2.5 sm:py-3.5">
      <div className="max-w-7xl mx-auto space-y-2 sm:space-y-0">
        {/* Desktop Single-Row & Mobile Top-Row */}
        <div className="flex items-center justify-between gap-2 sm:gap-4">
          {/* Logo & Brand */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-accent-subtle border border-accent-border flex items-center justify-center text-accent-text shadow-sm flex-shrink-0">
              <Layers className="w-4 h-4 sm:w-5 sm:h-5 text-accent-text" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg sm:text-xl font-bold font-mono tracking-tight text-primary">
                  {t.brandName}
                </h1>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-accent-subtle text-accent-text font-semibold border border-accent-border hidden xs:inline">
                  {lang === 'fa' ? 'فین‌فلو' : 'v2.0'}
                </span>
              </div>
              <p className="text-[10px] sm:text-[11px] text-muted hidden sm:block">
                {t.brandTagline}
              </p>
            </div>
          </div>

          {/* Desktop Controls */}
          <div className="hidden sm:flex items-center gap-2 sm:gap-2.5">
            {/* Add Category Button */}
            <button
              type="button"
              onClick={onOpenAddCategory}
              className="px-2.5 py-1.5 rounded-lg bg-elevated hover:bg-hover border border-default text-xs font-semibold text-primary flex items-center gap-1.5 cursor-pointer transition-colors hover:border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title={t.newCategoryTitle}
            >
              <Tag className="w-3.5 h-3.5 text-accent-text" />
              <span>{t.addCategoryBtn}</span>
            </button>

            {/* Language Switcher Button */}
            <button
              type="button"
              onClick={onToggleLanguage}
              className="px-2.5 py-1.5 rounded-lg bg-elevated hover:bg-hover border border-default text-xs font-semibold text-primary flex items-center gap-1.5 cursor-pointer transition-colors hover:border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title="Toggle English / فارسی"
            >
              <Globe className="w-3.5 h-3.5 text-accent-text" />
              <span>{t.languageSwitch}</span>
            </button>

            {/* Jalali Period Selector */}
            <div className="flex items-center bg-elevated border border-default rounded-lg px-2.5 py-1 text-xs text-muted">
              <Calendar className="w-3.5 h-3.5 me-1.5 text-accent-text" />
              <select
                aria-label={`${t.periodLabel} Month`}
                value={selectedMonth}
                onChange={(e) => onChangeMonth(Number(e.target.value))}
                className="bg-transparent text-primary font-semibold focus:outline-none cursor-pointer text-xs"
              >
                {monthNames.map((name, idx) => (
                  <option key={name} value={idx + 1} className="bg-surface text-primary">
                    {name}
                  </option>
                ))}
              </select>
              <select
                aria-label={`${t.periodLabel} Year`}
                data-testid="jalali-year-select"
                value={selectedYear}
                onChange={(e) => onChangeYear(Number(e.target.value))}
                className="bg-transparent text-primary font-mono font-semibold focus:outline-none cursor-pointer ms-1 text-xs"
              >
                {jalaliYears.map((yr) => (
                  <option key={yr} value={yr} className="bg-surface text-primary">
                    {formatDigits(yr, lang)}
                  </option>
                ))}
              </select>
            </div>

            {/* Liquid Net Worth Badge */}
            {balanceSheet && (
              <div className="hidden xl:flex flex-col text-left px-3 py-1 bg-elevated/70 border border-subtle rounded-lg">
                <span className="text-[9px] text-muted">{t.liquidNetWorthBadge}</span>
                <span className="text-xs font-mono font-bold text-accent-text tabular-nums">
                  {formatKToman(balanceSheet.liquid_net_worth_ktoman, false, true, lang)}
                </span>
              </div>
            )}

            {/* Quick Refresh */}
            <button
              type="button"
              onClick={onRefresh}
              title={t.refreshTooltip}
              className="p-2 rounded-lg bg-elevated border border-default text-muted hover:text-primary hover:bg-hover cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <RotateCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            {/* Primary Action Button */}
            <button
              type="button"
              onClick={onOpenQuickEntry}
              className="btn-primary text-xs py-2 px-3.5 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title={t.pressNShortcut}
            >
              <Sparkles className="w-4 h-4" />
              <span className="font-semibold">{t.quickEntryBtn}</span>
              <span className="font-mono text-[11px] opacity-80">[N]</span>
            </button>

            {/* User Pill & Sign Out */}
            <div className="flex items-center gap-1.5 ps-1 border-s border-separator">
              {displayUser && (
                <div
                  className="hidden lg:flex items-center gap-1.5 px-2 py-1 rounded-lg bg-elevated/70 border border-subtle text-xs text-muted max-w-[130px]"
                  title={user?.email || displayUser}
                >
                  <UserIcon className="w-3.5 h-3.5 text-accent-text flex-shrink-0" />
                  <span className="truncate font-medium text-primary">{displayUser}</span>
                </div>
              )}
              <button
                type="button"
                onClick={onLogout}
                title={t.authLogout}
                aria-label={t.authLogout}
                className="px-2.5 py-1.5 rounded-lg bg-elevated hover:bg-expense-subtle border border-default hover:border-expense-border text-xs font-semibold text-muted hover:text-expense-text flex items-center gap-1 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">{t.authLogout}</span>
              </button>
            </div>
          </div>

          {/* Mobile Row 1 Controls (Compact) */}
          <div className="flex sm:hidden items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenAddCategory}
              className="p-2 rounded-lg bg-elevated border border-default text-primary hover:border-strong"
              title={t.newCategoryTitle}
            >
              <Tag className="w-3.5 h-3.5 text-accent-text" />
            </button>
            <button
              type="button"
              onClick={onToggleLanguage}
              className="px-2 py-1.5 rounded-lg bg-elevated border border-default text-xs font-semibold text-primary flex items-center gap-1 hover:border-strong"
            >
              <Globe className="w-3.5 h-3.5 text-accent-text" />
              <span>{lang === 'fa' ? 'EN' : 'فا'}</span>
            </button>
            <button
              type="button"
              onClick={onRefresh}
              title={t.refreshTooltip}
              className="p-2 rounded-lg bg-elevated border border-default text-muted hover:text-primary"
            >
              <RotateCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onLogout}
              title={t.authLogout}
              aria-label={t.authLogout}
              className="p-2 rounded-lg bg-elevated border border-default text-muted hover:text-expense-text"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Mobile Row 2: Month Picker & Fast Action */}
        <div className="flex sm:hidden items-center justify-between gap-2 pt-1 border-t border-separator">
          {/* Jalali Month Selector */}
          <div className="flex items-center bg-elevated border border-default rounded-lg px-2 py-1 text-xs text-muted flex-1">
            <Calendar className="w-3 h-3 me-1 text-accent-text flex-shrink-0" />
            <select
              aria-label={`${t.periodLabel} Month Mobile`}
              value={selectedMonth}
              onChange={(e) => onChangeMonth(Number(e.target.value))}
              className="bg-transparent text-primary font-semibold focus:outline-none cursor-pointer text-xs w-full"
            >
              {monthNames.map((name, idx) => (
                <option key={name} value={idx + 1} className="bg-surface text-primary">
                  {name}
                </option>
              ))}
            </select>
            <select
              aria-label={`${t.periodLabel} Year Mobile`}
              value={selectedYear}
              onChange={(e) => onChangeYear(Number(e.target.value))}
              className="bg-transparent text-primary font-mono font-semibold focus:outline-none cursor-pointer ms-1 text-xs"
            >
              {jalaliYears.map((yr) => (
                <option key={yr} value={yr} className="bg-surface text-primary">
                  {formatDigits(yr, lang)}
                </option>
              ))}
            </select>
          </div>

          {/* Fast Action CTA */}
          <button
            type="button"
            onClick={onOpenQuickEntry}
            className="btn-primary text-xs py-1.5 px-3 flex-shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="font-semibold">{t.quickEntryBtn}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
