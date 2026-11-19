import React, { useState } from 'react';
import { X, CheckCircle, Loader2, AlertCircle } from 'lucide-react';
import { api, DebtDTO, AccountDTO } from '../lib/api';
import { toPersianDigits } from '../lib/currency';

interface SettleModalProps {
  debt: DebtDTO | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  accounts: AccountDTO[];
}

export const SettleModal: React.FC<SettleModalProps> = ({
  debt,
  isOpen,
  onClose,
  onSuccess,
  accounts,
}) => {
  if (!isOpen || !debt) return null;

  const [amountKToman, setAmountKToman] = useState<string>(
    String(debt.remaining_amount_ktoman)
  );
  const [bankAccountId, setBankAccountId] = useState<string>(
    accounts[0]?.id || ''
  );
  const [notes, setNotes] = useState<string>('تسویه حساب');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(amountKToman);
    if (!amt || amt <= 0) {
      setError('لطفاً مبلغ تسویه را مشخص کنید.');
      return;
    }
    if (amt > debt.remaining_amount_ktoman) {
      setError(`مبلغ تسویه نمی‌تواند بیشتر از مانده بدهی (${debt.remaining_amount_formatted}) باشد.`);
      return;
    }
    if (!bankAccountId) {
      setError('حساب بانکی را انتخاب کنید.');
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
      setError(err.message || 'خطا در ثبت تسویه.');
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
            تسویه {isReceivable ? 'طلب از' : 'بدهی به'} {debt.contact_name}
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
            <span className="text-muted-foreground">کل مانده فعلی:</span>
            <span className="font-bold font-mono text-foreground text-sm">
              {toPersianDigits(debt.remaining_amount_formatted)}
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-foreground">
                مبلغ تسویه به کیلوتومان:
              </label>
              <button
                type="button"
                onClick={() => setAmountKToman(String(debt.remaining_amount_ktoman))}
                className="text-[11px] text-accent hover:underline cursor-pointer"
              >
                تسویه کل مانده
              </button>
            </div>
            <div className="relative">
              <input
                type="number"
                step="any"
                value={amountKToman}
                onChange={(e) => setAmountKToman(e.target.value)}
                className="w-full bg-background border border-border focus:border-accent rounded-lg py-2 px-3 text-base font-mono font-bold text-foreground focus:outline-none"
                required
              />
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">
                ک.ت
              </span>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">
              {isReceivable ? 'واریز به حساب بانکی:' : 'برداشت از حساب بانکی:'}
            </label>
            <select
              value={bankAccountId}
              onChange={(e) => setBankAccountId(e.target.value)}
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

          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">یادداشت تسویه:</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-background border border-border focus:border-accent rounded-lg p-2 text-xs text-foreground focus:outline-none"
            />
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
                  <span>در حال ثبت...</span>
                </>
              ) : (
                <>
                  <CheckCircle className="w-4 h-4" />
                  <span>تایید و ثبت تسویه در لجر</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
