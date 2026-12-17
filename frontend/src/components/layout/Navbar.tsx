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
    <header className="border-b border-border/70 bg-card/90 backdrop-blur-md sticky top-0 z-40 px-3 sm:px-6 py-2.5 sm:py-3.5">
      <div className="max-w-7xl mx-auto space-y-2 sm:space-y-0">
        {/* Desktop Single-Row & Mobile Top-Row */}
        <div className="flex items-center justify-between gap-2 sm:gap-4">
          {/* Logo & Brand */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-accent/15 border border-accent/40 flex items-center justify-center text-accent shadow-glow-sm flex-shrink-0">
              <Layers className="w-4 h-4 sm:w-5 sm:h-5 text-accent" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg sm:text-xl font-bold font-mono tracking-tight text-foreground">
                  {t.brandName}
                </h1>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-accent/15 text-accent font-bold border border-accent/30 hidden xs:inline">
                  {lang === 'fa' ? 'فین‌فلو' : 'v2.0.0'}
                </span>
              </div>
              <p className="text-[10px] sm:text-[11px] text-muted-foreground hidden sm:block">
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
              className="px-2.5 py-1.5 rounded-lg bg-secondary/80 hover:bg-secondary border border-border text-xs font-semibold text-foreground flex items-center gap-1.5 cursor-pointer transition-all hover:border-accent/40"
              title={t.newCategoryTitle}
            >
              <Tag className="w-3.5 h-3.5 text-accent" />
              <span>{t.addCategoryBtn}</span>
            </button>

            {/* Language Switcher Button */}
            <button
              type="button"
              onClick={onToggleLanguage}
              className="px-2.5 py-1.5 rounded-lg bg-secondary/80 hover:bg-secondary border border-border text-xs font-semibold text-foreground flex items-center gap-1.5 cursor-pointer transition-all hover:border-accent/40"
              title="Toggle English / فارسی"
            >
              <Globe className="w-3.5 h-3.5 text-accent" />
              <span>{t.languageSwitch}</span>
            </button>

            {/* Jalali Period Selector */}
            <div className="flex items-center bg-secondary/60 border border-border rounded-lg px-2.5 py-1 text-xs text-muted-foreground">
              <Calendar className="w-3.5 h-3.5 me-1.5 text-accent" />
              <select
                aria-label={`${t.periodLabel} Month`}
                value={selectedMonth}
                onChange={(e) => onChangeMonth(Number(e.target.value))}
                className="bg-transparent text-foreground font-semibold focus:outline-none cursor-pointer text-xs"
              >
                {monthNames.map((name, idx) => (
                  <option key={name} value={idx + 1} className="bg-card text-foreground">
                    {name}
                  </option>
                ))}
              </select>
              <select
                aria-label={`${t.periodLabel} Year`}
                data-testid="jalali-year-select"
                value={selectedYear}
                onChange={(e) => onChangeYear(Number(e.target.value))}
                className="bg-transparent text-foreground font-mono font-semibold focus:outline-none cursor-pointer ms-1 text-xs"
              >
                {jalaliYears.map((yr) => (
                  <option key={yr} value={yr} className="bg-card text-foreground">
                    {formatDigits(yr, lang)}
                  </option>
                ))}
              </select>
            </div>

            {/* Liquid Net Worth Badge */}
            {balanceSheet && (
              <div className="hidden xl:flex flex-col text-left px-3 py-1 bg-secondary/40 border border-border rounded-lg">
                <span className="text-[9px] text-muted-foreground">{t.liquidNetWorthBadge}</span>
                <span className="text-xs font-mono font-bold text-accent">
                  {formatKToman(balanceSheet.liquid_net_worth_ktoman, false, true, lang)}
                </span>
              </div>
            )}

            {/* Quick Refresh */}
            <button
              type="button"
              onClick={onRefresh}
              title={t.refreshTooltip}
              className="p-2 rounded-lg bg-secondary/50 border border-border text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer transition-colors"
            >
              <RotateCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            {/* Primary Action Button */}
            <button
              type="button"
              onClick={onOpenQuickEntry}
              className="btn-primary text-xs py-2 px-3.5 cursor-pointer shadow-glow whitespace-nowrap"
              title={t.pressNShortcut}
            >
              <Sparkles className="w-4 h-4" />
              <span className="font-bold">{t.quickEntryBtn}</span>
              <span className="font-mono text-[11px] opacity-80">[N]</span>
            </button>

            {/* User Pill & Sign Out */}
            <div className="flex items-center gap-1.5 ps-1 border-s border-border/60">
              {displayUser && (
                <div
                  className="hidden lg:flex items-center gap-1.5 px-2 py-1 rounded-lg bg-secondary/40 border border-border/60 text-xs text-muted-foreground max-w-[130px]"
                  title={user?.email || displayUser}
                >
                  <UserIcon className="w-3.5 h-3.5 text-accent flex-shrink-0" />
                  <span className="truncate font-medium text-foreground">{displayUser}</span>
                </div>
              )}
              <button
                type="button"
                onClick={onLogout}
                title={t.authLogout}
                aria-label={t.authLogout}
                className="px-2.5 py-1.5 rounded-lg bg-secondary/60 hover:bg-rose-500/15 border border-border hover:border-rose-500/40 text-xs font-semibold text-muted-foreground hover:text-rose-400 flex items-center gap-1 cursor-pointer transition-colors"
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
              className="p-2 rounded-lg bg-secondary/80 border border-border text-foreground hover:border-accent/40"
              title={t.newCategoryTitle}
            >
              <Tag className="w-3.5 h-3.5 text-accent" />
            </button>
            <button
              type="button"
              onClick={onToggleLanguage}
              className="px-2 py-1.5 rounded-lg bg-secondary/80 border border-border text-xs font-semibold text-foreground flex items-center gap-1 hover:border-accent/40"
            >
              <Globe className="w-3.5 h-3.5 text-accent" />
              <span>{lang === 'fa' ? 'EN' : 'فا'}</span>
            </button>
            <button
              type="button"
              onClick={onRefresh}
              title={t.refreshTooltip}
              className="p-2 rounded-lg bg-secondary/50 border border-border text-muted-foreground"
            >
              <RotateCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onLogout}
              title={t.authLogout}
              aria-label={t.authLogout}
              className="p-2 rounded-lg bg-secondary/50 border border-border text-muted-foreground hover:text-rose-400"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Mobile Row 2: Month Picker & Fast Action */}
        <div className="flex sm:hidden items-center justify-between gap-2 pt-1 border-t border-border/40">
          {/* Jalali Month Selector */}
          <div className="flex items-center bg-secondary/60 border border-border rounded-lg px-2 py-1 text-xs text-muted-foreground flex-1">
            <Calendar className="w-3 h-3 me-1 text-accent flex-shrink-0" />
            <select
              aria-label={`${t.periodLabel} Month Mobile`}
              value={selectedMonth}
              onChange={(e) => onChangeMonth(Number(e.target.value))}
              className="bg-transparent text-foreground font-semibold focus:outline-none cursor-pointer text-xs w-full"
            >
              {monthNames.map((name, idx) => (
                <option key={name} value={idx + 1} className="bg-card text-foreground">
                  {name}
                </option>
              ))}
            </select>
            <select
              aria-label={`${t.periodLabel} Year Mobile`}
              value={selectedYear}
              onChange={(e) => onChangeYear(Number(e.target.value))}
              className="bg-transparent text-foreground font-mono font-semibold focus:outline-none cursor-pointer ms-1 text-xs"
            >
              {jalaliYears.map((yr) => (
                <option key={yr} value={yr} className="bg-card text-foreground">
                  {formatDigits(yr, lang)}
                </option>
              ))}
            </select>
          </div>

          {/* Fast Action CTA */}
          <button
            type="button"
            onClick={onOpenQuickEntry}
            className="btn-primary text-xs py-1.5 px-3 shadow-glow flex-shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="font-bold">{t.quickEntryBtn}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
