import React, { useState, useEffect } from 'react';
import { X, PlusCircle, Loader2, AlertCircle, TrendingUp, Briefcase } from 'lucide-react';
import { api, DebtDTO, AccountDTO } from '../lib/api';
import { formatKToman } from '../lib/currency';
import { Language, translations } from '../lib/i18n';
import { useIdempotencyKey } from '../lib/idempotency';

interface TopUpDebtModalProps {
  debt: DebtDTO | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  accounts: AccountDTO[];
  lang?: Language;
}

export const TopUpDebtModal: React.FC<TopUpDebtModalProps> = ({
  debt,
  isOpen,
  onClose,
  onSuccess,
  accounts,
  lang = 'en',
}) => {
  const t = translations[lang];
  const [additionalAmountKToman, setAdditionalAmountKToman] = useState<string>('');
  const [bankAccountId, setBankAccountId] = useState<string>(accounts[0]?.id || '');
  const [notes, setNotes] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const { getKey: getIdempotencyKey, resetKey: resetIdempotencyKey } = useIdempotencyKey();

  useEffect(() => {
    resetIdempotencyKey();
    if (isOpen && debt) {
      setAdditionalAmountKToman('');
      setBankAccountId(accounts[0]?.id || '');
      setNotes('');
      setError(null);
    }
    return () => {
      resetIdempotencyKey();
    };
  }, [isOpen, debt?.id, accounts, resetIdempotencyKey]);

  useEffect(() => {
    resetIdempotencyKey();
  }, [additionalAmountKToman, bankAccountId, notes, resetIdempotencyKey]);

  useEffect(() => {
    if (!bankAccountId && accounts.length > 0) {
      setBankAccountId(accounts[0].id);
    }
  }, [accounts, bankAccountId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !debt) return null;

  const isCashOutflow = (debt.origin_type || 'CASH_OUTFLOW') === 'CASH_OUTFLOW';

  const additionalAmt = parseFloat(additionalAmountKToman) || 0;
  const newTotal = (debt?.total_amount_ktoman ?? 0) + additionalAmt;
  const newRemaining = (debt?.remaining_amount_ktoman ?? 0) + additionalAmt;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!additionalAmt || additionalAmt <= 0) {
      setError(lang === 'fa' ? 'لطفاً مبلغ معتبری برای افزایش وارد کنید.' : 'Please enter a valid top-up amount.');
      return;
    }

    if (isCashOutflow && !bankAccountId) {
      setError(t.selectAccountError);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await api.topupDebt(
        debt.id,
        {
          additional_amount_ktoman: additionalAmt,
          bank_account_id: isCashOutflow ? (bankAccountId || undefined) : undefined,
          notes: notes.trim() || undefined,
        },
        { idempotencyKey: getIdempotencyKey() }
      );

      resetIdempotencyKey();
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error topping up debt.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-surface border border-default rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[85vh] animate-slide-up sm:animate-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-separator flex items-center justify-between bg-elevated/40 flex-shrink-0">
          <h3 className="font-bold text-base text-primary flex items-center gap-2">
            <PlusCircle className="w-5 h-5 text-accent-text" />
            <span>
              {lang === 'fa'
                ? `افزایش مبلغ بدهی / طلب ${debt.contact_name}`
                : `Top-Up Debt with ${debt.contact_name}`}
            </span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.drillClose}
            className="text-muted hover:text-primary p-1.5 rounded-lg hover:bg-hover cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          {error && (
            <div className="p-3 rounded-lg bg-expense-subtle border border-expense-border text-expense-text text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Current Debt Status Banner */}
          <div className="p-3.5 rounded-xl bg-elevated/60 border border-subtle space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted">{t.remainingLabel}:</span>
              <span className="font-bold text-primary text-sm tabular-nums">
                {formatKToman(debt.remaining_amount_ktoman, false, true, lang)}
              </span>
            </div>
            <div className="flex items-center justify-between text-muted">
              <span>{t.totalLabel}:</span>
              <span className="tabular-nums">{formatKToman(debt.total_amount_ktoman, false, true, lang)}</span>
            </div>
            <div className="flex items-center justify-between pt-1 border-t border-separator text-[11px]">
              <span className="text-muted">{t.originTypeLabel}:</span>
              <span className="font-semibold text-accent-text">
                {isCashOutflow ? t.directOutflowBadge : t.serviceIncomeBadge}
              </span>
            </div>
          </div>

          {/* Additional Amount */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-primary">{t.additionalAmount}:</label>
            <input
              type="number"
              step="any"
              value={additionalAmountKToman}
              onChange={(e) => setAdditionalAmountKToman(e.target.value)}
              className="w-full bg-sunken border border-default focus:border-accent-solid rounded-lg py-2 px-3 text-sm tabular-nums text-primary placeholder:text-disabled focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              placeholder="e.g. 500"
              required
            />
            <span className="text-[10px] text-muted block">{t.amountHelp}</span>
          </div>

          {/* Bank Account Selection (if cash outflow) or Service Explanation */}
          {isCashOutflow ? (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-primary">{t.fundingSource}:</label>
              <select
                value={bankAccountId}
                onChange={(e) => setBankAccountId(e.target.value)}
                className="w-full bg-sunken border border-default focus:border-accent-solid rounded-lg py-2 px-3 text-xs text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                required
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id} className="bg-surface text-primary">
                    {acc.name} ({formatKToman(acc.balance_ktoman, false, true, lang)})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-income-subtle border border-income-border text-xs space-y-1">
              <div className="flex items-center gap-1.5 text-income-text font-bold">
                <Briefcase className="w-4 h-4 flex-shrink-0" />
                <span>{t.serviceIncomeBadge}</span>
              </div>
              <p className="text-[11px] text-secondary leading-relaxed">
                {lang === 'fa'
                  ? 'این افزایش به صورت تعهد دریافت خدمات ثبت می‌شود و وجهی از حساب بانکی شما کسر نخواهد شد.'
                  : 'This top-up increases service accrual receivable with zero immediate bank outflow.'}
              </p>
            </div>
          )}

          {/* Notes */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-primary">{t.noteField}:</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-sunken border border-default focus:border-accent-solid rounded-lg py-2 px-3 text-xs text-primary placeholder:text-disabled focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              placeholder={lang === 'fa' ? 'علت افزایش وام یا خرید جدید...' : 'Reason for top-up or extra items...'}
            />
          </div>

          {/* Projected Totals Preview */}
          {additionalAmt > 0 && (
            <div className="p-3 rounded-xl bg-accent-subtle border border-accent-border space-y-1 text-xs">
              <div className="flex items-center gap-1.5 text-accent-text font-bold">
                <TrendingUp className="w-4 h-4" />
                <span>{t.newTotalRemaining}:</span>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-muted">{t.totalLabel}:</span>
                <span className="font-bold text-primary tabular-nums">
                  {formatKToman(newTotal, false, true, lang)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">{t.remainingLabel}:</span>
                <span className="font-bold text-accent-text tabular-nums">
                  {formatKToman(newRemaining, false, true, lang)}
                </span>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="pt-2 flex items-center gap-3">
            <button
              type="submit"
              disabled={loading}
              className="flex-1 btn-primary text-xs py-2.5 cursor-pointer flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t.recording}</span>
                </>
              ) : (
                <>
                  <PlusCircle className="w-4 h-4" />
                  <span>{t.topupSubmitBtn}</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary text-xs py-2.5 px-4 cursor-pointer"
            >
              {t.cancelBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
