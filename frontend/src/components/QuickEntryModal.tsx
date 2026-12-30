import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  X,
  ArrowRightLeft,
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard,
  Tag,
  CheckCircle,
  AlertCircle,
  Loader2,
  Plus,
  Calendar,
  MessageSquareText,
  Sparkles,
} from 'lucide-react';
import { api, AccountDTO, CategoryDTO, ParsedSMSDTO, TransactionDTO } from '../lib/api';
import {
  getTehranJalaliOffset,
  gregorianInputToJalali,
  jalaliStrToGregorianInput,
} from '../lib/jalali';
import { kTomanToRials, formatDigits, formatKToman } from '../lib/currency';
import { Language, translations } from '../lib/i18n';
import { useIdempotencyKey } from '../lib/idempotency';
import { CategoryTile } from './CategoryTile';

export interface QuickEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  accounts: AccountDTO[];
  categories: CategoryDTO[];
  lang?: Language;
  onOpenAddCategory?: () => void;
  recentTransactions?: TransactionDTO[];
}

const QUICK_AMOUNTS = [10, 50, 100, 500, 1000] as const;

export const QuickEntryModal: React.FC<QuickEntryModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  accounts,
  categories,
  lang = 'en',
  onOpenAddCategory,
  recentTransactions = [],
}) => {
  const t = translations[lang];

  const [type, setType] = useState<'EXPENSE' | 'INCOME' | 'TRANSFER'>('EXPENSE');
  const [amountKToman, setAmountKToman] = useState<string>('');
  const [accountId, setAccountId] = useState<string>('');
  const [toAccountId, setToAccountId] = useState<string>('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [description, setDescription] = useState<string>('');

  // Date pills state (Asia/Tehran safe)
  const [dateMode, setDateMode] = useState<'today' | 'yesterday' | 'custom'>('today');
  const [customJalaliDate, setCustomJalaliDate] = useState<string>('');
  const [customGregorianDate, setCustomGregorianDate] = useState<string>('');

  // Collapsible SMS Paste state
  const [isSmsOpen, setIsSmsOpen] = useState<boolean>(false);
  const [smsText, setSmsText] = useState<string>('');
  const [isParsingSms, setIsParsingSms] = useState<boolean>(false);
  const [parsedSms, setParsedSms] = useState<ParsedSMSDTO | null>(null);
  const [smsError, setSmsError] = useState<string | null>(null);

  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const amountInputRef = useRef<HTMLInputElement>(null);
  const smsInputRef = useRef<HTMLTextAreaElement>(null);
  const parseTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { getKey: getIdempotencyKey, resetKey: resetIdempotencyKey } = useIdempotencyKey();

  const todayJalali = useMemo(() => getTehranJalaliOffset(0).formatted, [isOpen]);
  const yesterdayJalali = useMemo(() => getTehranJalaliOffset(-1).formatted, [isOpen]);

  const effectiveJalaliDate = useMemo(() => {
    if (dateMode === 'today') return todayJalali;
    if (dateMode === 'yesterday') return yesterdayJalali;
    return customJalaliDate.trim() || todayJalali;
  }, [dateMode, todayJalali, yesterdayJalali, customJalaliDate]);

  // Order categories by usage frequency in recentTransactions, filtered by active type
  const orderedCategories = useMemo(() => {
    if (type === 'TRANSFER') return [];

    const filtered = categories.filter((c) => c.type.toUpperCase() === type);
    const pool = filtered.length > 0 ? filtered : categories;

    const usageCounts = new Map<string, number>();
    for (const tx of recentTransactions) {
      if (tx.category_id && (tx.status || '').toUpperCase() !== 'VOIDED') {
        usageCounts.set(tx.category_id, (usageCounts.get(tx.category_id) ?? 0) + 1);
      }
    }

    const originalIndex = new Map<string, number>();
    pool.forEach((cat, idx) => originalIndex.set(cat.id, idx));

    return [...pool].sort((a, b) => {
      const diff = (usageCounts.get(b.id) ?? 0) - (usageCounts.get(a.id) ?? 0);
      if (diff !== 0) return diff;
      return (originalIndex.get(a.id) ?? 0) - (originalIndex.get(b.id) ?? 0);
    });
  }, [categories, type, recentTransactions]);

  // Reset form state and idempotency key when modal opens/closes
  useEffect(() => {
    resetIdempotencyKey();
    if (isOpen) {
      const jNow = getTehranJalaliOffset(0).formatted;
      setDateMode('today');
      setCustomJalaliDate(jNow);
      setCustomGregorianDate(jalaliStrToGregorianInput(jNow));
      setError(null);
      setSmsError(null);
      setParsedSms(null);
      setSmsText('');
      setIsSmsOpen(false);
      setAmountKToman('');
      setDescription('');
    }
    return () => {
      if (parseTimeoutRef.current) {
        clearTimeout(parseTimeoutRef.current);
      }
      resetIdempotencyKey();
    };
  }, [isOpen, resetIdempotencyKey]);

  // Reset idempotency key whenever payload inputs change
  useEffect(() => {
    resetIdempotencyKey();
  }, [
    type,
    amountKToman,
    accountId,
    toAccountId,
    categoryId,
    description,
    dateMode,
    customJalaliDate,
    customGregorianDate,
    isSmsOpen,
    smsText,
    resetIdempotencyKey,
  ]);

  // Ensure default source and destination accounts when available
  useEffect(() => {
    if (!isOpen) return;
    if (accounts.length > 0 && !accounts.some((a) => a.id === accountId)) {
      setAccountId(accounts[0].id);
    }
  }, [isOpen, accounts, accountId]);

  useEffect(() => {
    if (!isOpen || type !== 'TRANSFER') return;
    const candidates = accounts.filter((a) => a.id !== accountId);
    if (candidates.length > 0 && !candidates.some((a) => a.id === toAccountId)) {
      setToAccountId(candidates[0].id);
    } else if (candidates.length === 0) {
      setToAccountId('');
    }
  }, [isOpen, type, accounts, accountId, toAccountId]);

  // Ensure selected category stays valid for the active type
  useEffect(() => {
    if (!isOpen || type === 'TRANSFER') return;
    if (orderedCategories.length > 0 && !orderedCategories.some((c) => c.id === categoryId)) {
      const groceries = orderedCategories.find((c) => c.slug === 'groceries');
      setCategoryId((groceries ?? orderedCategories[0]).id);
    }
  }, [isOpen, type, orderedCategories, categoryId]);

  // Auto-focus amount input (or SMS input when opened)
  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      if (isSmsOpen) {
        smsInputRef.current?.focus();
      } else {
        amountInputRef.current?.focus();
      }
    }, 30);
    return () => clearTimeout(timer);
  }, [isOpen, isSmsOpen]);

  // Close on Escape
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

  const handleQuickAdd = (chipAmount: number) => {
    const current = parseFloat(amountKToman || '0');
    const nextVal = (isNaN(current) ? 0 : current) + chipAmount;
    setAmountKToman(String(nextVal));
  };

  const applyResolvedJalaliDate = (jalaliStr: string) => {
    if (jalaliStr === todayJalali) {
      setDateMode('today');
    } else if (jalaliStr === yesterdayJalali) {
      setDateMode('yesterday');
    } else {
      setDateMode('custom');
      setCustomJalaliDate(jalaliStr);
      const iso = jalaliStrToGregorianInput(jalaliStr);
      if (iso) setCustomGregorianDate(iso);
    }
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

  const handleParseSms = async (textToParse: string) => {
    if (!textToParse || textToParse.trim().length < 10) return;
    setIsParsingSms(true);
    setSmsError(null);
    try {
      const result = await api.parseSMS(textToParse);
      setParsedSms(result);
      setAmountKToman(String(result.amount_ktoman));
      if (result.matched_account_id) {
        setAccountId(result.matched_account_id);
      }
      if (result.detected_category_id) {
        setCategoryId(result.detected_category_id);
      }
      if (result.description) {
        setDescription(result.description);
      }
      if (result.jalali_date) {
        applyResolvedJalaliDate(result.jalali_date);
      }
      setType(result.transaction_type === 'CREDIT' ? 'INCOME' : 'EXPENSE');
    } catch (err: unknown) {
      setSmsError(
        err instanceof Error
          ? err.message
          : lang === 'fa'
          ? 'قالب پیامک بانکی شناسایی نشد.'
          : 'Bank SMS format unrecognized.'
      );
    } finally {
      setIsParsingSms(false);
    }
  };

  const handleSmsChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setSmsText(val);
    if (parseTimeoutRef.current) {
      clearTimeout(parseTimeoutRef.current);
    }
    if (val.trim().length > 15) {
      parseTimeoutRef.current = setTimeout(() => {
        handleParseSms(val);
      }, 300);
    } else {
      setParsedSms(null);
    }
  };

  const handleSmsPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (pasted && pasted.trim().length > 10) {
      if (parseTimeoutRef.current) {
        clearTimeout(parseTimeoutRef.current);
      }
      handleParseSms(pasted);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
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
      setError(lang === 'fa' ? 'لطفاً حساب مبدأ را انتخاب کنید.' : 'Please select an account.');
      return;
    }
    if (type === 'TRANSFER') {
      if (!toAccountId) {
        setError(
          lang === 'fa' ? 'لطفاً حساب مقصد را انتخاب کنید.' : 'Please select a destination account.'
        );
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
      const defaultDesc =
        type === 'EXPENSE'
          ? lang === 'fa'
            ? 'هزینه ثبت سریع'
            : 'Quick Outflow'
          : type === 'INCOME'
          ? lang === 'fa'
            ? 'درآمد ثبت سریع'
            : 'Quick Inflow'
          : lang === 'fa'
          ? 'انتقال حساب'
          : 'Transfer';

      await api.createQuickEntry(
        {
          amount_ktoman: amt,
          type,
          account_id: accountId,
          to_account_id: type === 'TRANSFER' ? toAccountId : undefined,
          category_id: type !== 'TRANSFER' ? categoryId : undefined,
          description: description.trim() || defaultDesc,
          date: effectiveJalaliDate,
          raw_sms: isSmsOpen && smsText.trim() ? smsText : undefined,
        },
        { idempotencyKey: getIdempotencyKey() }
      );

      resetIdempotencyKey();
      onSuccess();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error recording transaction.');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const parsedAmount = parseFloat(amountKToman);
  const hasValidAmount = !Number.isNaN(parsedAmount) && parsedAmount > 0;
  const equivalentTomans = hasValidAmount ? Math.round(parsedAmount * 1000) : 0;
  const currentRials = hasValidAmount ? kTomanToRials(parsedAmount) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-entry-modal-title"
      dir={lang === 'fa' ? 'rtl' : 'ltr'}
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-surface border border-default rounded-t-3xl sm:rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[90vh] animate-slide-up sm:animate-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Pull Handle */}
        <div className="w-10 h-1 bg-strong/60 rounded-full mx-auto mt-2.5 mb-0.5 sm:hidden shrink-0" />

        {/* Modal Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-separator flex items-center justify-between gap-3 bg-elevated/40 shrink-0">
          <div className="min-w-0">
            <h3
              id="quick-entry-modal-title"
              className="font-semibold text-base text-primary flex items-center gap-2 truncate"
            >
              <span>{t.modalTitle}</span>
            </h3>
            <p className="text-xs text-muted flex items-center gap-1.5 mt-0.5 tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-accent-text shrink-0" />
              <span>{formatDigits(effectiveJalaliDate, lang)}</span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsSmsOpen((prev) => !prev)}
              aria-expanded={isSmsOpen}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-colors cursor-pointer ${
                isSmsOpen
                  ? 'bg-accent-subtle text-accent-text border-accent-border'
                  : 'bg-elevated text-secondary border-default hover:bg-hover hover:text-primary'
              }`}
            >
              <MessageSquareText className="w-3.5 h-3.5" />
              <span>{t.smsPasteBtn}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={t.drillClose}
              className="text-muted hover:text-primary transition-colors p-1.5 rounded-lg hover:bg-hover cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Form with Scrollable Body + Sticky Footer */}
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1 min-h-0">
          {error && (
            <div className="p-3 rounded-xl bg-expense-subtle border border-expense-border text-expense-text text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Collapsible SMS Parser */}
          {isSmsOpen && (
            <div className="space-y-3 p-3.5 rounded-xl bg-sunken border border-default">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-primary flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-accent-text" />
                  <span>{t.smsParserHeader}</span>
                </label>
                <button
                  type="button"
                  onClick={() => handleParseSms(smsText)}
                  disabled={isParsingSms || smsText.trim().length < 10}
                  className="btn-secondary text-[11px] py-1 px-2.5 disabled:opacity-50"
                >
                  {isParsingSms ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <span>{t.smsParseAndFill}</span>
                  )}
                </button>
              </div>

              <textarea
                ref={smsInputRef}
                value={smsText}
                onChange={handleSmsChange}
                onPaste={handleSmsPaste}
                placeholder={t.smsPlaceholder}
                rows={3}
                className="w-full bg-surface border border-default focus:border-accent-solid rounded-lg p-2.5 text-xs font-mono text-primary placeholder:text-disabled focus:outline-none transition-colors"
                dir="auto"
              />

              {parsedSms && (
                <div className="p-2.5 rounded-lg bg-accent-subtle border border-accent-border flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-1.5 font-semibold text-accent-text">
                    <CheckCircle className="w-3.5 h-3.5" />
                    <span>{parsedSms.bank}</span>
                  </span>
                  <span className="tabular-nums text-secondary">
                    {formatKToman(parsedSms.amount_ktoman, false, true, lang)} •{' '}
                    {formatDigits(parsedSms.jalali_date, lang)}
                  </span>
                </div>
              )}

              {smsError && (
                <p className="text-xs text-expense-text flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{smsError}</span>
                </p>
              )}
            </div>
          )}

          {/* Segmented Type Toggle: Expense | Income | Transfer */}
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

          {/* Focused Numeric Amount Input + Live Badge + Quick Chips */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="quick-entry-amount" className="text-xs font-semibold text-secondary">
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
                id="quick-entry-amount"
                ref={amountInputRef}
                type="number"
                inputMode="decimal"
                step="any"
                min="0.01"
                autoFocus
                required
                value={amountKToman}
                onChange={(e) => setAmountKToman(e.target.value)}
                placeholder="0"
                dir="ltr"
                className="w-full bg-sunken border border-default focus:border-accent-solid rounded-xl py-3 pl-4 pr-20 text-2xl tabular-nums font-bold text-primary placeholder:text-disabled focus:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors text-left [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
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

            {/* Quick-Add Chips */}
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

          {/* 1-Tap Tehran-safe Jalali Date Pills */}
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

          {/* Usage-ordered CategoryTile Grid */}
          {type !== 'TRANSFER' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-secondary flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-muted" />
                  <span>{t.categoryField}</span>
                </span>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-36 sm:max-h-44 overflow-y-auto p-0.5">
                {orderedCategories.map((cat) => (
                  <CategoryTile
                    key={cat.id}
                    name={cat.name}
                    icon={cat.icon}
                    color={cat.color}
                    selected={categoryId === cat.id}
                    onClick={() => setCategoryId(cat.id)}
                  />
                ))}

                {onOpenAddCategory && (
                  <button
                    type="button"
                    onClick={onOpenAddCategory}
                    className="p-2.5 min-h-[68px] rounded-xl border border-dashed border-default bg-elevated/40 hover:bg-hover hover:border-strong text-muted hover:text-primary flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <span className="w-7 h-7 rounded-lg border border-subtle bg-surface flex items-center justify-center">
                      <Plus className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-[11px] font-medium truncate w-full text-center leading-tight">
                      +{t.newCategoryTile}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Account Selector Pills */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-secondary flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-muted" />
              <span>{type === 'TRANSFER' ? t.fromAccountLabel : t.accountField}</span>
            </label>
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
              {accounts.map((acc) => {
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

          {/* Destination Account Pills (Transfer only) */}
          {type === 'TRANSFER' && (
            <div className="space-y-2">
              <label className="text-xs font-semibold text-secondary flex items-center gap-1.5">
                <ArrowRightLeft className="w-3.5 h-3.5 text-muted" />
                <span>{t.toAccountLabel}</span>
              </label>
              <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                {accounts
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

          {/* Optional 1-line Note */}
          <div className="space-y-1">
            <label htmlFor="quick-entry-note" className="text-xs font-semibold text-secondary">
              {t.noteField}
            </label>
            <input
              id="quick-entry-note"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t.notePlaceholder}
              className="w-full bg-sunken border border-default focus:border-accent-solid rounded-xl px-3.5 py-2.5 text-xs text-primary placeholder:text-disabled focus:outline-none transition-colors"
            />
          </div>
          </div>

          {/* Sticky Primary Save Action + Mobile Safe Area */}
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
                  <span>{t.recording}</span>
                </>
              ) : (
                <>
                  <CheckCircle className="w-4 h-4" />
                  <span>{t.submitTxBtn}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
