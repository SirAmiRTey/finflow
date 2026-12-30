import React, { useState, useEffect, useMemo } from 'react';
import { X, HandCoins, Plus, Loader2, AlertCircle, ArrowDownLeft, ArrowUpRight, HelpCircle } from 'lucide-react';
import { api, AccountDTO, CategoryDTO } from '../lib/api';
import { formatKToman } from '../lib/currency';
import { Language, translations } from '../lib/i18n';
import { useIdempotencyKey } from '../lib/idempotency';

interface AddDebtModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  accounts: AccountDTO[];
  categories: CategoryDTO[];
  lang?: Language;
}

export const AddDebtModal: React.FC<AddDebtModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  accounts,
  categories,
  lang = 'en',
}) => {
  const t = translations[lang];
  const [debtType, setDebtType] = useState<'RECEIVABLE' | 'PAYABLE'>('RECEIVABLE');
  const [originType, setOriginType] = useState<'CASH_OUTFLOW' | 'SERVICE_INCOME'>('CASH_OUTFLOW');
  const [contactName, setContactName] = useState<string>('');
  const [contactPhone, setContactPhone] = useState<string>('');
  const [amountKToman, setAmountKToman] = useState<string>('');
  const [bankAccountId, setBankAccountId] = useState<string>(accounts[0]?.id || '');

  // Income categories for service income accrual
  const incomeCategories = useMemo(
    () => categories.filter((c) => c.type === 'INCOME'),
    [categories]
  );
  const [incomeCategoryId, setIncomeCategoryId] = useState<string>(
    incomeCategories[0]?.id || categories[0]?.id || ''
  );

  const [notes, setNotes] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const { getKey: getIdempotencyKey, resetKey: resetIdempotencyKey } = useIdempotencyKey();

  useEffect(() => {
    resetIdempotencyKey();
    if (isOpen) {
      setDebtType('RECEIVABLE');
      setOriginType('CASH_OUTFLOW');
      setContactName('');
      setContactPhone('');
      setAmountKToman('');
      setNotes('');
      setError(null);
      setBankAccountId(accounts[0]?.id || '');
      setIncomeCategoryId(incomeCategories[0]?.id || categories[0]?.id || '');
    }
    return () => {
      resetIdempotencyKey();
    };
  }, [isOpen, accounts, categories, incomeCategories, resetIdempotencyKey]);

  useEffect(() => {
    resetIdempotencyKey();
  }, [
    debtType,
    originType,
    contactName,
    contactPhone,
    amountKToman,
    bankAccountId,
    incomeCategoryId,
    notes,
    resetIdempotencyKey,
  ]);

  useEffect(() => {
    if (!incomeCategoryId && incomeCategories.length > 0) {
      setIncomeCategoryId(incomeCategories[0].id);
    }
  }, [incomeCategories, incomeCategoryId]);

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

  if (!isOpen) return null;

  const isReceivable = debtType === 'RECEIVABLE';
  const isServiceIncome = isReceivable && originType === 'SERVICE_INCOME';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim()) {
      setError(lang === 'fa' ? 'نام طرف حساب الزامی است.' : 'Contact name is required.');
      return;
    }

    const amt = parseFloat(amountKToman);
    if (!amt || amt <= 0) {
      setError(lang === 'fa' ? 'مبلغ باید عددی مثبت باشد.' : 'Amount must be a positive number.');
      return;
    }

    if (!isServiceIncome && !bankAccountId) {
      setError(t.selectAccountError);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await api.createDebt(
        {
          contact_name: contactName.trim(),
          contact_phone: contactPhone.trim() || undefined,
          type: debtType,
          origin_type: isReceivable ? originType : 'CASH_OUTFLOW',
          amount_ktoman: amt,
          bank_account_id: isServiceIncome ? undefined : (bankAccountId || undefined),
          income_category_id: isServiceIncome ? (incomeCategoryId || undefined) : undefined,
          notes: notes.trim() || undefined,
        },
        { idempotencyKey: getIdempotencyKey() }
      );

      resetIdempotencyKey();
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error creating debt.');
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
        className="w-full max-w-lg bg-surface border border-default rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[85vh] animate-slide-up sm:animate-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-separator flex items-center justify-between bg-elevated/40 flex-shrink-0">
          <h3 className="font-bold text-base text-primary flex items-center gap-2">
            <HandCoins className="w-5 h-5 text-accent-text" />
            <span>{t.newDebtTitle}</span>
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

          {/* Debt Classification: Receivable vs Payable */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-primary">{t.debtTypeLabel}</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDebtType('RECEIVABLE')}
                className={`py-2 px-3 text-xs font-bold rounded-lg border cursor-pointer flex items-center justify-center gap-1.5 transition-colors ${
                  isReceivable
                    ? 'bg-accent-subtle text-accent-text border-accent-border shadow-sm'
                    : 'bg-sunken text-muted border-subtle hover:text-primary'
                }`}
              >
                <ArrowDownLeft className="w-4 h-4" />
                <span>{t.receivableOption}</span>
              </button>
              <button
                type="button"
                onClick={() => setDebtType('PAYABLE')}
                className={`py-2 px-3 text-xs font-bold rounded-lg border cursor-pointer flex items-center justify-center gap-1.5 transition-colors ${
                  debtType === 'PAYABLE'
                    ? 'bg-warning-subtle text-warning-text border-warning-border shadow-sm'
                    : 'bg-sunken text-muted border-subtle hover:text-primary'
                }`}
              >
                <ArrowUpRight className="w-4 h-4" />
                <span>{t.payableOption}</span>
              </button>
            </div>
          </div>

          {/* Dual Origin Toggle (Only for Receivables) */}
          {isReceivable && (
            <div className="p-3.5 rounded-xl bg-elevated/60 border border-subtle space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                <HelpCircle className="w-4 h-4 text-accent-text" />
                <span>{t.originTypeLabel}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setOriginType('CASH_OUTFLOW')}
                  className={`p-2.5 rounded-lg border text-start cursor-pointer transition-colors ${
                    originType === 'CASH_OUTFLOW'
                      ? 'bg-accent-subtle border-accent-border text-primary ring-1 ring-accent-border'
                      : 'bg-sunken border-subtle text-muted hover:bg-hover'
                  }`}
                >
                  <span className="text-xs font-bold block text-primary">
                    {t.originCashOutflow}
                  </span>
                  <span className="text-[10px] text-muted block pt-0.5 leading-tight">
                    {t.originCashOutflowDesc}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setOriginType('SERVICE_INCOME')}
                  className={`p-2.5 rounded-lg border text-start cursor-pointer transition-colors ${
                    originType === 'SERVICE_INCOME'
                      ? 'bg-income-subtle border-income-border text-primary ring-1 ring-income-border'
                      : 'bg-sunken border-subtle text-muted hover:bg-hover'
                  }`}
                >
                  <span className="text-xs font-bold block text-income-text">
                    {t.originServiceIncome}
                  </span>
                  <span className="text-[10px] text-muted block pt-0.5 leading-tight">
                    {t.originServiceIncomeDesc}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Contact Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-primary">{t.contactNameLabel}:</label>
              <input
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                className="w-full bg-sunken border border-default focus:border-accent-solid rounded-lg py-2 px-3 text-xs text-primary placeholder:text-disabled focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                placeholder={lang === 'fa' ? 'مثال: امیرعلی، رضا کریمی...' : 'e.g. Amirali, Reza...'}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-primary">{t.contactPhoneLabel}:</label>
              <input
                type="text"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="w-full bg-sunken border border-default focus:border-accent-solid rounded-lg py-2 px-3 text-xs tabular-nums text-primary placeholder:text-disabled focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                placeholder="0912..."
              />
            </div>
          </div>

          {/* Principal Amount */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-primary">{t.debtAmountLabel}:</label>
            <input
              type="number"
              step="any"
              value={amountKToman}
              onChange={(e) => setAmountKToman(e.target.value)}
              className="w-full bg-sunken border border-default focus:border-accent-solid rounded-lg py-2 px-3 text-sm tabular-nums text-primary placeholder:text-disabled focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              placeholder="0"
              required
            />
            <span className="text-[10px] text-muted block">{t.amountHelp}</span>
          </div>

          {/* Mode-specific account/category selector */}
          {isServiceIncome ? (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-primary">{t.incomeCategoryLabel}:</label>
              <select
                value={incomeCategoryId}
                onChange={(e) => setIncomeCategoryId(e.target.value)}
                className="w-full bg-sunken border border-default focus:border-accent-solid rounded-lg py-2 px-3 text-xs text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                required
              >
                {incomeCategories.map((c) => (
                  <option key={c.id} value={c.id} className="bg-surface text-primary">
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-primary">{t.sourceAccountLabel}:</label>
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
          )}

          {/* Notes */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-primary">{t.noteField}:</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-sunken border border-default focus:border-accent-solid rounded-lg py-2 px-3 text-xs text-primary placeholder:text-disabled focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              placeholder={lang === 'fa' ? 'توضیحات و بابت...' : 'Description, project details...'}
            />
          </div>

          {/* Submit Actions */}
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
                  <Plus className="w-4 h-4" />
                  <span>{t.saveDebtBtn}</span>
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
