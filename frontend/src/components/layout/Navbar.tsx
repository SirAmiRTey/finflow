import React from 'react';
import {
  Plus,
  RotateCw,
  Globe,
  Tag,
  LogOut,
  User as UserIcon,
} from 'lucide-react';
import { AlertItemDTO, AlertTargetTab, BalanceSheetDTO, UserDTO } from '../../lib/api';
import { formatKToman } from '../../lib/currency';
import { Language, translations } from '../../lib/i18n';
import { AlertsBell } from '../AlertsBell';
import { FinFlowLogo } from '../FinFlowLogo';
import {
  PeriodRangeSelector,
  TimeRange,
  getDynamicJalaliYears,
} from './PeriodRangeSelector';

export { getDynamicJalaliYears };
export type { TimeRange };

export interface NavbarProps {
  lang: Language;
  onToggleLanguage: () => void;
  range?: TimeRange;
  onChangeRange?: (r: TimeRange) => void;
  selectedYear: number;
  selectedMonth: number;
  onChangeYear: (year: number) => void;
  onChangeMonth: (month: number) => void;
  balanceSheet: BalanceSheetDTO | null;
  loading: boolean;
  onRefresh: () => void;
  onOpenQuickEntry: () => void;
  onOpenAddCategory: () => void;
  onOpenAccountSettings?: () => void;
  user: UserDTO | null;
  onLogout: () => void;
  alerts?: AlertItemDTO[];
  alertsUnreadCount?: number;
  pendingAlertKeys?: ReadonlySet<string>;
  isMarkingAllAlerts?: boolean;
  onMarkAlertRead?: (alertKey: string) => void;
  onDismissAlert?: (alertKey: string) => void;
  onMarkAllAlertsRead?: () => void;
  onNavigateAlertTab?: (tab: AlertTargetTab) => void;
}

const NOOP_CHANGE_RANGE = () => {};
const NOOP_ALERT_KEY = () => {};
const NOOP_MARK_ALL = () => {};
const NOOP_NAVIGATE_TAB = () => {};
const EMPTY_ALERTS: AlertItemDTO[] = [];
const EMPTY_PENDING_KEYS: ReadonlySet<string> = new Set();

