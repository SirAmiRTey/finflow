import React, { useState, useEffect } from 'react';
import {
  X,
  Calendar,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowRightLeft,
  Clock,
  AlertCircle,
  Loader2,
  Scale,
} from 'lucide-react';
import { api, HeatmapDayDTO, TransactionDTO } from '../lib/api';
import { formatDigits, formatKToman } from '../lib/currency';
import { formatJalaliMonthName } from '../lib/jalali';
import { Language, translations } from '../lib/i18n';
import { CategoryBadge } from './CategoryBadge';

export interface HeatmapDayInspectorProps {
  isOpen: boolean;
  day: number | null;
  year: number;
  month: number;
  onClose: () => void;
  lang?: Language;
}

function resolveTxFlowKind(tx: TransactionDTO): 'EXPENSE' | 'INCOME' | 'TRANSFER' {
  const entries = tx.entries || [];
  const hasExpense = entries.some((e) => (e.account_type || '').toUpperCase() === 'EXPENSE');
  if (hasExpense) return 'EXPENSE';
  const hasIncome = entries.some((e) => (e.account_type || '').toUpperCase() === 'INCOME');
  if (hasIncome) return 'INCOME';
  return 'TRANSFER';
}

export const HeatmapDayInspector: React.FC<HeatmapDayInspectorProps> = ({
  isOpen,
  day,
  year,
  month,
  onClose,
  lang = 'en',
}) => {
  const t = translations[lang];
  const [data, setData] = useState<HeatmapDayDTO | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || day === null) return;
    let cancelled = false;

    const loadDay = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await api.getHeatmapDay(day, year, month);
        if (!cancelled) {
          setData(res);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load day transactions.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadDay();
    return () => {
      cancelled = true;
    };
  }, [isOpen, day, year, month]);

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

  if (!isOpen || day === null) return null;

  const dateSubtitle = data?.jalali_date
    ? formatDigits(data.jalali_date, lang)
    : `${t.dayLabel} ${formatDigits(day, lang)} • ${formatJalaliMonthName(year, month, lang)}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="heatmap-day-inspector-title"
      dir={lang === 'fa' ? 'rtl' : 'ltr'}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-surface border border-default rounded-t-3xl sm:rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[88dvh] animate-slide-up sm:animate-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-separator flex items-center justify-between bg-elevated/40 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-accent-subtle border border-accent-border text-accent-text flex items-center justify-center shrink-0">
              <Calendar className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 id="heatmap-day-inspector-title" className="font-semibold text-base text-primary truncate">
                {t.dayInspectorTitle}
              </h3>
              <p className="text-xs text-muted tabular-nums truncate">
                {dateSubtitle}
                {data ? ` • ${formatDigits(data.transaction_count, lang)} ${t.txCount}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.drillClose}
            className="text-muted hover:text-primary p-1.5 rounded-lg hover:bg-hover cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {loading ? (
            <div className="py-14 flex flex-col items-center justify-center gap-2 text-muted text-xs">
              <Loader2 className="w-6 h-6 animate-spin text-accent-text" />
              <span>{t.dayInspectorLoading}</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-expense-subtle border border-expense-border text-expense-text text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : data ? (
            <>
              {/* Day Income / Expense / Net KPIs */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl bg-sunken border border-subtle text-center">
                  <span className="text-[10px] text-muted block">{t.dayInspectorIncome}</span>
                  <span className="text-xs sm:text-sm font-bold tabular-nums text-income-text mt-1 block">
                    +{formatKToman(data.income_ktoman, false, true, lang)}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-sunken border border-subtle text-center">
                  <span className="text-[10px] text-muted block">{t.dayInspectorExpense}</span>
                  <span className="text-xs sm:text-sm font-bold tabular-nums text-expense-text mt-1 block">
                    -{formatKToman(data.expense_ktoman, false, true, lang)}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-sunken border border-subtle text-center">
                  <span className="text-[10px] text-muted flex items-center justify-center gap-1">
                    <Scale className="w-3 h-3" />
                    <span>{t.dayInspectorNet}</span>
                  </span>
                  <span
                    className={`text-xs sm:text-sm font-bold tabular-nums mt-1 block ${
                      data.net_ktoman >= 0 ? 'text-income-text' : 'text-expense-text'
                    }`}
                  >
                    {data.net_ktoman > 0 ? '+' : ''}
                    {formatKToman(data.net_ktoman, false, true, lang)}
                  </span>
                </div>
              </div>

              {/* Chronological Transactions */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold text-secondary">
                  {t.dayInspectorTxTitle} ({formatDigits(data.transactions.length, lang)})
                </h4>

                {data.transactions.length === 0 ? (
                  <div className="py-10 px-4 rounded-xl border border-dashed border-default text-center space-y-1.5">
                    <Calendar className="w-6 h-6 text-muted mx-auto opacity-70" />
                    <p className="text-xs text-muted">{t.dayInspectorEmpty}</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {data.transactions.map((tx) => {
                      const kind = resolveTxFlowKind(tx);
                      const subtitleParts = [
                        tx.category_name,
                        tx.transaction_time ? formatDigits(tx.transaction_time.slice(0, 5), lang) : null,
                      ].filter(Boolean);

                      return (
                        <div
                          key={tx.id}
                          className="p-3 rounded-xl bg-sunken border border-subtle flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <CategoryBadge
                              name={tx.description || tx.category_name || t.dayInspectorTitle}
                              categoryName={tx.category_name}
                              icon={tx.category_icon}
                              color={tx.category_color}
                              subtitle={subtitleParts.length > 0 ? subtitleParts.join(' • ') : null}
                              size="sm"
                              lang={lang}
                            />
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {tx.transaction_time && (
                              <span className="sr-only">
                                <Clock className="w-2.5 h-2.5" />
                                {formatDigits(tx.transaction_time.slice(0, 5), lang)}
                              </span>
                            )}
                            <div
                              className={`text-end tabular-nums font-bold text-xs flex items-center gap-1 ${
                                kind === 'INCOME'
                                  ? 'text-income-text'
                                  : kind === 'TRANSFER'
                                  ? 'text-accent-text'
                                  : 'text-expense-text'
                              }`}
                            >
                              {kind === 'INCOME' ? (
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              ) : kind === 'TRANSFER' ? (
                                <ArrowRightLeft className="w-3.5 h-3.5" />
                              ) : (
                                <ArrowDownLeft className="w-3.5 h-3.5" />
                              )}
                              <span>{formatKToman(tx.amount_ktoman, false, true, lang)}</span>
                            </div>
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
