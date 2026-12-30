import React, { useMemo } from 'react';
import {
  Wallet,
  ArrowUpRight,
  ArrowDownLeft,
  HandCoins,
  Calendar,
  CreditCard,
  Plus,
  ListFilter,
  PieChart,
  Flame,
} from 'lucide-react';
import {
  AccountDTO,
  AnalyticsOverviewDTO,
  BalanceSheetDTO,
  BudgetRunwayDTO,
  CategoryDTO,
  CategoryDonutDTO,
  CumulativeBurnDTO,
  DebtDTO,
  getRangePeriodLabel,
  TimeRange,
  TransactionDTO,
} from '../../lib/api';
import { formatDigits, formatKToman } from '../../lib/currency';
import { getCurrentJalali, getDaysInJalaliMonth } from '../../lib/jalali';
import { Language, translations } from '../../lib/i18n';
import { CategoryDonutChart } from '../CategoryDonutChart';
import { CumulativeBurnChart } from '../CumulativeBurnChart';
import { TransactionRowCard } from '../TransactionRowCard';
import { isTransactionEditable } from './TransactionsView';

export interface OverviewViewProps {
  lang: Language;
  range?: TimeRange;
  selectedYear: number;
  selectedMonth: number;
  balanceSheet: BalanceSheetDTO | null;
  analyticsOverview: AnalyticsOverviewDTO | null;
  budgetRunway: BudgetRunwayDTO | null;
  paymentAccounts: AccountDTO[];
  categories?: CategoryDTO[];
  debts?: DebtDTO[];
  transactions: TransactionDTO[];
  totalTransactionsCount?: number;
  debtsUnavailable?: boolean;
  categoryDonut: CategoryDonutDTO | null;
  cumulativeBurnData: CumulativeBurnDTO | null;
  onOpenAddAccount: () => void;
  onViewAllTransactions: () => void;
  onEditTransaction: (tx: TransactionDTO) => void;
  onDeleteTransaction: (id: string) => void;
  onSelectCategory: (categoryId: string, categoryName: string) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  lang,
  range = 'month',
  selectedYear,
  selectedMonth,
  balanceSheet,
  analyticsOverview,
  budgetRunway,
  paymentAccounts,
  categories = [],
  debts = [],
  transactions,
  totalTransactionsCount,
  debtsUnavailable = false,
  categoryDonut,
  cumulativeBurnData,
  onOpenAddAccount,
  onViewAllTransactions,
  onEditTransaction,
  onDeleteTransaction,
  onSelectCategory,
}) => {
  const t = translations[lang];
  const activePeriodLabel = getRangePeriodLabel(range, selectedYear, selectedMonth, lang);

  const hasOverview = analyticsOverview !== null;
  const monthlyInflowKToman = analyticsOverview?.income_ktoman ?? 0;
  const monthlyOutflowKToman = analyticsOverview?.expense_ktoman ?? 0;
  const netSavingsKToman = analyticsOverview?.net_savings_ktoman ?? 0;
  const periodTxCount =
    analyticsOverview?.transaction_count ?? totalTransactionsCount ?? (transactions.length > 0 ? transactions.length : null);
  const viewAllCount =
    totalTransactionsCount ?? analyticsOverview?.transaction_count ?? transactions.length;

  const categoryById = useMemo(() => {
    const map = new Map<string, CategoryDTO>();
    for (const c of categories) {
      map.set(c.id, c);
    }
    return map;
  }, [categories]);

  // Net Debts & Receivables (prefers balanceSheet totals when provided, otherwise derives from active debts)
  const { totalReceivablesKToman, totalPayablesKToman, netDebtsKToman } = useMemo(() => {
    const derivedReceivables = debts
      .filter((d) => d.type === 'RECEIVABLE' && d.status !== 'SETTLED')
      .reduce((sum, d) => sum + (d.remaining_amount_ktoman ?? 0), 0);
    const derivedPayables = debts
      .filter((d) => d.type === 'PAYABLE' && d.status !== 'SETTLED')
      .reduce((sum, d) => sum + (d.remaining_amount_ktoman ?? 0), 0);

    const receivables = balanceSheet?.total_receivables_ktoman ?? derivedReceivables;
    const payables = balanceSheet?.total_payables_ktoman ?? derivedPayables;
    return {
      totalReceivablesKToman: receivables,
      totalPayablesKToman: payables,
      netDebtsKToman: receivables - payables,
    };
  }, [balanceSheet, debts]);

  // Period Progress calculation (supports month, 7d, 30d, 1y, all)
  const { elapsedDays, progressPct, elapsedPrimary, elapsedSecondary } = useMemo(() => {
    if (range === 'month') {
      const currentJ = getCurrentJalali();
      const totalDays =
        budgetRunway?.days_in_month ?? getDaysInJalaliMonth(selectedYear, selectedMonth);

      let elapsed: number;
      let progressDay: number;
      if (selectedYear === currentJ.year && selectedMonth === currentJ.month) {
        progressDay = Math.min(totalDays, Math.max(1, budgetRunway?.day_of_month ?? currentJ.day));
        elapsed = progressDay;
      } else if (
        selectedYear < currentJ.year ||
        (selectedYear === currentJ.year && selectedMonth < currentJ.month)
      ) {
        progressDay = totalDays;
        elapsed = totalDays;
      } else {
        progressDay = 0;
        elapsed = 1;
      }

      const daysLeft = Math.max(0, totalDays - progressDay);
      const pct = Math.min(100, Math.max(0, Math.round((progressDay / Math.max(1, totalDays)) * 100)));
      const dayText = t.periodDayProgress
        .replace('{day}', formatDigits(progressDay, lang))
        .replace('{total}', formatDigits(totalDays, lang));
      const leftText =
        daysLeft === 1
          ? t.periodDayLeftSingle
          : t.periodDaysLeft.replace('{left}', formatDigits(daysLeft, lang));

      return {
        elapsedDays: Math.max(1, elapsed),
        progressPct: pct,
        elapsedPrimary: dayText,
        elapsedSecondary: leftText,
      };
    }

    if (range === '7d') {
      return {
        elapsedDays: 7,
        progressPct: 100,
        elapsedPrimary: t.periodDaysSpan.replace('{days}', formatDigits(7, lang)),
        elapsedSecondary: null as string | null,
      };
    }

    if (range === '30d') {
      return {
        elapsedDays: 30,
        progressPct: 100,
        elapsedPrimary: t.periodDaysSpan.replace('{days}', formatDigits(30, lang)),
        elapsedSecondary: null as string | null,
      };
    }

    if (range === '1y') {
      return {
        elapsedDays: 365,
        progressPct: 100,
        elapsedPrimary: t.periodDaysSpan.replace('{days}', formatDigits(365, lang)),
        elapsedSecondary: null as string | null,
      };
    }

    return {
      elapsedDays: 30,
      progressPct: 100,
      elapsedPrimary: t.periodFullHistory,
      elapsedSecondary: null as string | null,
    };
  }, [range, selectedYear, selectedMonth, budgetRunway, lang, t]);

  const dailyAvgSpendKToman = monthlyOutflowKToman / Math.max(1, elapsedDays);
  const currencyUnit = lang === 'fa' ? 'ک.ت' : 'k-Toman';

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in">
      {/* Number-First Wealth Hierarchy: Hero Net Worth + Supporting Period KPIs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 items-stretch">
        {/* Hero KPI: Liquid Net Worth */}
        <div className="card-hero lg:col-span-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-secondary">{t.liquidNetWorth}</span>
            <div className="w-8 h-8 rounded-lg bg-accent-subtle border border-accent-border text-accent-text flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="space-y-1.5">
            <div
              data-testid="liquid-net-worth-value"
              className={`tabular-nums flex items-baseline flex-wrap gap-x-2 ${
                balanceSheet ? 'text-primary' : 'text-muted'
              }`}
            >
              {balanceSheet ? (
                <>
                  <span className="text-3xl sm:text-[34px] font-bold tracking-tight leading-none text-accent-text">
                    {formatKToman(balanceSheet.liquid_net_worth_ktoman, false, false, lang)}
                  </span>{' '}
                  <span className="text-xs sm:text-sm font-medium text-muted">
                    {currencyUnit}
                  </span>
                </>
              ) : (
                <span className="text-3xl font-bold">{t.dataUnavailableShort}</span>
              )}
            </div>
            <p className="text-[11px] text-muted">{t.liquidNetWorthDesc}</p>
          </div>
        </div>

        {/* Supporting KPI Trio */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
          {/* KPI 2: Period Inflow */}
          <div className="card p-4 sm:p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 space-y-1">
                <span className="text-xs text-muted block truncate">{t.monthlyInflow}</span>
                <span
                  data-testid="overview-inflow-period"
                  className="text-[10px] px-1.5 py-0.5 rounded-md bg-elevated border border-subtle text-muted tabular-nums inline-block whitespace-nowrap"
                >
                  {activePeriodLabel}
                </span>
              </div>
              <div className="w-7 h-7 rounded-lg bg-income-subtle border border-income-border text-income-text flex items-center justify-center shrink-0">
                <ArrowUpRight className="w-4 h-4" />
              </div>
            </div>
            <div className="space-y-0.5">
              <div
                className={`tabular-nums flex items-baseline flex-wrap gap-x-1.5 ${
                  hasOverview ? 'text-income-text' : 'text-muted'
                }`}
                data-testid="monthly-inflow-value"
              >
                {hasOverview ? (
                  <>
                    <span className="text-xl sm:text-2xl font-bold leading-tight">
                      {formatKToman(monthlyInflowKToman, false, false, lang)}
                    </span>{' '}
                    <span className="text-[11px] font-medium text-muted">{currencyUnit}</span>
                  </>
                ) : (
                  <span className="text-2xl font-bold">{t.dataUnavailableShort}</span>
                )}
              </div>
              <span className="text-[11px] text-muted block">{t.monthlyInflowDesc}</span>
            </div>
          </div>

          {/* KPI 3: Period Outflow */}
          <div className="card p-4 sm:p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 space-y-1">
                <span className="text-xs text-muted block truncate">{t.monthlyOutflow}</span>
                <span
                  data-testid="overview-outflow-period"
                  className="text-[10px] px-1.5 py-0.5 rounded-md bg-elevated border border-subtle text-muted tabular-nums inline-block whitespace-nowrap"
                >
                  {activePeriodLabel}
                </span>
              </div>
              <div className="w-7 h-7 rounded-lg bg-expense-subtle border border-expense-border text-expense-text flex items-center justify-center shrink-0">
                <ArrowDownLeft className="w-4 h-4" />
              </div>
            </div>
            <div className="space-y-0.5">
              <div
                className={`tabular-nums flex items-baseline flex-wrap gap-x-1.5 ${
                  hasOverview ? 'text-expense-text' : 'text-muted'
                }`}
                data-testid="monthly-outflow-value"
              >
                {hasOverview ? (
                  <>
                    <span className="text-xl sm:text-2xl font-bold leading-tight">
                      {formatKToman(monthlyOutflowKToman, false, false, lang)}
                    </span>{' '}
                    <span className="text-[11px] font-medium text-muted">{currencyUnit}</span>
                  </>
                ) : (
                  <span className="text-2xl font-bold">{t.dataUnavailableShort}</span>
                )}
              </div>
              <span className="text-[11px] text-muted block">{t.monthlyOutflowDesc}</span>
            </div>
          </div>

          {/* KPI 4: Net Debts & Receivables */}
          <div className="card p-4 sm:p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs text-muted leading-snug">{t.netDebtsReceivables}</span>
              <div className="w-7 h-7 rounded-lg bg-warning-subtle border border-warning-border text-warning-text flex items-center justify-center shrink-0">
                <HandCoins className="w-4 h-4" />
              </div>
            </div>
            <div className="space-y-0.5">
              <div
                data-testid="net-debts-value"
                className={`tabular-nums flex items-baseline flex-wrap gap-x-1.5 ${
                  debtsUnavailable
                    ? 'text-muted'
                    : netDebtsKToman > 0
                    ? 'text-income-text'
                    : netDebtsKToman < 0
                    ? 'text-expense-text'
                    : 'text-primary'
                }`}
              >
                {debtsUnavailable ? (
                  <span className="text-2xl font-bold">{t.dataUnavailableShort}</span>
                ) : (
                  <>
                    <bdi dir="ltr" className="text-xl sm:text-2xl font-bold leading-tight">
                      {`${netDebtsKToman > 0 ? '+' : ''}${formatKToman(netDebtsKToman, false, false, lang)}`}
                    </bdi>{' '}
                    <span className="text-[11px] font-medium text-muted">{currencyUnit}</span>
                  </>
                )}
              </div>
              <span
                data-testid="net-debts-breakdown"
                className="text-[11px] text-muted tabular-nums block truncate"
                title={
                  debtsUnavailable
                    ? t.ledgerUnavailable
                    : `${t.owedToYou}: ${formatKToman(totalReceivablesKToman, false, true, lang)} • ${t.youOwe}: ${formatKToman(totalPayablesKToman, false, true, lang)}`
                }
              >
                {debtsUnavailable
                  ? t.ledgerUnavailable
                  : `${t.owedToYou}: ${formatKToman(totalReceivablesKToman, false, false, lang)} • ${t.youOwe}: ${formatKToman(totalPayablesKToman, false, false, lang)}`}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Zero-Account Onboarding Guidance */}
      {paymentAccounts.length === 0 && (
        <section
          data-testid="zero-accounts-onboarding"
          aria-labelledby="onboarding-heading"
          className="card-hero p-5 sm:p-6 space-y-4"
        >
          <div className="space-y-1">
            <h2 id="onboarding-heading" className="text-base sm:text-lg font-bold text-primary">
              {t.onboardingTitle}
            </h2>
            <p className="text-xs text-muted leading-relaxed">{t.onboardingDesc}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-4 rounded-xl bg-sunken border border-accent-border flex flex-col justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-lg bg-accent-subtle border border-accent-border text-accent-text text-xs font-bold tabular-nums flex items-center justify-center shrink-0">
                  {formatDigits(1, lang)}
                </span>
                <div className="space-y-1 min-w-0">
                  <h3 className="text-sm font-semibold text-primary">
                    {t.onboardingStep1Title}
                  </h3>
                  <p className="text-xs text-muted leading-relaxed">
                    {t.onboardingStep1Desc}
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-testid="onboarding-add-account-btn"
                onClick={onOpenAddAccount}
                className="btn-primary text-xs py-2 px-3.5 w-full sm:w-auto self-start"
              >
                <Plus className="w-4 h-4" />
                <span>{t.onboardingStep1Cta}</span>
              </button>
            </div>

            <div className="p-4 rounded-xl bg-surface border border-subtle flex items-start gap-3">
              <span className="w-6 h-6 rounded-lg bg-elevated border border-default text-secondary text-xs font-bold tabular-nums flex items-center justify-center shrink-0">
                {formatDigits(2, lang)}
              </span>
              <div className="space-y-1 min-w-0">
                <h3 className="text-sm font-semibold text-primary">
                  {t.onboardingStep2Title}
                </h3>
                <p className="text-xs text-muted leading-relaxed">
                  {t.onboardingStep2Desc}
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Period Progress Card */}
      <div className="card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <Calendar className="w-4 h-4 text-accent-text shrink-0" />
            <h3 className="font-bold text-sm text-primary">{t.periodProgressTitle}</h3>
            <span
              data-testid="overview-period-badge"
              className="text-xs px-2.5 py-0.5 rounded-full bg-accent-subtle text-accent-text font-semibold tabular-nums border border-accent-border"
            >
              {activePeriodLabel}
            </span>
          </div>

          <div
            data-testid="period-elapsed-indicator"
            className="text-xs text-muted font-medium tabular-nums flex items-center flex-wrap gap-1.5"
          >
            <span>{elapsedPrimary}</span>
            {elapsedSecondary && (
              <>
                <span aria-hidden="true">•</span>
                <span>{elapsedSecondary}</span>
              </>
            )}
            <span className="text-[11px] font-semibold text-accent-text ms-1">
              {formatDigits(progressPct, lang)}%
            </span>
          </div>
        </div>

        {/* Sleek Horizontal Period Progress Bar */}
        <div
          role="progressbar"
          aria-label={t.periodProgressTitle}
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          className="w-full h-2 rounded-full bg-sunken border border-subtle overflow-hidden"
        >
          <div
            className="h-full rounded-full bg-accent-solid transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* 3 Clean Tabular Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <div className="p-3 rounded-xl bg-elevated/60 border border-subtle flex items-center justify-between sm:block">
            <span className="text-[11px] text-muted block">{t.periodNetSavings}</span>
            <span
              data-testid="period-net-savings-value"
              className={`text-sm sm:text-base font-bold tabular-nums mt-0.5 block ${
                !hasOverview
                  ? 'text-muted'
                  : netSavingsKToman >= 0
                  ? 'text-income-text'
                  : 'text-expense-text'
              }`}
            >
              {hasOverview ? (
                <>
                  <bdi dir="ltr">
                    {`${netSavingsKToman > 0 ? '+' : ''}${formatKToman(netSavingsKToman, false, false, lang)}`}
                  </bdi>{' '}
                  <span className="text-[11px] font-medium text-muted">{currencyUnit}</span>
                </>
              ) : (
                t.dataUnavailableShort
              )}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-elevated/60 border border-subtle flex items-center justify-between sm:block">
            <span className="text-[11px] text-muted block">{t.dailyAvgSpend}</span>
            <span
              data-testid="daily-avg-spend-value"
              className={`text-sm sm:text-base font-bold tabular-nums mt-0.5 block ${
                hasOverview ? 'text-primary' : 'text-muted'
              }`}
            >
              {hasOverview ? (
                <>
                  {formatKToman(dailyAvgSpendKToman, false, true, lang)}{' '}
                  <span className="text-[10px] font-normal text-muted">{t.dailyAvgPerDay}</span>
                </>
              ) : (
                t.dataUnavailableShort
              )}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-elevated/60 border border-subtle flex items-center justify-between sm:block">
            <span className="text-[11px] text-muted block">{t.periodTxCount}</span>
            <span
              data-testid="period-tx-count-value"
              className={`text-sm sm:text-base font-bold tabular-nums mt-0.5 block ${
                periodTxCount !== null ? 'text-primary' : 'text-muted'
              }`}
            >
              {periodTxCount !== null
                ? formatDigits(periodTxCount, lang)
                : t.dataUnavailableShort}
            </span>
          </div>
        </div>
      </div>

      {/* Cards Overview & Recent Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
        {/* Registered Accounts Mini List */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-primary flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-accent-text" />
              <span>{t.registeredAccounts}</span>
            </h3>
            <button
              type="button"
              onClick={onOpenAddAccount}
              className="text-xs text-accent-text hover:underline flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.addCard}</span>
            </button>
          </div>

          <div className="space-y-2.5 sm:space-y-3">
            {paymentAccounts.length === 0 ? (
              <div className="p-5 rounded-xl bg-surface border border-subtle text-center text-xs text-muted">
                {t.onboardingNoAccountsYet}
              </div>
            ) : (
              paymentAccounts.slice(0, 3).map((acc) => (
                <div
                  key={acc.id}
                  className="p-3.5 rounded-xl bg-surface border border-subtle flex items-center justify-between hover:border-default transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-elevated border border-subtle flex items-center justify-center text-accent-text">
                      <CreditCard className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-primary block">{acc.name}</span>
                      <span className="text-[10px] text-muted tabular-nums">
                        {acc.card_last_4 ? `...${acc.card_last_4}` : acc.bank_name || 'Account'}
                      </span>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-primary tabular-nums">
                    {formatKToman(acc.balance_ktoman, false, true, lang)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Transactions List */}
        <div className="lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-primary flex items-center gap-2">
              <ListFilter className="w-4 h-4 text-accent-text" />
              <span>{t.recentTransactionsTitle}</span>
            </h3>
            <button
              type="button"
              onClick={onViewAllTransactions}
              className="text-xs text-accent-text hover:underline cursor-pointer tabular-nums"
            >
              {t.viewAll} ({formatDigits(viewAllCount, lang)})
            </button>
          </div>

          <div className="bg-surface border border-subtle rounded-xl overflow-hidden shadow-sm">
            {transactions.length === 0 ? (
              <div className="p-8 text-center text-muted text-xs">
                {t.noTransactionsOverview}
              </div>
            ) : (
              <div className="divide-y divide-separator">
                {transactions.slice(0, 6).map((tx) => (
                  <TransactionRowCard
                    key={tx.id}
                    transaction={tx}
                    lang={lang}
                    editable={isTransactionEditable(tx, paymentAccounts)}
                    matchedCategory={tx.category_id ? categoryById.get(tx.category_id) : undefined}
                    accounts={paymentAccounts}
                    onEdit={onEditTransaction}
                    onDelete={onDeleteTransaction}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Quick Charts Snapshot */}
      {(categoryDonut || cumulativeBurnData) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
          {categoryDonut && (
            <div className="card p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-sm text-primary flex items-center gap-2">
                  <PieChart className="w-4 h-4 text-accent-text" />
                  <span>{t.donutTitle}</span>
                </h4>
                <span className="text-[10px] text-muted hidden sm:inline">{t.donutDesc}</span>
              </div>
              <CategoryDonutChart
                data={categoryDonut}
                lang={lang}
                onSelectCategory={(catId, catName) => onSelectCategory(catId, catName)}
              />
            </div>
          )}

          {cumulativeBurnData && (
            <div className="card p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-sm text-primary flex items-center gap-2">
                  <Flame className="w-4 h-4 text-accent-text" />
                  <span>{t.burnTitle}</span>
                </h4>
                <span className="text-[10px] text-muted hidden sm:inline">{t.burnDesc}</span>
              </div>
              <CumulativeBurnChart data={cumulativeBurnData} lang={lang} />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
