import React, { useState, useEffect } from 'react';
import { X, CheckCircle, Loader2, AlertCircle, Briefcase } from 'lucide-react';
import { api, DebtDTO, AccountDTO } from '../lib/api';
import { formatKToman } from '../lib/currency';
import { Language, translations } from '../lib/i18n';
import { useIdempotencyKey } from '../lib/idempotency';

interface SettleModalProps {
  debt: DebtDTO | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  accounts: AccountDTO[];
  lang?: Language;
}

export const SettleModal: React.FC<SettleModalProps> = ({
  debt,
  isOpen,
  onClose,
  onSuccess,
  accounts,
  lang = 'en',
}) => {
  const t = translations[lang];
  const [amountKToman, setAmountKToman] = useState<string>(
    String(debt?.remaining_amount_ktoman ?? '')
  );
  const [bankAccountId, setBankAccountId] = useState<string>(
    accounts[0]?.id || ''
  );
  const [notes, setNotes] = useState<string>(lang === 'fa' ? 'تسویه حساب' : 'Settlement');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const { getKey: getIdempotencyKey, resetKey: resetIdempotencyKey } = useIdempotencyKey();

  useEffect(() => {
    resetIdempotencyKey();
    if (isOpen && debt) {
      setAmountKToman(String(debt.remaining_amount_ktoman ?? 0));
      setBankAccountId(accounts[0]?.id || '');
      setNotes(lang === 'fa' ? 'تسویه حساب' : 'Settlement');
      setError(null);
    }
    return () => {
      resetIdempotencyKey();
    };
  }, [isOpen, debt?.id, debt?.remaining_amount_ktoman, accounts, lang, resetIdempotencyKey]);

  useEffect(() => {
    resetIdempotencyKey();
  }, [amountKToman, bankAccountId, notes, resetIdempotencyKey]);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(amountKToman);
    if (!amt || amt <= 0) {
      setError(t.specifySettleAmount);
      return;
    }
    if (amt > debt.remaining_amount_ktoman) {
      setError(`${t.settleExceedError} (${formatKToman(debt.remaining_amount_ktoman, false, true, lang)})`);
      return;
    }
    if (!bankAccountId) {
      setError(t.selectAccountError);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await api.settleDebt(
        debt.id,
        {
          amount_ktoman: amt,
          bank_account_id: bankAccountId,
          notes: notes.trim(),
        },
        { idempotencyKey: getIdempotencyKey() }
      );
      resetIdempotencyKey();
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error executing settlement.');
    } finally {
      setLoading(false);
    }
  };

  const isReceivable = debt.type === 'RECEIVABLE';
  const isServiceIncome = isReceivable && debt.origin_type === 'SERVICE_INCOME';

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
        <div className="px-6 py-4 border-b border-separator flex items-center justify-between bg-elevated/40 flex-shrink-0">
          <h3 className="font-bold text-base text-primary">
            {lang === 'fa'
              ? `تسویه ${isReceivable ? 'طلب از' : 'بدهی به'} ${debt.contact_name}`
              : `Settle ${isReceivable ? 'Receivable from' : 'Payable to'} ${debt.contact_name}`}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.drillClose}
            className="text-muted hover:text-primary p-1.5 rounded-lg hover:bg-hover cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          {error && (
            <div className="p-3 rounded-lg bg-expense-subtle border border-expense-border text-expense-text text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {isServiceIncome && (
            <div className="p-3 rounded-xl bg-income-subtle border border-income-border text-xs space-y-1">
              <div className="flex items-center gap-1.5 text-income-text font-bold">
                <Briefcase className="w-4 h-4 flex-shrink-0" />
                <span>{t.serviceIncomeBadge}</span>
              </div>
              <p className="text-[11px] text-secondary leading-relaxed">
                {lang === 'fa'
                  ? `این مبلغ خودکار به عنوان درآمد در دسته «${debt.income_category_name || 'درآمد'}» شناسایی شده و به حساب بانکی انتخابی واریز می‌شود.`
                  : `This amount will be automatically recorded as income revenue under '${debt.income_category_name || 'Income'}' and deposited into the selected bank account.`}
              </p>
            </div>
          )}

          <div className="p-3 rounded-lg bg-elevated/60 border border-subtle flex items-center justify-between text-xs">
            <span className="text-muted">{t.remainingLabel}:</span>
            <span className="font-bold text-primary text-sm tabular-nums">
              {formatKToman(debt.remaining_amount_ktoman, false, true, lang)}
            </span>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-primary">{t.settleAmount}:</label>
            <input
              type="number"
              step="any"
              value={amountKToman}
              onChange={(e) => setAmountKToman(e.target.value)}
              className="w-full bg-sunken border border-default focus:border-accent-solid rounded-lg py-2 px-3 text-sm tabular-nums text-primary placeholder:text-disabled focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              placeholder="0"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-primary">{t.settleAccount}:</label>
            <select
              value={bankAccountId}
              onChange={(e) => setBankAccountId(e.target.value)}
              className="w-full bg-sunken border border-default focus:border-accent-solid rounded-lg py-2 px-3 text-xs text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id} className="bg-surface text-primary">
                  {acc.name} ({formatKToman(acc.balance_ktoman, false, true, lang)})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-primary">{t.noteField}:</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-sunken border border-default focus:border-accent-solid rounded-lg py-2 px-3 text-xs text-primary placeholder:text-disabled focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              placeholder={t.notePlaceholder}
            />
          </div>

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
                  <CheckCircle className="w-4 h-4" />
                  <span>{t.settleSubmitBtn}</span>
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
