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
  Calendar,
} from 'lucide-react';
import { api, AccountDTO, CategoryDTO, TransactionDTO } from '../lib/api';
import {
  getTehranJalaliOffset,
  gregorianInputToJalali,
  jalaliStrToGregorianInput,
} from '../lib/jalali';
import { kTomanToRials, formatDigits, formatKToman } from '../lib/currency';
import { Language, translations } from '../lib/i18n';
import { CategoryTile } from './CategoryTile';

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
const QUICK_AMOUNTS = [10, 50, 100, 500, 1000] as const;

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

  const [dateMode, setDateMode] = useState<'today' | 'yesterday' | 'custom'>('custom');
  const [customJalaliDate, setCustomJalaliDate] = useState<string>('');
  const [customGregorianDate, setCustomGregorianDate] = useState<string>('');

  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const todayJalali = useMemo(() => getTehranJalaliOffset(0).formatted, [isOpen]);
  const yesterdayJalali = useMemo(() => getTehranJalaliOffset(-1).formatted, [isOpen]);

  const effectiveJalaliDate = useMemo(() => {
    if (dateMode === 'today') return todayJalali;
    if (dateMode === 'yesterday') return yesterdayJalali;
    return customJalaliDate.trim();
  }, [dateMode, todayJalali, yesterdayJalali, customJalaliDate]);

  useEffect(() => {
    if (isOpen && transaction) {
      const nextType = derived.type ?? 'EXPENSE';
      setType(nextType);
      setAmountKToman(String(transaction.amount_ktoman ?? ''));
      setAccountId(derived.accountId || editableAccounts[0]?.id || '');
      setToAccountId(derived.toAccountId || '');
      setCategoryId(transaction.category_id || '');
      setDescription(transaction.description || '');

      const txDate = transaction.jalali_date || todayJalali;
      setCustomJalaliDate(txDate);
      setCustomGregorianDate(jalaliStrToGregorianInput(txDate));
      if (txDate === todayJalali) {
        setDateMode('today');
      } else if (txDate === yesterdayJalali) {
        setDateMode('yesterday');
      } else {
        setDateMode('custom');
      }

      setError(null);
      setLoading(false);
    }
  }, [isOpen, transaction?.id, derived, editableAccounts, todayJalali, yesterdayJalali]);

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
  const parsedAmount = parseFloat(amountKToman);
  const hasValidAmount = !Number.isNaN(parsedAmount) && parsedAmount > 0;
  const equivalentTomans = hasValidAmount ? Math.round(parsedAmount * 1000) : 0;
  const currentRials = hasValidAmount ? kTomanToRials(parsedAmount) : 0;

  const handleQuickAdd = (chipAmount: number) => {
    const current = parseFloat(amountKToman || '0');
    const nextVal = (isNaN(current) ? 0 : current) + chipAmount;
    setAmountKToman(String(nextVal));
  };

  const handleCustomJalaliChange = (val: string) => {
    setCustomJalaliDate(val);
    const iso = jalaliStrToGregorianInput(val);
    if (iso) setCustomGregorianDate(iso);
  };

  const handleCustomGregorianChange = (iso: string) => {
    setCustomGregorianDate(iso);
    const jStr = gregorianInputToJalali(iso);
    if (jStr) setCustomJalaliDate(jStr);
  };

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
        date: effectiveJalaliDate || null,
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
        className="w-full max-w-xl bg-surface border border-default rounded-t-3xl sm:rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[90vh] animate-slide-up sm:animate-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-separator flex items-center justify-between bg-elevated/40 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-accent-subtle border border-accent-border text-accent-text flex items-center justify-center shrink-0">
              {isNonEditable ? <Lock className="w-4 h-4" /> : <ArrowRightLeft className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <h3 id="edit-tx-modal-title" className="font-semibold text-base text-primary flex items-center gap-2">
                <span className="truncate">{t.editTxTitle}</span>
                {derived.isVoided && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-expense-subtle text-expense-text border border-expense-border font-semibold shrink-0">
                    {t.editTxVoidedBadge}
                  </span>
                )}
              </h3>
              <p className="text-xs text-muted tabular-nums">
                {formatDigits(effectiveJalaliDate || transaction.jalali_date, lang)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.drillClose}
            className="text-muted hover:text-primary transition-colors p-1.5 rounded-lg hover:bg-hover cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {isNonEditable ? (
          <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-4">
            <div className="p-4 rounded-xl bg-warning-subtle border border-warning-border text-warning-text space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{derived.isVoided ? t.editTxVoidedBadge : t.editTxNonEditableBadge}</span>
              </div>
              <p className="text-xs text-secondary leading-relaxed">
                {t.editTxNonEditableReason}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-sunken border border-subtle space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">{t.noteField}:</span>
                <span className="font-semibold text-primary truncate">{transaction.description || '-'}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">{t.amountLabel}:</span>
                <span className="tabular-nums font-bold text-primary">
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
          <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <div className="p-5 sm:p-6 overflow-y-auto flex-1 min-h-0 space-y-4">
              {error && (
                <div className="p-3 rounded-xl bg-expense-subtle border border-expense-border text-expense-text text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Segmented Type Toggle */}
              <div className="grid grid-cols-3 gap-1 p-1 bg-sunken rounded-xl border border-subtle">
                <button
                  type="button"
                  onClick={() => setType('EXPENSE')}
                  aria-pressed={type === 'EXPENSE'}
                  className={`py-2 px-1.5 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-colors cursor-pointer ${
                    type === 'EXPENSE'
                      ? 'bg-expense-subtle text-expense-text border border-expense-border'
                      : 'text-muted hover:text-primary border border-transparent'
                  }`}
                >
                  <ArrowDownLeft className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.typeExpense}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setType('INCOME')}
                  aria-pressed={type === 'INCOME'}
                  className={`py-2 px-1.5 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-colors cursor-pointer ${
                    type === 'INCOME'
                      ? 'bg-income-subtle text-income-text border border-income-border'
                      : 'text-muted hover:text-primary border border-transparent'
                  }`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.typeIncome}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setType('TRANSFER')}
                  aria-pressed={type === 'TRANSFER'}
                  className={`py-2 px-1.5 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-colors cursor-pointer ${
                    type === 'TRANSFER'
                      ? 'bg-accent-subtle text-accent-text border border-accent-border'
                      : 'text-muted hover:text-primary border border-transparent'
                  }`}
                >
                  <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.typeTransfer}</span>
                </button>
              </div>

              {/* Amount Input + Quick Chips */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="edit-tx-amount" className="text-xs font-semibold text-secondary">
                    {t.amountField}
                  </label>
                  {hasValidAmount && (
                    <span
                      title={`${currentRials.toLocaleString('en-US')} IRR`}
                      className="text-[11px] tabular-nums font-semibold text-accent-text bg-accent-subtle border border-accent-border px-2 py-0.5 rounded-md"
                    >
                      = {formatDigits(equivalentTomans.toLocaleString('en-US'), lang)} {t.amountEquivalentToman}
                    </span>
                  )}
                </div>
                <div className="relative" dir="ltr">
                  <input
                    id="edit-tx-amount"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0.01"
                    value={amountKToman}
                    onChange={(e) => setAmountKToman(e.target.value)}
                    placeholder="0"
                    dir="ltr"
                    className="w-full bg-sunken border border-default focus:border-accent-solid rounded-xl py-3 pl-4 pr-20 text-2xl tabular-nums font-bold text-primary placeholder:text-disabled focus:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors text-left [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    required
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] tabular-nums font-semibold text-muted bg-elevated px-2 py-1 rounded-md border border-subtle">
                    {lang === 'fa' ? 'ک.ت' : 'k-Toman'}
                  </span>
                </div>

                {hasValidAmount && parsedAmount >= 10000 && (
                  <div className="text-[11px] text-warning-text bg-warning-subtle border border-warning-border px-3 py-1.5 rounded-lg flex items-center gap-2">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {t.quickAmountTip} ({formatDigits((parsedAmount / 1000).toFixed(1), lang)}{' '}
                      {lang === 'fa' ? 'میلیون تومان' : 'M Tomans'})
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
                  {QUICK_AMOUNTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleQuickAdd(q)}
                      className="px-2.5 py-1.5 text-xs tabular-nums font-medium rounded-lg bg-elevated border border-subtle text-secondary hover:text-primary hover:border-default hover:bg-hover active:scale-95 transition-colors cursor-pointer shrink-0"
                    >
                      +{formatDigits(q, lang)}
                    </button>
                  ))}
                  {amountKToman && (
                    <button
                      type="button"
                      onClick={() => setAmountKToman('')}
                      className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg text-muted hover:text-expense-text transition-colors ms-auto cursor-pointer shrink-0"
                    >
                      {t.quickChipClear}
                    </button>
                  )}
                </div>
              </div>

              {/* 1-Tap Jalali Date Pills */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-secondary flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-muted" />
                    <span>{t.dateLabel}</span>
                  </span>
                  <span className="text-[11px] tabular-nums text-muted">
                    {formatDigits(effectiveJalaliDate, lang)}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5 p-1 bg-sunken rounded-xl border border-subtle">
                  <button
                    type="button"
                    onClick={() => setDateMode('today')}
                    aria-pressed={dateMode === 'today'}
                    className={`py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                      dateMode === 'today'
                        ? 'bg-accent-subtle text-accent-text border border-accent-border'
                        : 'text-muted hover:text-primary border border-transparent'
                    }`}
                  >
                    {t.dateToday}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDateMode('yesterday')}
                    aria-pressed={dateMode === 'yesterday'}
                    className={`py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                      dateMode === 'yesterday'
                        ? 'bg-accent-subtle text-accent-text border border-accent-border'
                        : 'text-muted hover:text-primary border border-transparent'
                    }`}
                  >
                    {t.dateYesterday}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDateMode('custom')}
                    aria-pressed={dateMode === 'custom'}
                    className={`py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                      dateMode === 'custom'
                        ? 'bg-accent-subtle text-accent-text border border-accent-border'
                        : 'text-muted hover:text-primary border border-transparent'
                    }`}
                  >
                    {t.dateCustom}
                  </button>
                </div>

                {dateMode === 'custom' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                    <div>
                      <label className="block text-[10px] text-muted mb-1">{t.customDateJalaliLabel}</label>
                      <input
                        type="text"
                        value={customJalaliDate}
                        onChange={(e) => handleCustomJalaliChange(e.target.value)}
                        placeholder="1405/09/27"
                        dir="ltr"
                        className="w-full bg-sunken border border-default focus:border-accent-solid rounded-lg px-3 py-2 text-xs tabular-nums text-primary focus:outline-none text-left"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-muted mb-1">{t.customDateGregorianLabel}</label>
                      <input
                        type="date"
                        value={customGregorianDate}
                        onChange={(e) => handleCustomGregorianChange(e.target.value)}
                        dir="ltr"
                        className="w-full bg-sunken border border-default focus:border-accent-solid rounded-lg px-3 py-2 text-xs tabular-nums text-primary focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* CategoryTile Grid */}
              {type !== 'TRANSFER' && (
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-secondary flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-muted" />
                    <span>{t.categoryField}</span>
                  </span>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-36 sm:max-h-44 overflow-y-auto p-0.5">
                    {filteredCategories.map((cat) => (
                      <CategoryTile
                        key={cat.id}
                        name={cat.name}
                        icon={cat.icon}
                        color={cat.color}
                        selected={categoryId === cat.id}
                        onClick={() => setCategoryId(cat.id)}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Account Selector Pills */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-secondary flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-muted" />
                  <span>{type === 'TRANSFER' ? t.editTxFromAccount : t.accountField}</span>
                </label>
                <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                  {editableAccounts.map((acc) => {
                    const isSelected = accountId === acc.id;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => setAccountId(acc.id)}
                        aria-pressed={isSelected}
                        className={`px-3 py-2 rounded-xl border text-start transition-colors cursor-pointer shrink-0 flex flex-col gap-0.5 ${
                          isSelected
                            ? 'border-accent-solid bg-accent-subtle text-primary'
                            : 'border-subtle bg-sunken/70 text-secondary hover:bg-hover hover:border-default'
                        }`}
                      >
                        <span className="text-xs font-semibold whitespace-nowrap">{acc.name}</span>
                        <span className="text-[10px] tabular-nums text-muted whitespace-nowrap">
                          {formatKToman(acc.balance_ktoman, false, true, lang)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {type === 'TRANSFER' && (
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-secondary flex items-center gap-1.5">
                    <ArrowRightLeft className="w-3.5 h-3.5 text-muted" />
                    <span>{t.editTxToAccount}</span>
                  </label>
                  <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                    {editableAccounts
                      .filter((a) => a.id !== accountId)
                      .map((acc) => {
                        const isSelected = toAccountId === acc.id;
                        return (
                          <button
                            key={acc.id}
                            type="button"
                            onClick={() => setToAccountId(acc.id)}
                            aria-pressed={isSelected}
                            className={`px-3 py-2 rounded-xl border text-start transition-colors cursor-pointer shrink-0 flex flex-col gap-0.5 ${
                              isSelected
                                ? 'border-accent-solid bg-accent-subtle text-primary'
                                : 'border-subtle bg-sunken/70 text-secondary hover:bg-hover hover:border-default'
                            }`}
                          >
                            <span className="text-xs font-semibold whitespace-nowrap">{acc.name}</span>
                            <span className="text-[10px] tabular-nums text-muted whitespace-nowrap">
                              {formatKToman(acc.balance_ktoman, false, true, lang)}
                            </span>
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Description */}
              <div className="space-y-1">
                <label htmlFor="edit-tx-note" className="text-xs font-semibold text-secondary">
                  {t.noteField}
                </label>
                <input
                  id="edit-tx-note"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t.notePlaceholder}
                  className="w-full bg-sunken border border-default focus:border-accent-solid rounded-xl px-3.5 py-2.5 text-xs text-primary placeholder:text-disabled focus:outline-none transition-colors"
                />
              </div>
            </div>

            {/* Sticky Submit Actions */}
            <div className="shrink-0 px-5 sm:px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-surface border-t border-subtle flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="btn-secondary text-xs py-2.5 px-4 cursor-pointer"
                disabled={loading}
              >
                {t.cancelBtn}
              </button>
              <button
                type="submit"
                disabled={loading}
                className="btn-primary flex-1 sm:flex-initial text-xs py-2.5 px-6 cursor-pointer"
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
  );
};
