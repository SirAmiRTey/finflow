import React, { useState, useEffect } from 'react';
import { X, CreditCard, Plus, Loader2, AlertCircle } from 'lucide-react';
import { api } from '../lib/api';
import { Language, translations } from '../lib/i18n';

interface AddAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  lang?: Language;
}

export const AddAccountModal: React.FC<AddAccountModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  lang = 'en',
}) => {
  const t = translations[lang];
  const [name, setName] = useState<string>('');
  const [bankName, setBankName] = useState<string>('PASARGAD');
  const [cardNumber, setCardNumber] = useState<string>('');
  const [initialBalanceKToman, setInitialBalanceKToman] = useState<string>('0');
  const [subtype, setSubtype] = useState<string>('BANK');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setName('');
      setBankName('PASARGAD');
      setCardNumber('');
      setInitialBalanceKToman('0');
      setSubtype('BANK');
      setError(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(t.accountNameRequired);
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
      setError(err.message || 'Error adding account.');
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
        className="w-full max-w-md bg-card border border-border/80 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[85vh] animate-slide-up sm:animate-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-border/60 flex items-center justify-between bg-secondary/30 flex-shrink-0">
          <h3 className="font-bold text-base text-foreground flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-accent" />
            <span>{t.newAccountTitle}</span>
          </h3>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground p-1.5 rounded-lg hover:bg-muted/50 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          {error && (
            <div className="p-3 rounded-lg bg-destructive/15 border border-destructive/30 text-destructive text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">{t.assetTypeLabel}</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSubtype('BANK')}
                className={`py-2 text-xs font-bold rounded-lg border cursor-pointer ${
                  subtype === 'BANK'
                    ? 'bg-accent/15 text-accent border-accent/40 shadow-sm'
                    : 'bg-muted/40 text-muted-foreground border-border'
                }`}
              >
                {t.assetTypeBank}
              </button>
              <button
                type="button"
                onClick={() => setSubtype('CASH')}
                className={`py-2 text-xs font-bold rounded-lg border cursor-pointer ${
                  subtype === 'CASH'
                    ? 'bg-accent/15 text-accent border-accent/40 shadow-sm'
                    : 'bg-muted/40 text-muted-foreground border-border'
                }`}
              >
                {t.assetTypeCash}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">{t.accountName}:</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-secondary/60 border border-border focus:border-accent rounded-lg py-2 px-3 text-xs text-foreground focus:outline-none"
              placeholder={lang === 'fa' ? 'مثال: کارت اصلی، کیف نقدی گاوصندوق...' : 'e.g. Primary Debit, Safe Cash...'}
              required
            />
          </div>

          {subtype === 'BANK' && (
            <>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">{t.bankName}:</label>
                <select
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="w-full bg-secondary/60 border border-border focus:border-accent rounded-lg py-2 px-3 text-xs text-foreground focus:outline-none"
                >
                  <option value="PASARGAD" className="bg-card text-foreground">{lang === 'fa' ? 'بانک پاسارگاد (Vpod)' : 'Pasargad Bank'}</option>
                  <option value="SAMAN" className="bg-card text-foreground">{lang === 'fa' ? 'بلوبانک / بانک سامان' : 'Blu / Saman Bank'}</option>
                  <option value="MELLAT" className="bg-card text-foreground">{lang === 'fa' ? 'بانک ملت' : 'Mellat Bank'}</option>
                  <option value="MELLI" className="bg-card text-foreground">{lang === 'fa' ? 'بانک ملی ایران' : 'Bank Melli'}</option>
                  <option value="TEJARAT" className="bg-card text-foreground">{lang === 'fa' ? 'بانک تجارت' : 'Tejarat Bank'}</option>
                  <option value="SADERAT" className="bg-card text-foreground">{lang === 'fa' ? 'بانک صادرات' : 'Saderat Bank'}</option>
                  <option value="SEPAH" className="bg-card text-foreground">{lang === 'fa' ? 'بانک سپه' : 'Sepah Bank'}</option>
                  <option value="RESALAT" className="bg-card text-foreground">{lang === 'fa' ? 'بانک رسالت' : 'Resalat Bank'}</option>
                  <option value="OTHER" className="bg-card text-foreground">{lang === 'fa' ? 'سایر بانک‌ها' : 'Other Bank'}</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">{t.cardLast4} (۱۶ رقم یا ۴ رقم):</label>
                <input
                  type="text"
                  maxLength={19}
                  value={cardNumber}
                  onChange={(e) => setCardNumber(e.target.value)}
                  className="w-full bg-secondary/60 border border-border focus:border-accent rounded-lg py-2 px-3 text-xs font-mono text-foreground focus:outline-none text-left dir-ltr"
                  placeholder="5022 2910 1234 5678"
                />
              </div>
            </>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">{t.initialBalance}:</label>
            <input
              type="number"
              step="any"
              value={initialBalanceKToman}
              onChange={(e) => setInitialBalanceKToman(e.target.value)}
              className="w-full bg-secondary/60 border border-border focus:border-accent rounded-lg py-2 px-3 text-sm font-mono text-foreground focus:outline-none text-left dir-ltr"
              placeholder="0"
            />
            <span className="text-[10px] text-muted-foreground block">{t.amountHelp}</span>
          </div>

          <div className="pt-2 flex items-center gap-3">
            <button
              type="submit"
              disabled={loading}
              className="flex-1 btn-primary text-xs py-2.5 cursor-pointer shadow-glow flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t.recording}</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>{t.saveAccountBtn}</span>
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
