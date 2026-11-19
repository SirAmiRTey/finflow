import React, { useState } from 'react';
import { X, CreditCard, Plus, Loader2, AlertCircle } from 'lucide-react';
import { api } from '../lib/api';

interface AddAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const AddAccountModal: React.FC<AddAccountModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  if (!isOpen) return null;

  const [name, setName] = useState<string>('');
  const [bankName, setBankName] = useState<string>('PASARGAD');
  const [cardNumber, setCardNumber] = useState<string>('');
  const [initialBalanceKToman, setInitialBalanceKToman] = useState<string>('0');
  const [subtype, setSubtype] = useState<string>('BANK');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('نام حساب یا کارت الزامی است.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const cardMasked = cardNumber.trim()
        ? cardNumber.replace(/\D/g, '').replace(/(\d{6})\d{6}(\d{4})/, '$1******$2')
        : undefined;
      const cardLast4 = cardNumber.trim() ? cardNumber.replace(/\D/g, '').slice(-4) : undefined;

      await api.createAccount({
        name: name.trim(),
        account_type: 'ASSET',
        subtype,
        bank_name: subtype === 'BANK' ? bankName : undefined,
        card_number_masked: cardMasked,
        card_last_4: cardLast4,
        initial_balance_ktoman: parseFloat(initialBalanceKToman) || 0,
      });

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'خطا در افزودن حساب.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-md bg-card border border-border/80 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-border/60 flex items-center justify-between bg-secondary/30">
          <h3 className="font-bold text-base text-foreground flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-accent" />
            <span>افزودن حساب یا کارت بانکی</span>
          </h3>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground p-1.5 rounded-lg hover:bg-muted/50 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-destructive/15 border border-destructive/30 text-destructive text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">نوع دارایی:</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSubtype('BANK')}
                className={`py-2 text-xs font-bold rounded-lg border cursor-pointer ${
                  subtype === 'BANK'
                    ? 'bg-accent/15 text-accent border-accent/40'
                    : 'bg-muted/40 text-muted-foreground border-border'
                }`}
              >
                کارت / حساب بانکی
              </button>
              <button
                type="button"
                onClick={() => setSubtype('CASH')}
                className={`py-2 text-xs font-bold rounded-lg border cursor-pointer ${
                  subtype === 'CASH'
                    ? 'bg-accent/15 text-accent border-accent/40'
                    : 'bg-muted/40 text-muted-foreground border-border'
                }`}
              >
                کیف پول نقد
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">نام حساب یا کارت:</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: پاسارگاد اصلی / بلو بانک"
              className="w-full bg-background border border-border focus:border-accent rounded-lg p-2.5 text-xs text-foreground focus:outline-none"
              required
            />
          </div>

          {subtype === 'BANK' && (
            <>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">بانک صادرکننده:</label>
                <select
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="w-full bg-background border border-border focus:border-accent rounded-lg p-2.5 text-xs text-foreground focus:outline-none cursor-pointer"
                >
                  <option value="PASARGAD">بانک پاسارگاد (ویپاد)</option>
                  <option value="SAMAN">بانک سامان (بلو بانک)</option>
                  <option value="MELLAT">بانک ملت</option>
                  <option value="MELLI">بانک ملی ایران (بام)</option>
                  <option value="TEJARAT">بانک تجارت</option>
                  <option value="RESALAT">قرض‌الحسنه رسالت</option>
                  <option value="SADERAT">بانک صادرات</option>
                  <option value="PARSIAN">بانک پارسیان</option>
                  <option value="SEPAH">بانک سپه</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">شماره کارت ۱۶ رقمی (اختیاری):</label>
                <input
                  type="text"
                  value={cardNumber}
                  onChange={(e) => setCardNumber(e.target.value)}
                  placeholder="6104331234567890"
                  maxLength={19}
                  className="w-full bg-background border border-border focus:border-accent rounded-lg p-2.5 text-xs font-mono text-foreground focus:outline-none direction-ltr text-right"
                />
              </div>
            </>
          )}

          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">موجودی اولیه به کیلوتومان (k-Toman):</label>
            <div className="relative">
              <input
                type="number"
                step="any"
                value={initialBalanceKToman}
                onChange={(e) => setInitialBalanceKToman(e.target.value)}
                placeholder="0"
                className="w-full bg-background border border-border focus:border-accent rounded-lg p-2.5 text-xs font-mono font-bold text-foreground focus:outline-none"
              />
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                ک.ت
              </span>
            </div>
          </div>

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
              className="btn-primary text-xs py-2 px-5 cursor-pointer flex items-center gap-1.5"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>در حال افزودن...</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>ایجاد حساب</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
