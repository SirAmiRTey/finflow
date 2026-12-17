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
import { api, CategoryDrillDTO } from '../lib/api';
import { formatDigits, formatKToman } from '../lib/currency';
import { formatJalaliMonthName } from '../lib/jalali';
import { Language, translations } from '../lib/i18n';
import { CategoryIcon } from './CategoryIcon';

export interface CategoryDrillDrawerProps {
  isOpen: boolean;
  categoryId: string | null;
  year: number;
  month: number;
  onClose: () => void;
  lang?: Language;
}

export const CategoryDrillDrawer: React.FC<CategoryDrillDrawerProps> = ({
  isOpen,
  categoryId,
  year,
  month,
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
        const res = await api.getCategoryDrill(categoryId, year, month);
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
  }, [isOpen, categoryId, year, month]);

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

  const periodLabel = data?.period_label || formatJalaliMonthName(year, month, lang);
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
        className="w-full sm:w-[440px] h-full bg-card border-s border-border/80 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-border/60 flex items-center justify-between bg-secondary/30 flex-shrink-0">
          {data ? (
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 border border-border/60"
                style={{
                  backgroundColor: data.category.color ? `${data.category.color}20` : undefined,
                  color: data.category.color || '#00F0FF',
                }}
              >
                <CategoryIcon icon={data.category.icon} className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 id="category-drill-title" className="font-bold text-base text-foreground truncate">
                    {data.category.name}
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      isIncomeCategory
                        ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                        : 'bg-destructive/15 text-destructive border border-destructive/30'
                    }`}
                  >
                    {isIncomeCategory ? t.typeIncome : t.typeExpense}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {t.drillTitle} • {formatDigits(periodLabel, lang)}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <Layers className="w-5 h-5 text-accent" />
              <div>
                <h3 id="category-drill-title" className="font-bold text-base text-foreground">
                  {t.drillTitle}
                </h3>
                <p className="text-xs text-muted-foreground">{formatDigits(periodLabel, lang)}</p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label={t.drillClose}
            className="text-muted-foreground hover:text-foreground p-1.5 rounded-lg hover:bg-muted/50 cursor-pointer flex-shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-muted-foreground text-xs">
              <Loader2 className="w-6 h-6 animate-spin text-accent" />
              <span>{t.drillLoading}</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-destructive/15 border border-destructive/30 text-destructive text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          ) : data ? (
            <>
              {/* KPI Row */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-secondary/40 border border-border/60">
                  <span className="text-[11px] text-muted-foreground block">{t.drillTotalSpent}</span>
                  <span className="text-base font-bold font-mono text-foreground mt-1 block">
                    {formatKToman(data.total_ktoman, false, true, lang)}
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-secondary/40 border border-border/60">
                  <span className="text-[11px] text-muted-foreground block">{t.drillTxCount}</span>
                  <span className="text-base font-bold font-mono text-accent mt-1 block">
                    {formatDigits(data.transaction_count, lang)}
                  </span>
                </div>
              </div>

              {/* Budget Cap Progress */}
              <div className="p-4 rounded-xl bg-secondary/30 border border-border/60 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-foreground flex items-center gap-1.5">
                    <Target className="w-4 h-4 text-accent" />
                    <span>{t.drillBudgetUsage}</span>
                  </span>
                  {hasBudget && budgetPct !== null && (
                    <span
                      className={`font-mono font-bold ${
                        budgetPct >= 100
                          ? 'text-destructive'
                          : budgetPct >= 80
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                      }`}
                    >
                      {formatDigits(budgetPct.toFixed(1), lang)}%
                    </span>
                  )}
                </div>

                {hasBudget && data.budget_cap_ktoman ? (
                  <>
                    <div className="w-full h-2 rounded-full bg-background overflow-hidden border border-border/50">
                      <div
                        className={`h-full rounded-full transition-all ${
                          (budgetPct ?? 0) >= 100
                            ? 'bg-destructive'
                            : (budgetPct ?? 0) >= 80
                            ? 'bg-amber-400'
                            : 'bg-accent'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(0, budgetPct ?? 0))}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono">
                      <span>
                        {t.budgetSpentLabel}: {formatKToman(data.total_ktoman, false, true, lang)}
                      </span>
                      <span>
                        {t.drillBudgetCap}: {formatKToman(data.budget_cap_ktoman, false, true, lang)}
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="text-[11px] text-muted-foreground">{t.drillNoBudget}</p>
                )}
              </div>

              {/* Chronological Transactions */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">
                    {t.drillTransactionsTitle} ({formatDigits(data.transactions.length, lang)})
                  </h4>
                </div>

                {data.transactions.length === 0 ? (
                  <div className="py-10 px-4 rounded-xl border border-dashed border-border text-center space-y-1.5">
                    <Receipt className="w-6 h-6 text-muted-foreground mx-auto opacity-70" />
                    <p className="text-xs text-muted-foreground">{t.drillEmpty}</p>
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
                          className="p-3 rounded-xl bg-secondary/35 border border-border/60 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-foreground truncate">
                              {tx.description || data.category.name}
                            </p>
                            <div className="flex items-center gap-2 mt-1 text-[11px] text-muted-foreground">
                              <span className="font-mono px-1.5 py-0.5 rounded bg-background/70 border border-border/50 text-[10px]">
                                {formatDigits(tx.jalali_date, lang)}
                              </span>
                              {bankEntry?.account_name && (
                                <span className="flex items-center gap-1 truncate text-[10px]">
                                  <CreditCard className="w-3 h-3 flex-shrink-0" />
                                  <span className="truncate">{bankEntry.account_name}</span>
                                </span>
                              )}
                            </div>
                          </div>
                          <div
                            className={`text-end font-mono font-bold text-xs flex items-center gap-1 flex-shrink-0 ${
                              isIncomeCategory ? 'text-emerald-400' : 'text-destructive'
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
        <div className="px-6 py-3.5 border-t border-border/60 bg-secondary/20 flex justify-end flex-shrink-0">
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
