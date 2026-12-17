import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Sparkles,
  ArrowRightLeft,
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard,
  Tag,
  CheckCircle,
  AlertCircle,
  Loader2,
  Plus,
} from 'lucide-react';
import { api, AccountDTO, CategoryDTO, ParsedSMSDTO } from '../lib/api';
import { getCurrentJalali } from '../lib/jalali';
import { formatRials, kTomanToRials, formatDigits, formatKToman } from '../lib/currency';
import { Language, translations } from '../lib/i18n';

interface QuickEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  accounts: AccountDTO[];
  categories: CategoryDTO[];
  lang?: Language;
  onOpenAddCategory?: () => void;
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
}) => {
  const t = translations[lang];
  const [mode, setMode] = useState<'manual' | 'sms'>('manual');
  const [type, setType] = useState<'EXPENSE' | 'INCOME' | 'TRANSFER'>('EXPENSE');
  const [amountKToman, setAmountKToman] = useState<string>('');
  const [accountId, setAccountId] = useState<string>('');
  const [toAccountId, setToAccountId] = useState<string>('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [date, setDate] = useState<string>('');

  // SMS Box state
  const [smsText, setSmsText] = useState<string>('');
  const [isParsingSms, setIsParsingSms] = useState<boolean>(false);
  const [parsedSms, setParsedSms] = useState<ParsedSMSDTO | null>(null);
  const [smsError, setSmsError] = useState<string | null>(null);

  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const amountInputRef = useRef<HTMLInputElement>(null);
  const smsInputRef = useRef<HTMLTextAreaElement>(null);

  // Reset form state only when modal opens
  useEffect(() => {
    if (isOpen) {
      const jNow = getCurrentJalali();
      setDate(jNow.formatted);
      setError(null);
      setSmsError(null);
      setParsedSms(null);
      setSmsText('');
      setAmountKToman('');
      setDescription('');
    }
  }, [isOpen]);

  // Populate default account and category when available
  useEffect(() => {
    if (!isOpen) return;
    if (accounts.length > 0 && !accountId) {
      setAccountId(accounts[0].id);
    }
    if (categories.length > 0 && !categoryId) {
      const defaultCat = categories.find((c) => c.slug === 'groceries') || categories[0];
      setCategoryId(defaultCat.id);
    }
  }, [isOpen, accounts, categories, accountId, categoryId]);

  // Auto-focus active mode input
  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      if (mode === 'sms') {
        smsInputRef.current?.focus();
      } else {
        amountInputRef.current?.focus();
      }
    }, 30);
    return () => clearTimeout(timer);
  }, [isOpen, mode]);

  const handleQuickAdd = (chipAmount: number) => {
    const current = parseFloat(amountKToman || '0');
    const nextVal = (isNaN(current) ? 0 : current) + chipAmount;
    setAmountKToman(String(nextVal));
  };

  // Handle ESC key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const parseTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Handle SMS paste / parsing
  const handleParseSms = async (textToParse: string) => {
    if (!textToParse || textToParse.trim().length < 10) return;
    setIsParsingSms(true);
    setSmsError(null);
    try {
      const result = await api.parseSMS(textToParse);
      setParsedSms(result);
      // Auto fill form fields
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
        setDate(result.jalali_date);
      }
      setType(result.transaction_type === 'CREDIT' ? 'INCOME' : 'EXPENSE');
    } catch (err: any) {
      setSmsError(err.message || (lang === 'fa' ? 'قالب پیامک بانکی شناسایی نشد.' : 'Bank SMS format unrecognized.'));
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
      // Instant parse on paste in < 50ms
      handleParseSms(pasted);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const amt = parseFloat(amountKToman);
    if (!amt || amt <= 0) {
      setError(lang === 'fa' ? 'لطفاً مبلغ معتبری به کیلوتومان وارد نمایید.' : 'Please enter a valid amount in k-Toman.');
      return;
    }
    if (!accountId) {
      setError(lang === 'fa' ? 'لطفاً حساب مبدأ را انتخاب کنید.' : 'Please select an account.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const defaultDesc = type === 'EXPENSE'
        ? (lang === 'fa' ? 'هزینه ثبت سریع' : 'Quick Outflow')
        : type === 'INCOME'
        ? (lang === 'fa' ? 'درآمد ثبت سریع' : 'Quick Inflow')
        : (lang === 'fa' ? 'انتقال حساب' : 'Transfer');

      await api.createQuickEntry({
        amount_ktoman: amt,
        type,
        account_id: accountId,
        to_account_id: type === 'TRANSFER' ? toAccountId : undefined,
        category_id: type !== 'TRANSFER' ? categoryId : undefined,
        description: description.trim() || defaultDesc,
        date,
        raw_sms: mode === 'sms' ? smsText : undefined,
      });

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error recording transaction.');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const currentRials = parseFloat(amountKToman) ? kTomanToRials(parseFloat(amountKToman)) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-card border border-border/80 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[90vh] animate-slide-up sm:animate-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-border/60 flex items-center justify-between bg-secondary/30">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-accent/15 text-accent flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-accent" />
            </div>
            <div>
              <h3 className="font-bold text-base text-foreground flex items-center gap-2">
                <span>{t.modalTitle}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground border border-border font-mono">
                  {lang === 'fa' ? 'Esc برای خروج' : 'Esc to exit'}
                </span>
              </h3>
              <p className="text-xs text-muted-foreground">
                {lang === 'fa' ? 'ثبت اتمیک در دفتر کل لجر دوطرفه' : 'Atomic double-entry ledger settlement'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground transition-colors p-1.5 rounded-lg hover:bg-muted/50 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Selector */}
        <div className="px-6 pt-4 flex gap-2">
          <button
            type="button"
            onClick={() => setMode('manual')}
            className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              mode === 'manual'
                ? 'bg-accent/15 text-accent border border-accent/40 shadow-sm'
                : 'bg-muted/40 text-muted-foreground border border-border hover:text-foreground'
            }`}
          >
            {lang === 'fa' ? 'ورود دستی کیبورد' : 'Keyboard Entry'}
          </button>
          <button
            type="button"
            onClick={() => setMode('sms')}
            className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              mode === 'sms'
                ? 'bg-accent/15 text-accent border border-accent/40 shadow-sm'
                : 'bg-muted/40 text-muted-foreground border border-border hover:text-foreground'
            }`}
          >
            <span>{lang === 'fa' ? 'جعبه هوشمند پیامک بانک' : 'Smart Bank SMS Parser'}</span>
            <span className="text-[10px] bg-accent/20 text-accent-light px-1.5 py-0.2 rounded-full">
              {lang === 'fa' ? 'زیر ۱ ثانیه' : '<1 sec'}
            </span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {error && (
            <div className="p-3 rounded-lg bg-destructive/15 border border-destructive/30 text-destructive text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* SMS Parsing Box */}
          {mode === 'sms' && (
            <div className="space-y-3 p-4 rounded-xl bg-secondary/20 border border-border/80">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-accent" />
                  <span>{t.smsParserHeader}</span>
                </label>
                {isParsingSms && (
                  <span className="text-xs text-accent flex items-center gap-1">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>{lang === 'fa' ? 'در حال استخراج...' : 'Parsing SMS...'}</span>
                  </span>
                )}
              </div>

              <textarea
                ref={smsInputRef}
                value={smsText}
                onChange={handleSmsChange}
                onPaste={handleSmsPaste}
                placeholder={t.smsPlaceholder}
                rows={3}
                className="w-full bg-background border border-border focus:border-accent rounded-lg p-3 text-xs font-mono text-foreground focus:outline-none transition-colors"
                dir={lang === 'fa' ? 'rtl' : 'ltr'}
              />

              {parsedSms && (
                <div className="p-3 rounded-lg bg-accent/10 border border-accent/30 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-accent-light">
                    <span className="flex items-center gap-1">
                      <CheckCircle className="w-4 h-4 text-accent" />
                      <span>{parsedSms.bank} SMS Parsed</span>
                    </span>
                    <span className="font-mono">
                      {lang === 'fa' ? 'اطمینان:' : 'Confidence:'} {formatDigits(Math.round(parsedSms.confidence * 100), lang)}%
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div className="bg-card p-2 rounded border border-border/60">
                      <span className="text-muted-foreground block text-[10px]">{t.amountLabel}</span>
                      <span className="font-mono font-bold text-foreground">
                        {formatKToman(parsedSms.amount_ktoman, false, true, lang)}
                      </span>
                    </div>
                    <div className="bg-card p-2 rounded border border-border/60">
                      <span className="text-muted-foreground block text-[10px]">{lang === 'fa' ? 'نوع' : 'Type'}</span>
                      <span className="font-semibold text-foreground">
                        {parsedSms.transaction_type === 'DEBIT' ? t.typeExpense : t.typeIncome}
                      </span>
                    </div>
                    <div className="bg-card p-2 rounded border border-border/60">
                      <span className="text-muted-foreground block text-[10px]">{t.accountLabel}</span>
                      <span className="font-mono text-foreground">
                        {parsedSms.card_last_4 ? `...${parsedSms.card_last_4}` : 'N/A'}
                      </span>
                    </div>
                    <div className="bg-card p-2 rounded border border-border/60">
                      <span className="text-muted-foreground block text-[10px]">{t.dateLabel}</span>
                      <span className="font-mono text-foreground">
                        {formatDigits(parsedSms.jalali_date, lang)}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {smsError && (
                <p className="text-xs text-destructive flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>{smsError}</span>
                </p>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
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
                <span>{lang === 'fa' ? 'انتقال حساب' : 'Transfer'}</span>
              </button>
            </div>

            {/* Amount Input with Live Conversion Preview */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-foreground">
                  {t.amountField}:
                </label>
                {currentRials > 0 && (
                  <span className="text-[11px] text-accent-light font-mono">
                    {lang === 'fa' ? 'معادل: ' : 'Equivalent: '}{formatRials(currentRials, lang)}
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  ref={amountInputRef}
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

              {parseFloat(amountKToman) >= 10000 && (
                <div className="mt-1.5 text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1.5 rounded-lg flex items-center gap-1.5">
                  <span>💡</span>
                  <span>
                    {t.quickAmountTip} ({formatDigits((parseFloat(amountKToman) / 1000).toFixed(1), lang)}{' '}
                    {lang === 'fa' ? 'میلیون تومان' : 'M Tomans'})
                  </span>
                </div>
              )}

              {/* Quick-Add Amount Chips */}
              <div className="flex items-center gap-1.5 mt-2 overflow-x-auto pb-1 scrollbar-none">
                <span className="text-[10px] uppercase font-semibold text-muted-foreground tracking-wider shrink-0">
                  {lang === 'fa' ? 'افزودن سریع:' : 'Quick:'}
                </span>
                {QUICK_AMOUNTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleQuickAdd(q)}
                    className="px-2.5 py-1 text-xs font-mono font-medium rounded-lg bg-secondary/70 border border-border text-muted-foreground hover:text-foreground hover:border-accent/50 active:scale-95 transition-all cursor-pointer shrink-0"
                  >
                    +{formatDigits(q, lang)}
                  </button>
                ))}
                {amountKToman && (
                  <button
                    type="button"
                    onClick={() => setAmountKToman('')}
                    className="px-2 py-1 text-[11px] font-medium rounded-lg text-muted-foreground hover:text-destructive transition-colors ms-auto cursor-pointer shrink-0"
                  >
                    {t.quickChipClear}
                  </button>
                )}
              </div>
            </div>

            {/* Account Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                  <CreditCard className="w-3.5 h-3.5 text-muted-foreground" />
                  <span>{type === 'TRANSFER' ? (lang === 'fa' ? 'از حساب مبدأ' : 'From Account') : t.accountField}</span>
                </label>
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="w-full bg-background border border-border focus:border-accent rounded-lg p-2.5 text-xs text-foreground focus:outline-none cursor-pointer"
                  required
                >
                  {accounts.map((acc) => (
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
                    <span>{lang === 'fa' ? 'به حساب مقصد' : 'To Account'}</span>
                  </label>
                  <select
                    value={toAccountId}
                    onChange={(e) => setToAccountId(e.target.value)}
                    className="w-full bg-background border border-border focus:border-accent rounded-lg p-2.5 text-xs text-foreground focus:outline-none cursor-pointer"
                    required
                  >
                    <option value="">{lang === 'fa' ? 'انتخاب حساب مقصد...' : 'Select destination...'}</option>
                    {accounts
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
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                      <Tag className="w-3.5 h-3.5 text-muted-foreground" />
                      <span>{t.categoryField}</span>
                    </label>
                    {onOpenAddCategory && (
                      <button
                        type="button"
                        onClick={onOpenAddCategory}
                        className="text-[11px] text-accent hover:text-accent-light flex items-center gap-0.5 cursor-pointer font-medium"
                      >
                        <Plus className="w-3 h-3" />
                        <span>{t.addCategoryBtn}</span>
                      </button>
                    )}
                  </div>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full bg-background border border-border focus:border-accent rounded-lg p-2.5 text-xs text-foreground focus:outline-none cursor-pointer"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name} ({cat.type === 'EXPENSE' ? t.typeExpense : t.typeIncome})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Description & Date */}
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

            {/* Submit Action Buttons */}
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
    </div>
  );
};
