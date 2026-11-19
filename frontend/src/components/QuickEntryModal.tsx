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
} from 'lucide-react';
import { api, AccountDTO, CategoryDTO, ParsedSMSDTO } from '../lib/api';
import { getCurrentJalali } from '../lib/jalali';
import { formatRials, kTomanToRials, toPersianDigits } from '../lib/currency';

interface QuickEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  accounts: AccountDTO[];
  categories: CategoryDTO[];
}

export const QuickEntryModal: React.FC<QuickEntryModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  accounts,
  categories,
}) => {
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

  // Initialize defaults on open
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

      if (accounts.length > 0 && !accountId) {
        setAccountId(accounts[0].id);
      }
      if (categories.length > 0 && !categoryId) {
        const defaultCat = categories.find((c) => c.slug === 'groceries') || categories[0];
        setCategoryId(defaultCat.id);
      }

      // Fast auto-focus within <50ms
      setTimeout(() => {
        if (mode === 'sms') {
          smsInputRef.current?.focus();
        } else {
          amountInputRef.current?.focus();
        }
      }, 30);
    }
  }, [isOpen, mode, accounts, categories]);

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
      setSmsError(err.message || 'قالب پیامک بانکی شناسایی نشد.');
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
      setError('لطفاً مبلغ معتبری به کیلوتومان وارد نمایید.');
      return;
    }
    if (!accountId) {
      setError('لطفاً حساب مبدأ را انتخاب کنید.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await api.createQuickEntry({
        amount_ktoman: amt,
        type,
        account_id: accountId,
        to_account_id: type === 'TRANSFER' ? toAccountId : undefined,
        category_id: type !== 'TRANSFER' ? categoryId : undefined,
        description: description.trim() || (type === 'EXPENSE' ? 'هزینه ثبت سریع' : type === 'INCOME' ? 'درآمد ثبت سریع' : 'انتقال حساب'),
        date,
        raw_sms: mode === 'sms' ? smsText : undefined,
      });

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'خطا در ثبت تراکنش.');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const currentRials = parseFloat(amountKToman) ? kTomanToRials(parseFloat(amountKToman)) : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in">
      <div
        className="w-full max-w-xl bg-card border border-border/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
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
                <span>ثبت تراکنش سریع</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground border border-border font-mono">
                  Esc برای خروج
                </span>
              </h3>
              <p className="text-xs text-muted-foreground">ثبت اتمیک در دفتر کل لجر دوطرفه</p>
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
                ? 'bg-accent/15 text-accent border border-accent/30'
                : 'bg-muted/40 text-muted-foreground border border-border hover:text-foreground'
            }`}
          >
            ورود دستی کیبورد
          </button>
          <button
            type="button"
            onClick={() => setMode('sms')}
            className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              mode === 'sms'
                ? 'bg-accent/15 text-accent border border-accent/30'
                : 'bg-muted/40 text-muted-foreground border border-border hover:text-foreground'
            }`}
          >
            <span>جعبه هوشمند پیامک بانک</span>
            <span className="text-[10px] bg-accent/20 text-accent px-1.5 py-0.2 rounded-full">زیر ۱ ثانیه</span>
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
                  <span>متن پیامک بانک را اینجا بچسبانید (Paste):</span>
                </label>
                {isParsingSms && (
                  <span className="text-xs text-accent flex items-center gap-1">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>در حال استخراج...</span>
                  </span>
                )}
              </div>

              <textarea
                ref={smsInputRef}
                value={smsText}
                onChange={handleSmsChange}
                onPaste={handleSmsPaste}
                placeholder="مثال: بانک ملت\nبرداشت: ۱,۲۵۰,۰۰۰ ریال\nاز: ۶۱۰۴۳۳******۱۲۳۴\nمانده: ۴۵,۲۰۰,۰۰۰ ریال\n۱۴۰۳/۰۸/۲۵-۱۴:۳۲"
                rows={3}
                className="w-full bg-background border border-border focus:border-accent rounded-lg p-3 text-xs font-mono text-foreground focus:outline-none transition-colors"
                dir="rtl"
              />

              {parsedSms && (
                <div className="p-3 rounded-lg bg-accent/10 border border-accent/30 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-accent">
                    <span className="flex items-center gap-1">
                      <CheckCircle className="w-4 h-4" />
                      <span>پیامک بانک {parsedSms.bank} با موفقیت استخراج شد</span>
                    </span>
                    <span className="font-mono">اطمینان: {toPersianDigits(Math.round(parsedSms.confidence * 100))}٪</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div className="bg-card p-2 rounded border border-border/60">
                      <span className="text-muted-foreground block text-[10px]">مبلغ</span>
                      <span className="font-mono font-bold text-foreground">
                        {toPersianDigits(parsedSms.amount_ktoman)} ک.ت
                      </span>
                    </div>
                    <div className="bg-card p-2 rounded border border-border/60">
                      <span className="text-muted-foreground block text-[10px]">نوع</span>
                      <span className="font-semibold text-foreground">
                        {parsedSms.transaction_type === 'DEBIT' ? 'برداشت' : 'واریز'}
                      </span>
                    </div>
                    <div className="bg-card p-2 rounded border border-border/60">
                      <span className="text-muted-foreground block text-[10px]">کارت</span>
                      <span className="font-mono text-foreground">
                        {parsedSms.card_last_4 ? `...${parsedSms.card_last_4}` : 'نامشخص'}
                      </span>
                    </div>
                    <div className="bg-card p-2 rounded border border-border/60">
                      <span className="text-muted-foreground block text-[10px]">تاریخ</span>
                      <span className="font-mono text-foreground">
                        {toPersianDigits(parsedSms.jalali_date)}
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
                    ? 'bg-destructive/20 text-destructive border border-destructive/40'
                    : 'bg-muted/40 text-muted-foreground border border-border hover:text-foreground'
                }`}
              >
                <ArrowDownLeft className="w-3.5 h-3.5" />
                <span>هزینه / برداشت</span>
              </button>

              <button
                type="button"
                onClick={() => setType('INCOME')}
                className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  type === 'INCOME'
                    ? 'bg-accent/20 text-accent border border-accent/40'
                    : 'bg-muted/40 text-muted-foreground border border-border hover:text-foreground'
                }`}
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                <span>درآمد / واریز</span>
              </button>

              <button
                type="button"
                onClick={() => setType('TRANSFER')}
                className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  type === 'TRANSFER'
                    ? 'bg-sky-500/20 text-sky-400 border border-sky-500/40'
                    : 'bg-muted/40 text-muted-foreground border border-border hover:text-foreground'
                }`}
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                <span>انتقال حساب</span>
              </button>
            </div>

            {/* Amount Input with Live Conversion Preview */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-foreground">
                  مبلغ به کیلوتومان (k-Toman):
                </label>
                {currentRials > 0 && (
                  <span className="text-[11px] text-accent font-mono">
                    معادل: {formatRials(currentRials)}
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
                  placeholder="مثلاً: 125.5 (معادل ۱۲۵,۵۰۰ تومان)"
                  className="w-full bg-background border border-border focus:border-accent rounded-lg py-2.5 px-3.5 text-lg font-mono font-bold text-foreground focus:outline-none transition-colors"
                  required
                />
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">
                  ک.ت
                </span>
              </div>
            </div>

            {/* Account Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                  <CreditCard className="w-3.5 h-3.5 text-muted-foreground" />
                  <span>{type === 'TRANSFER' ? 'از حساب مبدأ' : 'حساب بانکی'}</span>
                </label>
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="w-full bg-background border border-border focus:border-accent rounded-lg p-2.5 text-xs text-foreground focus:outline-none cursor-pointer"
                  required
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({toPersianDigits(acc.balance_formatted)})
                    </option>
                  ))}
                </select>
              </div>

              {type === 'TRANSFER' ? (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                    <CreditCard className="w-3.5 h-3.5 text-muted-foreground" />
                    <span>به حساب مقصد</span>
                  </label>
                  <select
                    value={toAccountId}
                    onChange={(e) => setToAccountId(e.target.value)}
                    className="w-full bg-background border border-border focus:border-accent rounded-lg p-2.5 text-xs text-foreground focus:outline-none cursor-pointer"
                    required
                  >
                    <option value="">انتخاب حساب مقصد...</option>
                    {accounts
                      .filter((a) => a.id !== accountId)
                      .map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name} ({toPersianDigits(acc.balance_formatted)})
                        </option>
                      ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                    <Tag className="w-3.5 h-3.5 text-muted-foreground" />
                    <span>دسته‌بندی</span>
                  </label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full bg-background border border-border focus:border-accent rounded-lg p-2.5 text-xs text-foreground focus:outline-none cursor-pointer"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name} ({cat.type === 'EXPENSE' ? 'هزینه' : 'درآمد'})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Description & Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">شرح تراکنش:</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="مثال: خرید مواد غذایی / اسنپ"
                  className="w-full bg-background border border-border focus:border-accent rounded-lg p-2.5 text-xs text-foreground focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">تاریخ خورشیدی:</label>
                <input
                  type="text"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  placeholder="1403/08/25"
                  className="w-full bg-background border border-border focus:border-accent rounded-lg p-2.5 text-xs font-mono text-foreground focus:outline-none"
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
                انصراف
              </button>
              <button
                type="submit"
                disabled={loading}
                className="btn-primary text-xs py-2.5 px-6 cursor-pointer flex items-center gap-1.5"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>در حال ثبت اتمیک...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-4 h-4" />
                    <span>ثبت نهایی تراکنش [Enter]</span>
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
