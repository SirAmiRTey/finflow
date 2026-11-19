import React from 'react';
import { CreditCard, Wallet } from 'lucide-react';
import { AccountDTO } from '../lib/api';
import { toPersianDigits } from '../lib/currency';

interface BankCardItemProps {
  account: AccountDTO;
}

export const BankCardItem: React.FC<BankCardItemProps> = ({ account }) => {
  // Select card styling based on bank
  const getBankStyle = (bank?: string, subtype?: string) => {
    if (subtype === 'CASH') {
      return {
        bg: 'from-emerald-950 via-slate-900 to-emerald-900 border-emerald-500/40',
        badge: 'bg-emerald-500/20 text-emerald-300',
        label: 'کیف پول نقد',
      };
    }

    switch (bank) {
      case 'PASARGAD':
        return {
          bg: 'from-amber-950 via-slate-900 to-stone-900 border-amber-500/40',
          badge: 'bg-amber-500/20 text-amber-300',
          label: 'بانک پاسارگاد',
        };
      case 'SAMAN':
        return {
          bg: 'from-cyan-950 via-slate-900 to-sky-900 border-cyan-500/40',
          badge: 'bg-cyan-500/20 text-cyan-300',
          label: 'بلوبانک / سامان',
        };
      case 'MELLAT':
        return {
          bg: 'from-rose-950 via-slate-900 to-red-950 border-rose-500/40',
          badge: 'bg-rose-500/20 text-rose-300',
          label: 'بانک ملت',
        };
      case 'MELLI':
        return {
          bg: 'from-blue-950 via-slate-900 to-indigo-950 border-blue-500/40',
          badge: 'bg-blue-500/20 text-blue-300',
          label: 'بانک ملی ایران',
        };
      case 'TEJARAT':
        return {
          bg: 'from-teal-950 via-slate-900 to-slate-950 border-teal-500/40',
          badge: 'bg-teal-500/20 text-teal-300',
          label: 'بانک تجارت',
        };
      default:
        return {
          bg: 'from-slate-900 via-secondary to-slate-950 border-border',
          badge: 'bg-muted text-muted-foreground',
          label: account.bank_name || 'حساب بانکی',
        };
    }
  };

  const style = getBankStyle(account.bank_name, account.subtype);

  return (
    <div
      className={`p-5 rounded-2xl bg-gradient-to-br ${style.bg} border shadow-lg flex flex-col justify-between h-48 relative overflow-hidden transition-all hover:scale-[1.02] cursor-pointer`}
    >
      {/* Background visual watermarks */}
      <div className="absolute -left-6 -bottom-6 w-32 h-32 rounded-full bg-white/5 pointer-events-none blur-xl" />
      <div className="absolute right-0 top-0 w-24 h-24 bg-white/5 rounded-full pointer-events-none blur-lg" />

      {/* Top Header */}
      <div className="flex items-center justify-between relative z-10">
        <div className="flex items-center gap-2">
          {account.subtype === 'CASH' ? (
            <Wallet className="w-5 h-5 text-emerald-400" />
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
        <p className="font-mono text-sm tracking-widest text-slate-300 direction-ltr text-right">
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
          <span className="text-[10px] text-muted-foreground block">موجودی فعلی</span>
          <span className="text-xl font-bold font-mono text-foreground tracking-tight">
            {toPersianDigits(account.balance_formatted)}
          </span>
        </div>
        <div className="text-left">
          <span className="text-[10px] text-muted-foreground block font-mono">
            {toPersianDigits(account.balance_cached.toLocaleString('en-US'))} ریال
          </span>
        </div>
      </div>
    </div>
  );
};
