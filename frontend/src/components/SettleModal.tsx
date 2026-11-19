import React, { useState } from 'react';
import { X, CheckCircle, Loader2, AlertCircle } from 'lucide-react';
import { api, DebtDTO, AccountDTO } from '../lib/api';
import { formatKToman } from '../lib/currency';
import { Language, translations } from '../lib/i18n';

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
  if (!isOpen || !debt) return null;

  const t = translations[lang];
  const [amountKToman, setAmountKToman] = useState<string>(
    String(debt.remaining_amount_ktoman)
  );
  const [bankAccountId, setBankAccountId] = useState<string>(
    accounts[0]?.id || ''
  );
  const [notes, setNotes] = useState<string>(lang === 'fa' ? 'تسویه حساب' : 'Settlement');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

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
      await api.settleDebt(debt.id, {
        amount_ktoman: amt,
        bank_account_id: bankAccountId,
        notes: notes.trim(),
      });
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error executing settlement.');
    } finally {
      setLoading(false);
    }
  };

  const isReceivable = debt.type === 'RECEIVABLE';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-md bg-card border border-border/80 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-border/60 flex items-center justify-between bg-secondary/30">
          <h3 className="font-bold text-base text-foreground">
            {lang === 'fa'
              ? `تسویه ${isReceivable ? 'طلب از' : 'بدهی به'} ${debt.contact_name}`
              : `Settle ${isReceivable ? 'Receivable from' : 'Payable to'} ${debt.contact_name}`}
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

          <div className="p-3 rounded-lg bg-secondary/30 border border-border/60 flex items-center justify-between text-xs">
            <span className="text-muted-foreground">{t.remainingLabel}:</span>
            <span className="font-bold font-mono text-foreground text-sm">
              {formatKToman(debt.remaining_amount_ktoman, false, true, lang)}
            </span>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">{t.settleAmount}:</label>
            <input
              type="number"
              step="any"
              value={amountKToman}
              onChange={(e) => setAmountKToman(e.target.value)}
              className="w-full bg-secondary/60 border border-border focus:border-accent rounded-lg py-2 px-3 text-sm font-mono text-foreground focus:outline-none"
              placeholder="0"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">{t.settleAccount}:</label>
            <select
              value={bankAccountId}
              onChange={(e) => setBankAccountId(e.target.value)}
              className="w-full bg-secondary/60 border border-border focus:border-accent rounded-lg py-2 px-3 text-xs text-foreground focus:outline-none"
            >
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id} className="bg-card text-foreground">
                  {acc.name} ({formatKToman(acc.balance_ktoman, false, true, lang)})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">{t.noteField}:</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-secondary/60 border border-border focus:border-accent rounded-lg py-2 px-3 text-xs text-foreground focus:outline-none"
              placeholder={t.notePlaceholder}
            />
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
