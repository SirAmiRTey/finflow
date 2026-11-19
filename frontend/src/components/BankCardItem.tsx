import React from 'react';
import { CreditCard, Wallet } from 'lucide-react';
import { AccountDTO } from '../lib/api';
import { formatDigits } from '../lib/currency';
import { Language, translations } from '../lib/i18n';

interface BankCardItemProps {
  account: AccountDTO;
  lang?: Language;
}

export const BankCardItem: React.FC<BankCardItemProps> = ({ account, lang = 'en' }) => {
  const t = translations[lang];

  // Select card styling based on bank
  const getBankStyle = (bank?: string, subtype?: string) => {
    if (subtype === 'CASH') {
      return {
        bg: 'from-slate-900 via-indigo-950/40 to-slate-950 border-accent/40',
        badge: 'bg-accent/20 text-accent-light',
        label: lang === 'fa' ? 'کیف پول نقد' : 'Cash Wallet',
      };
    }

    switch (bank) {
      case 'PASARGAD':
        return {
          bg: 'from-amber-950/60 via-slate-900 to-stone-950 border-amber-500/40',
          badge: 'bg-amber-500/20 text-amber-300',
          label: lang === 'fa' ? 'بانک پاسارگاد' : 'Pasargad Bank',
        };
      case 'SAMAN':
        return {
          bg: 'from-cyan-950/60 via-slate-900 to-sky-950 border-cyan-500/40',
          badge: 'bg-cyan-500/20 text-cyan-300',
          label: lang === 'fa' ? 'بلوبانک / سامان' : 'Blu / Saman Bank',
        };
      case 'MELLAT':
        return {
          bg: 'from-rose-950/60 via-slate-900 to-red-950 border-rose-500/40',
          badge: 'bg-rose-500/20 text-rose-300',
          label: lang === 'fa' ? 'بانک ملت' : 'Mellat Bank',
        };
      case 'MELLI':
        return {
          bg: 'from-indigo-950/60 via-slate-900 to-blue-950 border-indigo-500/40',
          badge: 'bg-indigo-500/20 text-indigo-300',
          label: lang === 'fa' ? 'بانک ملی ایران' : 'Bank Melli Iran',
        };
      case 'TEJARAT':
        return {
          bg: 'from-teal-950/60 via-slate-900 to-slate-950 border-teal-500/40',
          badge: 'bg-teal-500/20 text-teal-300',
          label: lang === 'fa' ? 'بانک تجارت' : 'Tejarat Bank',
        };
      default:
        return {
          bg: 'from-slate-900 via-secondary to-slate-950 border-border',
          badge: 'bg-muted text-muted-foreground',
          label: account.bank_name || (lang === 'fa' ? 'حساب بانکی' : 'Bank Account'),
        };
    }
  };

  const style = getBankStyle(account.bank_name, account.subtype);

  const formattedBalance = lang === 'fa'
    ? account.balance_formatted
    : `${account.balance_ktoman.toLocaleString('en-US')} k-Toman`;

  return (
    <div
      className={`p-5 rounded-2xl bg-gradient-to-br ${style.bg} border shadow-lg flex flex-col justify-between h-48 relative overflow-hidden transition-all hover:scale-[1.02] cursor-pointer`}
    >
      {/* Background visual watermarks */}
      <div className="absolute -left-6 -bottom-6 w-32 h-32 rounded-full bg-accent/10 pointer-events-none blur-xl" />
      <div className="absolute right-0 top-0 w-24 h-24 bg-white/5 rounded-full pointer-events-none blur-lg" />

      {/* Top Header */}
      <div className="flex items-center justify-between relative z-10">
        <div className="flex items-center gap-2">
          {account.subtype === 'CASH' ? (
            <Wallet className="w-5 h-5 text-accent" />
          ) : (
            <CreditCard className="w-5 h-5 text-accent" />
          )}
          <span className="font-bold text-sm text-foreground">{account.name}</span>
        </div>
        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border border-white/10 ${style.badge}`}>
          {style.label}
        </span>
      </div>

      {/* Card Chip & Masked Number */}
      <div className="space-y-1 relative z-10">
        <div className="w-9 h-6 rounded bg-amber-400/30 border border-amber-300/40 flex items-center justify-center">
          <div className="w-5 h-3 border-t border-b border-amber-300/60" />
        </div>
        <p className="font-mono text-sm tracking-widest text-slate-300 text-left dir-ltr">
          {account.card_number_masked
            ? account.card_number_masked.replace(/(\d{4})/g, '$1 ').trim()
            : account.card_last_4
            ? `•••• •••• •••• ${account.card_last_4}`
            : '•••• •••• •••• ••••'}
        </p>
      </div>

      {/* Balance Footer */}
      <div className="flex items-end justify-between pt-2 border-t border-white/10 relative z-10">
        <div>
          <span className="text-[10px] text-muted-foreground block">{t.currentBalance}</span>
          <span className="text-xl font-bold font-mono text-foreground tracking-tight">
            {formattedBalance}
          </span>
        </div>
        <div className="text-left">
          <span className="text-[10px] text-muted-foreground block font-mono">
            {formatDigits(account.balance_cached.toLocaleString('en-US'), lang)} {lang === 'fa' ? 'ریال' : 'IRR'}
          </span>
        </div>
      </div>
    </div>
  );
};
