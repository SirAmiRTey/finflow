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
      className={`p-4 sm:p-5 rounded-2xl bg-surface border transition-colors ${
        isSettled
          ? 'border-subtle opacity-80'
          : isReceivable
          ? 'border-accent-border hover:border-accent-solid'
          : 'border-warning-border hover:border-warning-solid'
      }`}
    >
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="space-y-1.5 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`p-1.5 rounded-lg flex-shrink-0 border ${
                isReceivable
                  ? isServiceIncome
                    ? 'bg-income-subtle border-income-border text-income-text'
                    : 'bg-accent-subtle border-accent-border text-accent-text'
                  : 'bg-warning-subtle border-warning-border text-warning-text'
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
            <h4 className="font-bold text-sm text-primary flex items-center gap-1.5 flex-wrap">
              <span>{debt.contact_name}</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-semibold border ${
                  isReceivable
                    ? 'bg-accent-subtle text-accent-text border-accent-border'
                    : 'bg-warning-subtle text-warning-text border-warning-border'
                }`}
              >
                {isReceivable ? t.receivableBadge : t.payableBadge}
              </span>
              {isReceivable && (
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-semibold border ${
                    isServiceIncome
                      ? 'bg-income-subtle text-income-text border-income-border'
                      : 'bg-elevated text-secondary border-subtle'
                  }`}
                >
                  {isServiceIncome ? t.serviceIncomeBadge : t.directOutflowBadge}
                </span>
              )}
              {isServiceIncome && debt.income_category_name && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-elevated text-muted border border-subtle">
                  {debt.income_category_name}
                </span>
              )}
            </h4>
          </div>

          <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs text-muted pt-0.5">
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
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto justify-between sm:justify-end border-t sm:border-t-0 pt-3 sm:pt-0 border-separator">
          <div className="text-start sm:text-end">
            <span className="text-[10px] text-muted block">{t.remainingLabel}</span>
            <span
              className={`text-base font-bold font-mono tabular-nums ${
                isSettled ? 'text-muted line-through' : isReceivable ? 'text-accent-text' : 'text-warning-text'
              }`}
            >
              {formatKToman(debt.remaining_amount_ktoman, false, true, lang)}
            </span>
            <span className="text-[10px] text-muted block tabular-nums">
              {t.totalLabel} {formatKToman(debt.total_amount_ktoman, false, true, lang)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {onOpenTopUp && (
              <button
                type="button"
                onClick={() => onOpenTopUp(debt)}
                className="btn-secondary text-xs py-1.5 px-2.5 cursor-pointer flex items-center gap-1"
                title={t.topupModalTitle}
              >
                <PlusCircle className="w-3.5 h-3.5 text-accent-text" />
                <span>{t.topupBtn}</span>
              </button>
            )}

            {!isSettled ? (
              <button
                type="button"
                onClick={() => onOpenSettle(debt)}
                className="btn-secondary text-xs py-1.5 px-3 cursor-pointer flex items-center gap-1 border-accent-border text-accent-text hover:bg-accent-subtle"
              >
                <span>{t.settleBtn}</span>
              </button>
            ) : (
              <div className="flex items-center gap-1 text-xs text-income-text bg-income-subtle px-2.5 py-1.5 rounded-lg border border-income-border">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{t.settledStatus}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="mt-3.5 pt-2.5 border-t border-separator flex items-center gap-3">
        <div className="flex-1 h-2 bg-sunken rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              isServiceIncome ? 'bg-income-solid' : isReceivable ? 'bg-accent-solid' : 'bg-warning-solid'
            }`}
            style={{ width: `${Math.min(100, Math.max(0, settledRatio))}%` }}
          />
        </div>
        <span className="text-[11px] font-mono text-muted font-semibold tabular-nums">
          {formatDigits(settledRatio, lang)}% {t.repaidRatio}
        </span>
      </div>
    </div>
  );
};