export const Navbar: React.FC<NavbarProps> = ({
  lang,
  onToggleLanguage,
  range = 'month',
  onChangeRange = NOOP_CHANGE_RANGE,
  selectedYear,
  selectedMonth,
  onChangeYear,
  onChangeMonth,
  balanceSheet,
  loading,
  onRefresh,
  onOpenQuickEntry,
  onOpenAddCategory,
  onOpenAccountSettings,
  user,
  onLogout,
  alerts = EMPTY_ALERTS,
  alertsUnreadCount = 0,
  pendingAlertKeys = EMPTY_PENDING_KEYS,
  isMarkingAllAlerts = false,
  onMarkAlertRead = NOOP_ALERT_KEY,
  onDismissAlert = NOOP_ALERT_KEY,
  onMarkAllAlertsRead = NOOP_MARK_ALL,
  onNavigateAlertTab = NOOP_NAVIGATE_TAB,
}) => {
  const t = translations[lang];
  const displayUser = user?.full_name || user?.username || user?.email || '';

  return (
    <header className="border-b border-separator bg-surface/95 backdrop-blur-md sticky top-0 z-40 px-3 sm:px-6 py-2.5 sm:py-3">
      <div className="max-w-7xl mx-auto space-y-2 lg:space-y-0">
        {/* Top Row: Brand & Primary Actions */}
        <div className="flex items-center justify-between gap-2 sm:gap-3">
          {/* Logo & Brand */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-sunken border border-accent-border flex items-center justify-center shadow-sm flex-shrink-0">
              <FinFlowLogo data-testid="finflow-brand-mark" className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-primary leading-tight">
                {t.brandName}
              </h1>
              <p className="text-[10px] sm:text-[11px] text-muted hidden 2xl:block">
                {t.brandTagline}
              </p>
            </div>
          </div>

          {/* Desktop Center/Right Period & Range Selector (>= lg) */}
          <div className="hidden lg:flex items-center">
            <PeriodRangeSelector
              range={range}
              onChangeRange={onChangeRange}
              selectedYear={selectedYear}
              selectedMonth={selectedMonth}
              onChangeYear={onChangeYear}
              onChangeMonth={onChangeMonth}
              lang={lang}
            />
          </div>

          {/* Desktop Controls (>= sm) */}
          <div className="hidden sm:flex items-center gap-2 shrink-0">
            {/* Add Category Button */}
            <button
              type="button"
              onClick={onOpenAddCategory}
              className="px-2.5 py-1.5 rounded-lg bg-elevated hover:bg-hover border border-default text-xs font-semibold text-primary flex items-center gap-1.5 cursor-pointer transition-colors hover:border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title={t.newCategoryTitle}
            >
              <Tag className="w-3.5 h-3.5 text-accent-text" />
              <span className="hidden xl:inline">{t.addCategoryBtn}</span>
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

            {/* Liquid Net Worth Badge */}
            {balanceSheet && (
              <div className="hidden xl:flex flex-col text-start px-3 py-1 bg-elevated/70 border border-subtle rounded-lg">
                <span className="text-[9px] text-muted">{t.liquidNetWorthBadge}</span>
                <span className="text-xs font-bold text-accent-text tabular-nums">
                  {formatKToman(balanceSheet.liquid_net_worth_ktoman, false, true, lang)}
                </span>
              </div>
            )}

            {/* Alerts Center */}
            <AlertsBell
              lang={lang}
              alerts={alerts}
              unreadCount={alertsUnreadCount}
              pendingKeys={pendingAlertKeys}
              isMarkingAll={isMarkingAllAlerts}
              onMarkRead={onMarkAlertRead}
              onDismiss={onDismissAlert}
              onMarkAllRead={onMarkAllAlertsRead}
              onNavigateTab={onNavigateAlertTab}
            />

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
              <Plus className="w-4 h-4 stroke-[2.25]" />
              <span className="font-semibold">{t.quickEntryBtn}</span>
              <kbd className="text-[10px] opacity-75 font-mono tabular-nums">[N]</kbd>
            </button>

            {/* User Settings & Sign Out */}
            <div className="flex items-center gap-1.5 ps-1 border-s border-separator">
              {onOpenAccountSettings ? (
                <button
                  type="button"
                  onClick={onOpenAccountSettings}
                  data-testid="navbar-account-settings-btn"
                  title={user?.email ? `${t.accountSettingsBtn} (${user.email})` : t.accountSettingsBtn}
                  aria-label={t.accountSettingsBtn}
                  className="px-2 py-1.5 rounded-lg bg-elevated hover:bg-hover border border-default hover:border-strong text-xs text-primary flex items-center gap-1.5 max-w-[144px] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <UserIcon className="w-3.5 h-3.5 text-accent-text flex-shrink-0" />
                  {displayUser && (
                    <span className="hidden 2xl:inline truncate font-medium text-primary">
                      {displayUser}
                    </span>
                  )}
                </button>
              ) : (
                displayUser && (
                  <div
                    className="hidden 2xl:flex items-center gap-1.5 px-2 py-1 rounded-lg bg-elevated/70 border border-subtle text-xs text-muted max-w-[130px]"
                    title={user?.email || displayUser}
                  >
                    <UserIcon className="w-3.5 h-3.5 text-accent-text flex-shrink-0" />
                    <span className="truncate font-medium text-primary">{displayUser}</span>
                  </div>
                )
              )}
              <button
                type="button"
                onClick={onLogout}
                title={t.authLogout}
                aria-label={t.authLogout}
                className="px-2.5 py-1.5 rounded-lg bg-elevated hover:bg-expense-subtle border border-default hover:border-expense-border text-xs font-semibold text-muted hover:text-expense-text flex items-center gap-1 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden 2xl:inline">{t.authLogout}</span>
              </button>
            </div>
          </div>

          {/* Mobile Row 1 Controls (< sm) */}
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
            <AlertsBell
              lang={lang}
              alerts={alerts}
              unreadCount={alertsUnreadCount}
              pendingKeys={pendingAlertKeys}
              isMarkingAll={isMarkingAllAlerts}
              onMarkRead={onMarkAlertRead}
              onDismiss={onDismissAlert}
              onMarkAllRead={onMarkAllAlertsRead}
              onNavigateTab={onNavigateAlertTab}
              compact
            />
            <button
              type="button"
              onClick={onRefresh}
              title={t.refreshTooltip}
              className="p-2 rounded-lg bg-elevated border border-default text-muted hover:text-primary"
            >
              <RotateCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            {onOpenAccountSettings && (
              <button
                type="button"
                onClick={onOpenAccountSettings}
                title={t.accountSettingsBtn}
                aria-label={t.accountSettingsBtn}
                className="p-2 rounded-lg bg-elevated border border-default text-accent-text hover:border-strong"
              >
                <UserIcon className="w-3.5 h-3.5" />
              </button>
            )}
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

        {/* Tablet & Mobile Row 2 (< lg): Period/Range Selector + Mobile Fast Entry */}
        <div className="flex lg:hidden flex-wrap items-center justify-between gap-2 pt-2 border-t border-separator">
          <div className="flex-1 min-w-0">
            <PeriodRangeSelector
              range={range}
              onChangeRange={onChangeRange}
              selectedYear={selectedYear}
              selectedMonth={selectedMonth}
              onChangeYear={onChangeYear}
              onChangeMonth={onChangeMonth}
              lang={lang}
              compact
            />
          </div>

          <button
            type="button"
            onClick={onOpenQuickEntry}
            className="btn-primary sm:hidden text-xs py-1.5 px-3 flex-shrink-0 ms-auto"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.25]" />
            <span className="font-semibold">{t.quickEntryBtn}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
