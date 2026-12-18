import React from 'react';
import {
  Wallet,
  ArrowUpRight,
  ArrowDownLeft,
  ShieldCheck,
  Calendar,
  CreditCard,
  Plus,
  ListFilter,
  Trash2,
  Pencil,
  PieChart,
  Flame,
} from 'lucide-react';
import {
  AccountDTO,
  AnalyticsOverviewDTO,
  BalanceSheetDTO,
  BudgetRunwayDTO,
  CategoryDonutDTO,
  CumulativeBurnDTO,
  getRangePeriodLabel,
  TimeRange,
  TransactionDTO,
} from '../../lib/api';
import { formatDigits, formatKToman } from '../../lib/currency';
import { Language, translations } from '../../lib/i18n';
import { CategoryDonutChart } from '../CategoryDonutChart';
import { CumulativeBurnChart } from '../CumulativeBurnChart';
import { CategoryBadge } from '../CategoryBadge';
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
  transactions: TransactionDTO[];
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
  transactions,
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

  const monthlyInflowKToman = analyticsOverview?.income_ktoman ?? 0;
  const monthlyOutflowKToman = analyticsOverview?.expense_ktoman ?? 0;
  const isBalanced = balanceSheet?.is_balanced ?? true;

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in">
      {/* Top KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* KPI 1: Liquid Net Worth */}
        <div className="card p-4 sm:p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted">{t.liquidNetWorth}</span>
            <div className="w-7 h-7 rounded-lg bg-accent-subtle border border-accent-border text-accent-text flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold text-accent-text tabular-nums">
              {balanceSheet
                ? formatKToman(balanceSheet.liquid_net_worth_ktoman, false, true, lang)
                : formatKToman(0, false, true, lang)}
            </div>
            <span className="text-[11px] text-muted">{t.liquidNetWorthDesc}</span>
          </div>
        </div>

        {/* KPI 2: Period Inflow (from /analytics/overview) */}
        <div className="card p-4 sm:p-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-xs text-muted truncate">{t.monthlyInflow}</span>
              <span
                data-testid="overview-inflow-period"
                className="text-[10px] px-1.5 py-0.5 rounded-full bg-elevated border border-subtle text-muted tabular-nums whitespace-nowrap"
              >
                {activePeriodLabel}
              </span>
            </div>
            <div className="w-7 h-7 rounded-lg bg-income-subtle border border-income-border text-income-text flex items-center justify-center shrink-0">
              <ArrowUpRight className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold text-income-text tabular-nums" data-testid="monthly-inflow-value">
              {formatKToman(monthlyInflowKToman, false, true, lang)}
            </div>
            <span className="text-[11px] text-muted">{t.monthlyInflowDesc}</span>
          </div>
        </div>

        {/* KPI 3: Period Outflow (from /analytics/overview) */}
        <div className="card p-4 sm:p-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-xs text-muted truncate">{t.monthlyOutflow}</span>
              <span
                data-testid="overview-outflow-period"
                className="text-[10px] px-1.5 py-0.5 rounded-full bg-elevated border border-subtle text-muted tabular-nums whitespace-nowrap"
              >
                {activePeriodLabel}
              </span>
            </div>
            <div className="w-7 h-7 rounded-lg bg-expense-subtle border border-expense-border text-expense-text flex items-center justify-center shrink-0">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold text-expense-text tabular-nums" data-testid="monthly-outflow-value">
              {formatKToman(monthlyOutflowKToman, false, true, lang)}
            </div>
            <span className="text-[11px] text-muted">{t.monthlyOutflowDesc}</span>
          </div>
        </div>

        {/* KPI 4: Double-Entry Ledger Status */}
        <div className="card p-4 sm:p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted">{t.ledgerIntegrity}</span>
            <div className="w-7 h-7 rounded-lg bg-accent-subtle border border-accent-border text-accent-text flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold text-accent-text flex items-center gap-1.5 tabular-nums">
              <span>{formatDigits('100%', lang)}</span>
              <span className={`text-xs ${isBalanced ? 'text-muted' : 'text-expense-text'}`}>
                {isBalanced ? t.balanced : t.imbalanced}
              </span>
            </div>
            <span className="text-[11px] text-muted">
              Assets = Liabilities + Equity
            </span>
          </div>
        </div>
      </div>

      {/* Quick Runway & Period Alert Bar */}
      <div className="card p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <Calendar className="w-5 h-5 text-accent-text" />
            <h3 className="font-bold text-sm text-primary flex items-center gap-1.5">
              <span>{t.jalaliPeriodTitle}</span>
            </h3>
            <span
              data-testid="overview-period-badge"
              className="text-xs px-2.5 py-0.5 rounded-full bg-accent-subtle text-accent-text font-semibold tabular-nums border border-accent-border"
            >
              {activePeriodLabel}
            </span>
          </div>
          <p className="text-xs text-muted">{t.jalaliPeriodDesc}</p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
          {analyticsOverview && (
            <>
              <div>
                <span className="text-muted block text-[10px]">{t.monthlyNetSavings}</span>
                <span
                  className={`font-bold tabular-nums ${
                    analyticsOverview.net_savings_ktoman >= 0 ? 'text-income-text' : 'text-expense-text'
                  }`}
                >
                  {formatKToman(analyticsOverview.net_savings_ktoman, false, true, lang)}
                </span>
              </div>
              <div>
                <span className="text-muted block text-[10px]">{t.monthlyTxCount}</span>
                <span className="font-bold text-primary tabular-nums">
                  {formatDigits(analyticsOverview.transaction_count, lang)}
                </span>
              </div>
            </>
          )}
          {budgetRunway && (
            <>
              <div>
                <span className="text-muted block text-[10px]">{t.daysRemaining}</span>
                <span className="font-bold text-primary tabular-nums">
                  {formatDigits(budgetRunway.days_remaining, lang)}{' '}
                  {t.daysInMonth.replace('{total}', formatDigits(budgetRunway.days_in_month, lang))}
                </span>
              </div>
              <div>
                <span className="text-muted block text-[10px]">{t.burnVelocityIndex}</span>
                <span
                  className={`font-bold tabular-nums ${
                    budgetRunway.burn_velocity_index > 1.05 ? 'text-expense-text' : 'text-income-text'
                  }`}
                >
                  {formatDigits(budgetRunway.burn_velocity_index, lang)}
                </span>
              </div>
            </>
          )}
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
            {paymentAccounts.slice(0, 3).map((acc) => (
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
            ))}
          </div>
        </div>

        {/* Recent Transactions Table */}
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
              {t.viewAll} ({formatDigits(transactions.length, lang)})
            </button>
          </div>

          <div className="bg-surface border border-subtle rounded-xl overflow-hidden shadow-sm">
            {transactions.length === 0 ? (
              <div className="p-8 text-center text-muted text-xs">
                {t.noTransactionsOverview}
              </div>
            ) : (
              <div className="divide-y divide-separator">
                {transactions.slice(0, 6).map((tx) => {
                  const editable = isTransactionEditable(tx, paymentAccounts);
                  return (
                    <div
                      key={tx.id}
                      className="p-3 sm:p-3.5 flex items-center justify-between hover:bg-hover/40 transition-colors gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span className="text-[10px] sm:text-[11px] text-muted flex-shrink-0 tabular-nums">
                          {formatDigits(tx.jalali_date, lang)}
                        </span>
                        <div className="min-w-0 flex-1 space-y-1">
                          <span className="text-xs font-semibold text-primary block truncate">
                            {tx.description}
                          </span>
                          <div className="flex items-center gap-2 flex-wrap">
                            <CategoryBadge
                              name={tx.category_name || (lang === 'fa' ? 'عمومی' : 'General')}
                              icon={tx.category_icon}
                              color={tx.category_color}
                              size="sm"
                              lang={lang}
                            />
                            <span className="text-[10px] text-muted">
                              • {tx.source === 'SMS_PARSER' ? t.sourceSms : t.sourceManual}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
                        <span className="text-xs font-bold text-primary tabular-nums">
                          {formatKToman(tx.amount_ktoman, false, true, lang)}
                        </span>
                        {editable && (
                          <button
                            type="button"
                            onClick={() => onEditTransaction(tx)}
                            className="text-muted hover:text-accent-text p-1 rounded transition-colors cursor-pointer"
                            title={t.editTxTooltip}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteTransaction(tx.id)}
                          className="text-muted hover:text-expense-text p-1 rounded transition-colors cursor-pointer"
                          title={t.deleteTxTooltip}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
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
                <span className="text-[10px] text-muted hidden sm:inline">
                  {t.donutDesc}
                </span>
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
                <span className="text-[10px] text-muted hidden sm:inline">
                  {t.burnDesc}
                </span>
              </div>
              <CumulativeBurnChart data={cumulativeBurnData} lang={lang} />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
