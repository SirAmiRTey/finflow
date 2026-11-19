import React from 'react';
import { Calendar, Phone, ArrowUpRight, ArrowDownLeft, CheckCircle2 } from 'lucide-react';
import { DebtDTO } from '../lib/api';
import { toPersianDigits } from '../lib/currency';

interface DebtItemProps {
  debt: DebtDTO;
  onOpenSettle: (debt: DebtDTO) => void;
}

export const DebtItem: React.FC<DebtItemProps> = ({ debt, onOpenSettle }) => {
  const isReceivable = debt.type === 'RECEIVABLE';
  const isSettled = debt.status === 'SETTLED' || debt.remaining_amount_irr === 0;

  // Percentage settled
  const settledRatio = Math.round(
    ((debt.total_amount_irr - debt.remaining_amount_irr) / debt.total_amount_irr) * 100
  );

  return (
    <div
      className={`p-5 rounded-2xl bg-card border transition-all ${
        isSettled
          ? 'border-border/60 opacity-80'
          : isReceivable
          ? 'border-emerald-500/30 hover:border-emerald-500/60'
          : 'border-amber-500/30 hover:border-amber-500/60'
      }`}
    >
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span
              className={`p-1.5 rounded-lg ${
                isReceivable
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-amber-500/15 text-amber-400'
              }`}
            >
              {isReceivable ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
            </span>
            <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
              <span>{debt.contact_name}</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                  isReceivable
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                    : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                }`}
              >
                {isReceivable ? 'طلب از ایشان' : 'قرض از ایشان'}
              </span>
            </h4>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground pt-1">
            {debt.contact_phone && (
              <span className="flex items-center gap-1 font-mono">
                <Phone className="w-3 h-3" />
                <span>{toPersianDigits(debt.contact_phone)}</span>
              </span>
            )}
            {debt.jalali_due_date && (
              <span className="flex items-center gap-1 font-mono">
                <Calendar className="w-3 h-3" />
                <span>سررسید: {toPersianDigits(debt.jalali_due_date)}</span>
              </span>
            )}
            {debt.notes && <span>{debt.notes}</span>}
          </div>
        </div>

        {/* Amount & Settle Action */}
        <div className="flex items-center gap-4 w-full sm:w-auto justify-between sm:justify-end border-t sm:border-t-0 pt-3 sm:pt-0 border-border/40">
          <div className="text-left">
            <span className="text-[10px] text-muted-foreground block">مانده بدهی</span>
            <span
              className={`text-base font-bold font-mono ${
                isSettled ? 'text-muted-foreground line-through' : isReceivable ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {toPersianDigits(debt.remaining_amount_formatted)}
            </span>
            <span className="text-[10px] text-muted-foreground block">
              از کل {toPersianDigits(debt.total_amount_formatted)}
            </span>
          </div>

          {!isSettled ? (
            <button
              onClick={() => onOpenSettle(debt)}
              className="btn-primary text-xs py-2 px-3.5 cursor-pointer flex items-center gap-1"
            >
              <span>تسویه</span>
            </button>
          ) : (
            <div className="flex items-center gap-1 text-xs text-emerald-400 bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-500/20">
              <CheckCircle2 className="w-4 h-4" />
              <span>تسویه کامل</span>
            </div>
          )}
        </div>
      </div>

      {/* Progress Bar */}
      <div className="mt-4 pt-3 border-t border-border/40 flex items-center gap-3">
        <div className="flex-1 h-2 bg-muted/60 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              isReceivable ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
            style={{ width: `${settledRatio}%` }}
          />
        </div>
        <span className="text-[11px] font-mono text-muted-foreground font-semibold">
          {toPersianDigits(settledRatio)}٪ بازپرداخت
        </span>
      </div>
    </div>
  );
};
