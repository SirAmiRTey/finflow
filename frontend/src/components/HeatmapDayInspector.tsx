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
import { CategoryIcon } from './CategoryIcon';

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
        className="w-full max-w-lg bg-card border border-border/80 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh] animate-slide-up sm:animate-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-border/60 flex items-center justify-between bg-secondary/30 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-accent/15 border border-accent/30 text-accent flex items-center justify-center flex-shrink-0">
              <Calendar className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 id="heatmap-day-inspector-title" className="font-bold text-base text-foreground truncate">
                {t.dayInspectorTitle}
              </h3>
              <p className="text-xs text-muted-foreground font-mono truncate">
                {dateSubtitle}
                {data ? ` • ${formatDigits(data.transaction_count, lang)} ${t.txCount}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.drillClose}
            className="text-muted-foreground hover:text-foreground p-1.5 rounded-lg hover:bg-muted/50 cursor-pointer flex-shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {loading ? (
            <div className="py-14 flex flex-col items-center justify-center gap-2 text-muted-foreground text-xs">
              <Loader2 className="w-6 h-6 animate-spin text-accent" />
              <span>{t.dayInspectorLoading}</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-destructive/15 border border-destructive/30 text-destructive text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          ) : data ? (
            <>
              {/* Day Income / Expense / Net KPIs */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl bg-secondary/40 border border-border/60 text-center">
                  <span className="text-[10px] text-muted-foreground block">{t.dayInspectorIncome}</span>
                  <span className="text-xs sm:text-sm font-bold font-mono text-emerald-400 mt-1 block">
                    +{formatKToman(data.income_ktoman, false, true, lang)}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-secondary/40 border border-border/60 text-center">
                  <span className="text-[10px] text-muted-foreground block">{t.dayInspectorExpense}</span>
                  <span className="text-xs sm:text-sm font-bold font-mono text-destructive mt-1 block">
                    -{formatKToman(data.expense_ktoman, false, true, lang)}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-secondary/40 border border-border/60 text-center">
                  <span className="text-[10px] text-muted-foreground flex items-center justify-center gap-1">
                    <Scale className="w-3 h-3" />
                    <span>{t.dayInspectorNet}</span>
                  </span>
                  <span
                    className={`text-xs sm:text-sm font-bold font-mono mt-1 block ${
                      data.net_ktoman >= 0 ? 'text-emerald-400' : 'text-destructive'
                    }`}
                  >
                    {data.net_ktoman > 0 ? '+' : ''}
                    {formatKToman(data.net_ktoman, false, true, lang)}
                  </span>
                </div>
              </div>

              {/* Chronological Transactions */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">
                  {t.dayInspectorTxTitle} ({formatDigits(data.transactions.length, lang)})
                </h4>

                {data.transactions.length === 0 ? (
                  <div className="py-10 px-4 rounded-xl border border-dashed border-border text-center space-y-1.5">
                    <Calendar className="w-6 h-6 text-muted-foreground mx-auto opacity-70" />
                    <p className="text-xs text-muted-foreground">{t.dayInspectorEmpty}</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {data.transactions.map((tx) => {
                      const kind = resolveTxFlowKind(tx);
                      return (
                        <div
                          key={tx.id}
                          className="p-3 rounded-xl bg-secondary/35 border border-border/60 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div
                              className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 border border-border/50"
                              style={{
                                backgroundColor: tx.category_color ? `${tx.category_color}20` : undefined,
                                color: tx.category_color || '#00F0FF',
                              }}
                            >
                              <CategoryIcon icon={tx.category_icon} className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-foreground truncate">
                                {tx.description || tx.category_name || t.dayInspectorTitle}
                              </p>
                              <div className="flex items-center gap-2 mt-0.5 text-[10px] text-muted-foreground">
                                {tx.category_name && (
                                  <span className="px-1.5 py-0.5 rounded bg-background/70 border border-border/50">
                                    {tx.category_name}
                                  </span>
                                )}
                                {tx.transaction_time && (
                                  <span className="flex items-center gap-1 font-mono">
                                    <Clock className="w-2.5 h-2.5" />
                                    {formatDigits(tx.transaction_time.slice(0, 5), lang)}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div
                            className={`text-end font-mono font-bold text-xs flex items-center gap-1 flex-shrink-0 ${
                              kind === 'INCOME'
                                ? 'text-emerald-400'
                                : kind === 'TRANSFER'
                                ? 'text-sky-400'
                                : 'text-destructive'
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
