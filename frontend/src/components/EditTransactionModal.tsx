import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRightLeft,
  CreditCard,
  Tag,
  CheckCircle,
  AlertCircle,
  AlertTriangle,
  Loader2,
  Lock,
} from 'lucide-react';
import { api, AccountDTO, CategoryDTO, TransactionDTO } from '../lib/api';
import { formatRials, kTomanToRials, formatDigits, formatKToman } from '../lib/currency';
import { Language, translations } from '../lib/i18n';

export interface EditTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  transaction: TransactionDTO | null;
  accounts: AccountDTO[];
  categories: CategoryDTO[];
  lang?: Language;
}

type EditableTxType = 'EXPENSE' | 'INCOME' | 'TRANSFER';

const NON_EDITABLE_SUBTYPES = new Set(['loan_receivable', 'loan_payable']);

function deriveTransactionShape(
  tx: TransactionDTO | null,
  accounts: AccountDTO[]
): {
  type: EditableTxType | null;
  accountId: string;
  toAccountId: string;
  isVoided: boolean;
  isStructural: boolean;
} {
  if (!tx) {
    return { type: null, accountId: '', toAccountId: '', isVoided: false, isStructural: false };
  }

  const isVoided = (tx.status || '').toUpperCase() === 'VOIDED';
  const entries = tx.entries || [];

  const getAccountType = (entry: TransactionDTO['entries'][number]) =>
    (entry.account_type || accounts.find((a) => a.id === entry.account_id)?.account_type || '').toUpperCase();
  const getAccountSubtype = (entry: TransactionDTO['entries'][number]) =>
    (entry.account_subtype || accounts.find((a) => a.id === entry.account_id)?.subtype || '').toLowerCase();

  const isStructural = entries.some(
    (e) => getAccountType(e) === 'EQUITY' || NON_EDITABLE_SUBTYPES.has(getAccountSubtype(e))
  );

  if (isVoided || isStructural) {
    return { type: null, accountId: '', toAccountId: '', isVoided, isStructural };
  }

  const debits = entries.filter((e) => e.entry_type === 'DEBIT');
  const credits = entries.filter((e) => e.entry_type === 'CREDIT');

  if (debits.length === 1 && credits.length === 1) {
    const dEntry = debits[0];
    const cEntry = credits[0];
    const dType = getAccountType(dEntry);
    const cType = getAccountType(cEntry);

    if (dType === 'EXPENSE') {
      return { type: 'EXPENSE', accountId: cEntry.account_id, toAccountId: '', isVoided, isStructural };
    }
    if (cType === 'INCOME') {
      return { type: 'INCOME', accountId: dEntry.account_id, toAccountId: '', isVoided, isStructural };
    }
    if (dType === 'ASSET' && cType === 'ASSET') {
      return {
        type: 'TRANSFER',
        accountId: cEntry.account_id,
        toAccountId: dEntry.account_id,
        isVoided,
        isStructural,
      };
    }
  }

  return { type: null, accountId: '', toAccountId: '', isVoided, isStructural: false };
}

