import React from 'react';
import { Calendar, Phone, ArrowUpRight, ArrowDownLeft, CheckCircle2, PlusCircle, Briefcase } from 'lucide-react';
import { DebtDTO } from '../lib/api';
import { formatDigits, formatKToman } from '../lib/currency';
import { Language, translations } from '../lib/i18n';

interface DebtItemProps {
  debt: DebtDTO;
  onOpenSettle: (debt: DebtDTO) => void;
  onOpenTopUp?: (debt: DebtDTO) => void;
  lang?: Language;
}

export const DebtItem: React.FC<DebtItemProps> = ({ debt, onOpenSettle, onOpenTopUp, lang = 'en' }) => {
  const t = translations[lang];
  const isReceivable = debt.type === 'RECEIVABLE';
  const isSettled = debt.status === 'SETTLED' || debt.remaining_amount_irr === 0;
  const isServiceIncome = isReceivable && debt.origin_type === 'SERVICE_INCOME';

  // Percentage settled
  const settledRatio = Math.round(
    ((debt.total_amount_irr - debt.remaining_amount_irr) / (debt.total_amount_irr || 1)) * 100
  );

  return (
    <div
      className={`p-4 sm:p-5 rounded-2xl bg-card border transition-all ${
        isSettled
          ? 'border-border/60 opacity-80'
          : isReceivable
          ? 'border-accent/30 hover:border-accent/60'
          : 'border-amber-500/30 hover:border-amber-500/60'
      }`}
    >
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="space-y-1.5 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`p-1.5 rounded-lg flex-shrink-0 ${
                isReceivable
                  ? isServiceIncome
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-accent/15 text-accent-light'
                  : 'bg-amber-500/15 text-amber-400'
              }`}
            >
              {isServiceIncome ? (
                <Briefcase className="w-4 h-4" />
              ) : isReceivable ? (
                <ArrowDownLeft className="w-4 h-4" />
              ) : (
                <ArrowUpRight className="w-4 h-4" />
              )}
            </span>
            <h4 className="font-bold text-sm text-foreground flex items-center gap-1.5 flex-wrap">
              <span>{debt.contact_name}</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                  isReceivable
                    ? 'bg-accent/10 text-accent-light border-accent/30'
                    : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                }`}
              >
                {isReceivable ? t.receivableBadge : t.payableBadge}
              </span>
              {isReceivable && (
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                    isServiceIncome
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                      : 'bg-secondary text-muted-foreground border-border/60'
                  }`}
                >
                  {isServiceIncome ? t.serviceIncomeBadge : t.directOutflowBadge}
                </span>
              )}
              {isServiceIncome && debt.income_category_name && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-secondary/80 text-muted-foreground border border-border/40">
                  {debt.income_category_name}
                </span>
              )}
            </h4>
          </div>

          <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs text-muted-foreground pt-0.5">
            {debt.contact_phone && (
              <span className="flex items-center gap-1 font-mono">
                <Phone className="w-3 h-3" />
                <span>{formatDigits(debt.contact_phone, lang)}</span>
              </span>
            )}
            {debt.jalali_due_date && (
              <span className="flex items-center gap-1 font-mono">
                <Calendar className="w-3 h-3" />
                <span>{t.dueDateLabel}: {formatDigits(debt.jalali_due_date, lang)}</span>
              </span>
            )}
            {debt.notes && <span className="line-clamp-1">{debt.notes}</span>}
          </div>
        </div>

        {/* Amount & Actions */}
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto justify-between sm:justify-end border-t sm:border-t-0 pt-3 sm:pt-0 border-border/40">
          <div className="text-start sm:text-end">
            <span className="text-[10px] text-muted-foreground block">{t.remainingLabel}</span>
            <span
              className={`text-base font-bold font-mono ${
                isSettled ? 'text-muted-foreground line-through' : isReceivable ? 'text-accent-light' : 'text-amber-400'
              }`}
            >
              {formatKToman(debt.remaining_amount_ktoman, false, true, lang)}
            </span>
            <span className="text-[10px] text-muted-foreground block">
              {t.totalLabel} {formatKToman(debt.total_amount_ktoman, false, true, lang)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {onOpenTopUp && (
              <button
                type="button"
                onClick={() => onOpenTopUp(debt)}
                className="btn-secondary text-xs py-1.5 px-2.5 cursor-pointer flex items-center gap-1 hover:border-accent/50"
                title={t.topupModalTitle}
              >
                <PlusCircle className="w-3.5 h-3.5 text-accent" />
                <span>{t.topupBtn}</span>
              </button>
            )}

            {!isSettled ? (
              <button
                type="button"
                onClick={() => onOpenSettle(debt)}
                className="btn-primary text-xs py-1.5 px-3 cursor-pointer flex items-center gap-1 shadow-glow"
              >
                <span>{t.settleBtn}</span>
              </button>
            ) : (
              <div className="flex items-center gap-1 text-xs text-accent-light bg-accent/10 px-2.5 py-1.5 rounded-lg border border-accent/20">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{t.settledStatus}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="mt-3.5 pt-2.5 border-t border-border/40 flex items-center gap-3">
        <div className="flex-1 h-2 bg-muted/60 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              isServiceIncome ? 'bg-emerald-500' : isReceivable ? 'bg-accent' : 'bg-amber-500'
            }`}
            style={{ width: `${Math.min(100, Math.max(0, settledRatio))}%` }}
          />
        </div>
        <span className="text-[11px] font-mono text-muted-foreground font-semibold">
          {formatDigits(settledRatio, lang)}% {t.repaidRatio}
        </span>
      </div>
    </div>
  );
};
