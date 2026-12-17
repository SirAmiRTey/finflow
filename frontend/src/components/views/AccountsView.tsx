import React, { useState } from 'react';
import { Plus, ShieldCheck, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { api, AccountDTO } from '../../lib/api';
import { formatDigits } from '../../lib/currency';
import { Language, translations } from '../../lib/i18n';
import { BankCardItem } from '../BankCardItem';

export interface AccountsViewProps {
  lang: Language;
  paymentAccounts: AccountDTO[];
  onOpenAddAccount: () => void;
  onNotify?: (msg: string) => void;
}

export const AccountsView: React.FC<AccountsViewProps> = ({
  lang,
  paymentAccounts,
  onOpenAddAccount,
  onNotify,
}) => {
  const t = translations[lang];
  const [verifying, setVerifying] = useState<boolean>(false);
  const [verifyResult, setVerifyResult] = useState<{
    is_valid: boolean;
    total_transactions_verified: number;
    message: string;
  } | null>(null);

  const handleVerifyLedger = async () => {
    setVerifying(true);
    try {
      const res = await api.verifyLedger();
      setVerifyResult(res);
      onNotify?.(
        res.is_valid
          ? `${t.balanced} (${formatDigits(res.total_transactions_verified, lang)})`
          : res.message || t.imbalanced
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Ledger verification failed.';
      setVerifyResult({ is_valid: false, total_transactions_verified: 0, message: msg });
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-sm sm:text-base text-foreground">{t.accountsSectionTitle}</h3>
          <p className="text-xs text-muted-foreground">{t.accountsSectionDesc}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleVerifyLedger}
            disabled={verifying}
            className="btn-secondary text-xs py-2 px-3 cursor-pointer flex items-center gap-1.5 border border-border hover:border-accent/40"
          >
            {verifying ? (
              <Loader2 className="w-4 h-4 animate-spin text-accent" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-accent" />
            )}
            <span>{t.ledgerIntegrity}</span>
          </button>

          <button
            type="button"
            onClick={onOpenAddAccount}
            className="btn-primary text-xs py-2 px-3 sm:px-4 cursor-pointer flex items-center gap-1.5 shadow-glow"
          >
            <Plus className="w-4 h-4" />
            <span>{t.addAccountBtn}</span>
          </button>
        </div>
      </div>

      {verifyResult && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            verifyResult.is_valid
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {verifyResult.is_valid ? (
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            )}
            <span className="font-semibold">
              {verifyResult.is_valid ? t.balanced : t.imbalanced} — {verifyResult.message}
            </span>
          </div>
          <span className="font-mono text-[11px]">
            {formatDigits(verifyResult.total_transactions_verified, lang)} {t.txCount}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
        {paymentAccounts.map((acc) => {
          const normalizedSubtype = (acc.subtype || '').toUpperCase();
          const normalizedAcc: AccountDTO =
            normalizedSubtype && normalizedSubtype !== acc.subtype
              ? { ...acc, subtype: normalizedSubtype }
              : acc;
          return <BankCardItem key={acc.id} account={normalizedAcc} lang={lang} />;
        })}
      </div>
    </div>
  );
};