export const EditTransactionModal: React.FC<EditTransactionModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  transaction,
  accounts,
  categories,
  lang = 'en',
}) => {
  const t = translations[lang];

  const derived = useMemo(
    () => deriveTransactionShape(transaction, accounts),
    [transaction, accounts]
  );

  const editableAccounts = useMemo(
    () =>
      accounts.filter(
        (a) =>
          (a.account_type || 'ASSET').toUpperCase() === 'ASSET' &&
          !NON_EDITABLE_SUBTYPES.has((a.subtype || '').toLowerCase())
      ),
    [accounts]
  );

  const [type, setType] = useState<EditableTxType>('EXPENSE');
  const [amountKToman, setAmountKToman] = useState<string>('');
  const [accountId, setAccountId] = useState<string>('');
  const [toAccountId, setToAccountId] = useState<string>('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [date, setDate] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && transaction) {
      const nextType = derived.type ?? 'EXPENSE';
      setType(nextType);
      setAmountKToman(String(transaction.amount_ktoman ?? ''));
      setAccountId(derived.accountId || editableAccounts[0]?.id || '');
      setToAccountId(derived.toAccountId || '');
      setCategoryId(transaction.category_id || '');
      setDescription(transaction.description || '');
      setDate(transaction.jalali_date || '');
      setError(null);
      setLoading(false);
    }
  }, [isOpen, transaction?.id, derived, editableAccounts]);

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type.toUpperCase() === type),
    [categories, type]
  );

  useEffect(() => {
    if (!isOpen || type === 'TRANSFER') return;
    if (filteredCategories.length > 0 && !filteredCategories.some((c) => c.id === categoryId)) {
      setCategoryId(filteredCategories[0].id);
    }
  }, [isOpen, type, filteredCategories, categoryId]);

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

  if (!isOpen || !transaction) return null;

  const isNonEditable = derived.isVoided || derived.isStructural || derived.type === null;
  const currentRials = parseFloat(amountKToman) ? kTomanToRials(parseFloat(amountKToman)) : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isNonEditable) return;

    const amt = parseFloat(amountKToman);
    if (!amt || amt <= 0) {
      setError(
        lang === 'fa'
          ? 'لطفاً مبلغ معتبری به کیلوتومان وارد نمایید.'
          : 'Please enter a valid amount in k-Toman.'
      );
      return;
    }
    if (!accountId) {
      setError(t.selectAccountError);
      return;
    }
    if (type === 'TRANSFER') {
      if (!toAccountId) {
        setError(lang === 'fa' ? 'لطفاً حساب مقصد را انتخاب کنید.' : 'Please select a destination account.');
        return;
      }
      if (toAccountId === accountId) {
        setError(
          lang === 'fa'
            ? 'حساب مبدأ و مقصد نمی‌توانند یکسان باشند.'
            : 'Source and destination accounts cannot be the same.'
        );
        return;
      }
    }

    setLoading(true);
    setError(null);
    try {
      await api.updateTransaction(transaction.id, {
        type,
        amount_ktoman: amt,
        account_id: accountId,
        to_account_id: type === 'TRANSFER' ? toAccountId : null,
        category_id: type !== 'TRANSFER' ? categoryId || null : null,
        description: description.trim() || null,
        date: date.trim() || null,
      });
      onSuccess();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error updating transaction.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-tx-modal-title"
      dir={lang === 'fa' ? 'rtl' : 'ltr'}
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-card border border-border/80 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[90vh] animate-slide-up sm:animate-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-border/60 flex items-center justify-between bg-secondary/30 flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-accent/15 text-accent flex items-center justify-center">
              {isNonEditable ? <Lock className="w-4 h-4" /> : <ArrowRightLeft className="w-4 h-4" />}
            </div>
            <div>
              <h3 id="edit-tx-modal-title" className="font-bold text-base text-foreground flex items-center gap-2">
                <span>{t.editTxTitle}</span>
                {derived.isVoided && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-destructive/15 text-destructive border border-destructive/30 font-semibold">
                    {t.editTxVoidedBadge}
                  </span>
                )}
              </h3>
              <p className="text-xs text-muted-foreground font-mono">
                {formatDigits(transaction.jalali_date, lang)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.drillClose}
            className="text-muted-foreground hover:text-foreground transition-colors p-1.5 rounded-lg hover:bg-muted/50 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {isNonEditable ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold">
                  <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0" />
                  <span>{derived.isVoided ? t.editTxVoidedBadge : t.editTxNonEditableBadge}</span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {t.editTxNonEditableReason}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-secondary/30 border border-border/60 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{t.noteField}:</span>
                  <span className="font-semibold text-foreground">{transaction.description || '-'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{t.amountLabel}:</span>
                  <span className="font-mono font-bold text-foreground">
                    {formatKToman(transaction.amount_ktoman, false, true, lang)}
                  </span>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-secondary text-xs py-2 px-5 cursor-pointer"
                >
                  {t.drillClose}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="p-3 rounded-lg bg-destructive/15 border border-destructive/30 text-destructive text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Transaction Type Buttons */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setType('EXPENSE')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    type === 'EXPENSE'
                      ? 'bg-destructive/20 text-destructive border border-destructive/40 shadow-sm'
                      : 'bg-muted/40 text-muted-foreground border border-border hover:text-foreground'
                  }`}
                >
                  <ArrowDownLeft className="w-3.5 h-3.5" />
                  <span>{t.typeExpense}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setType('INCOME')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    type === 'INCOME'
                      ? 'bg-accent/20 text-accent-light border border-accent/40 shadow-sm'
                      : 'bg-muted/40 text-muted-foreground border border-border hover:text-foreground'
                  }`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>{t.typeIncome}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setType('TRANSFER')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    type === 'TRANSFER'
                      ? 'bg-sky-500/20 text-sky-400 border border-sky-500/40 shadow-sm'
                      : 'bg-muted/40 text-muted-foreground border border-border hover:text-foreground'
                  }`}
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>{t.editTxTypeTransfer}</span>
                </button>
              </div>

              {/* Amount Input */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-foreground">{t.amountField}:</label>
                  {currentRials > 0 && (
                    <span className="text-[11px] text-accent-light font-mono">
                      {lang === 'fa' ? 'معادل: ' : 'Equivalent: '}
                      {formatRials(currentRials, lang)}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <input
                    type="number"
                    step="any"
                    value={amountKToman}
                    onChange={(e) => setAmountKToman(e.target.value)}
                    placeholder="125.5"
                    className="w-full bg-background border border-border focus:border-accent rounded-lg py-2.5 px-3.5 text-lg font-mono font-bold text-foreground focus:outline-none transition-colors text-left dir-ltr"
                    required
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">
                    {lang === 'fa' ? 'ک.ت' : 'k-Toman'}
                  </span>
                </div>
              </div>

              {/* Account & Category / ToAccount */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                    <CreditCard className="w-3.5 h-3.5 text-muted-foreground" />
                    <span>{type === 'TRANSFER' ? t.editTxFromAccount : t.accountField}</span>
                  </label>
                  <select
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="w-full bg-background border border-border focus:border-accent rounded-lg p-2.5 text-xs text-foreground focus:outline-none cursor-pointer"
                    required
                  >
                    {editableAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({formatKToman(acc.balance_ktoman, false, true, lang)})
                      </option>
                    ))}
                  </select>
                </div>

                {type === 'TRANSFER' ? (
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                      <CreditCard className="w-3.5 h-3.5 text-muted-foreground" />
                      <span>{t.editTxToAccount}</span>
                    </label>
                    <select
                      value={toAccountId}
                      onChange={(e) => setToAccountId(e.target.value)}
                      className="w-full bg-background border border-border focus:border-accent rounded-lg p-2.5 text-xs text-foreground focus:outline-none cursor-pointer"
                      required
                    >
                      <option value="">
                        {lang === 'fa' ? 'انتخاب حساب مقصد...' : 'Select destination...'}
                      </option>
                      {editableAccounts
                        .filter((a) => a.id !== accountId)
                        .map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.name} ({formatKToman(acc.balance_ktoman, false, true, lang)})
                          </option>
                        ))}
                    </select>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                      <Tag className="w-3.5 h-3.5 text-muted-foreground" />
                      <span>{t.categoryField}</span>
                    </label>
                    <select
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                      className="w-full bg-background border border-border focus:border-accent rounded-lg p-2.5 text-xs text-foreground focus:outline-none cursor-pointer"
                    >
                      {filteredCategories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Description & Jalali Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">{t.noteField}:</label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={t.notePlaceholder}
                    className="w-full bg-background border border-border focus:border-accent rounded-lg p-2.5 text-xs text-foreground focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">{t.dateLabel}:</label>
                  <input
                    type="text"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    placeholder="1403/08/25"
                    className="w-full bg-background border border-border focus:border-accent rounded-lg p-2.5 text-xs font-mono text-foreground focus:outline-none text-left dir-ltr"
                  />
                </div>
              </div>

              {/* Submit Actions */}
              <div className="pt-2 flex items-center justify-end gap-3 border-t border-border/40">
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-secondary text-xs py-2 px-4 cursor-pointer"
                  disabled={loading}
                >
                  {t.cancelBtn}
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="btn-primary text-xs py-2.5 px-6 cursor-pointer flex items-center gap-1.5 shadow-glow"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{t.editTxUpdating}</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-4 h-4" />
                      <span>{t.editTxSaveBtn}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
