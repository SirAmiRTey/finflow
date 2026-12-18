import React, { useState, useEffect } from 'react';
import {
  X,
  Layers,
  Receipt,
  CreditCard,
  AlertCircle,
  Loader2,
  ArrowDownLeft,
  ArrowUpRight,
  Target,
} from 'lucide-react';
import { api, CategoryDrillDTO, getRangePeriodLabel, TimeRange } from '../lib/api';
import { formatDigits, formatKToman } from '../lib/currency';
import { Language, translations } from '../lib/i18n';
import { CategoryBadge } from './CategoryBadge';

export interface CategoryDrillDrawerProps {
  isOpen: boolean;
  categoryId: string | null;
  year: number;
  month: number;
  range?: TimeRange;
  onClose: () => void;
  lang?: Language;
}

export const CategoryDrillDrawer: React.FC<CategoryDrillDrawerProps> = ({
  isOpen,
  categoryId,
  year,
  month,
  range = 'month',
  onClose,
  lang = 'en',
}) => {
  const t = translations[lang];
  const [data, setData] = useState<CategoryDrillDTO | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !categoryId) return;
    let cancelled = false;

    const loadDrill = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await api.getCategoryDrill(
          categoryId,
          range === 'month' ? year : undefined,
          range === 'month' ? month : undefined,
          range
        );
        if (!cancelled) {
          setData(res);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load category breakdown.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadDrill();
    return () => {
      cancelled = true;
    };
  }, [isOpen, categoryId, year, month, range]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !categoryId) return null;

  const periodLabel = getRangePeriodLabel(range, year, month, lang);
  const budgetPct = data?.budget_percentage ?? null;
  const hasBudget =
    data?.budget_cap_ktoman !== null &&
    data?.budget_cap_ktoman !== undefined &&
    data.budget_cap_ktoman > 0;
  const isIncomeCategory = (data?.category.type || '').toUpperCase() === 'INCOME';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="category-drill-title"
      dir={lang === 'fa' ? 'rtl' : 'ltr'}
      onClick={onClose}
    >
      <div
        className="w-full sm:w-[440px] h-full bg-surface border-s border-default shadow-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-separator flex items-center justify-between gap-3 bg-elevated/40 shrink-0">
          {data ? (
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div id="category-drill-title" className="min-w-0 flex-1">
                <CategoryBadge
                  name={data.category.name}
                  categoryName={data.category.name}
                  icon={data.category.icon}
                  color={data.category.color}
                  subtitle={`${t.drillTitle} • ${formatDigits(periodLabel, lang)}`}
                  size="md"
                  lang={lang}
                />
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${
                  isIncomeCategory
                    ? 'bg-income-subtle text-income-text border-income-border'
                    : 'bg-expense-subtle text-expense-text border-expense-border'
                }`}
              >
                {isIncomeCategory ? t.typeIncome : t.typeExpense}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <Layers className="w-5 h-5 text-accent-text" />
              <div>
                <h3 id="category-drill-title" className="font-semibold text-base text-primary">
                  {t.drillTitle}
                </h3>
                <p className="text-xs text-muted">{formatDigits(periodLabel, lang)}</p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label={t.drillClose}
            className="text-muted hover:text-primary p-1.5 rounded-lg hover:bg-hover cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-muted text-xs">
              <Loader2 className="w-6 h-6 animate-spin text-accent-text" />
              <span>{t.drillLoading}</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-expense-subtle border border-expense-border text-expense-text text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : data ? (
            <>
              {/* KPI Row */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-sunken border border-subtle">
                  <span className="text-[11px] text-muted block">{t.drillTotalSpent}</span>
                  <span className="text-base font-bold tabular-nums text-primary mt-1 block">
                    {formatKToman(data.total_ktoman, false, true, lang)}
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-sunken border border-subtle">
                  <span className="text-[11px] text-muted block">{t.drillTxCount}</span>
                  <span className="text-base font-bold tabular-nums text-accent-text mt-1 block">
                    {formatDigits(data.transaction_count, lang)}
                  </span>
                </div>
              </div>

              {/* Budget Cap Progress */}
              <div className="p-4 rounded-xl bg-sunken border border-subtle space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-primary flex items-center gap-1.5">
                    <Target className="w-4 h-4 text-accent-text" />
                    <span>{t.drillBudgetUsage}</span>
                  </span>
                  {hasBudget && budgetPct !== null && (
                    <span
                      className={`tabular-nums font-bold ${
                        budgetPct >= 100
                          ? 'text-expense-text'
                          : budgetPct >= 80
                          ? 'text-warning-text'
                          : 'text-income-text'
                      }`}
                    >
                      {formatDigits(budgetPct.toFixed(1), lang)}%
                    </span>
                  )}
                </div>

                {hasBudget && data.budget_cap_ktoman ? (
                  <>
                    <div className="w-full h-2 rounded-full bg-surface overflow-hidden border border-subtle">
                      <div
                        className={`h-full rounded-full transition-all ${
                          (budgetPct ?? 0) >= 100
                            ? 'bg-expense-solid'
                            : (budgetPct ?? 0) >= 80
                            ? 'bg-warning-solid'
                            : 'bg-accent-solid'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(0, budgetPct ?? 0))}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-muted tabular-nums">
                      <span>
                        {t.budgetSpentLabel}: {formatKToman(data.total_ktoman, false, true, lang)}
                      </span>
                      <span>
                        {t.drillBudgetCap}: {formatKToman(data.budget_cap_ktoman, false, true, lang)}
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="text-[11px] text-muted">{t.drillNoBudget}</p>
                )}
              </div>

              {/* Chronological Transactions */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-secondary">
                    {t.drillTransactionsTitle} ({formatDigits(data.transactions.length, lang)})
                  </h4>
                </div>

                {data.transactions.length === 0 ? (
                  <div className="py-10 px-4 rounded-xl border border-dashed border-default text-center space-y-1.5">
                    <Receipt className="w-6 h-6 text-muted mx-auto opacity-70" />
                    <p className="text-xs text-muted">{t.drillEmpty}</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {data.transactions.map((tx) => {
                      const bankEntry = tx.entries?.find(
                        (e) => (e.account_type || '').toUpperCase() === 'ASSET'
                      );
                      return (
                        <div
                          key={tx.id}
                          className="p-3 rounded-xl bg-sunken border border-subtle flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-primary truncate">
                              {tx.description || data.category.name}
                            </p>
                            <div className="flex items-center gap-2 mt-1 text-[11px] text-muted">
                              <span className="tabular-nums px-1.5 py-0.5 rounded bg-elevated border border-subtle text-[10px] text-secondary">
                                {formatDigits(tx.jalali_date, lang)}
                              </span>
                              {bankEntry?.account_name && (
                                <span className="flex items-center gap-1 truncate text-[10px]">
                                  <CreditCard className="w-3 h-3 shrink-0" />
                                  <span className="truncate">{bankEntry.account_name}</span>
                                </span>
                              )}
                            </div>
                          </div>
                          <div
                            className={`text-end tabular-nums font-bold text-xs flex items-center gap-1 shrink-0 ${
                              isIncomeCategory ? 'text-income-text' : 'text-expense-text'
                            }`}
                          >
                            {isIncomeCategory ? (
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            ) : (
                              <ArrowDownLeft className="w-3.5 h-3.5" />
                            )}
                            <span>{formatKToman(tx.amount_ktoman, false, true, lang)}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-separator bg-elevated/30 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary text-xs py-2 px-5 cursor-pointer"
          >
            {t.drillClose}
          </button>
        </div>
      </div>
    </div>
  );
};
