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

  // Select restrained obsidian & semantic token styling per bank
  const getBankStyle = (bank?: string, subtype?: string) => {
    if (subtype === 'CASH') {
      return {
        bg: 'from-accent-subtle via-surface to-sunken border-accent-border',
        badge: 'bg-accent-subtle text-accent-text border-accent-border',
        topRule: 'border-t-accent-solid',
        label: lang === 'fa' ? 'کیف پول نقد' : 'Cash Wallet',
      };
    }

    switch (bank) {
      case 'PASARGAD':
        return {
          bg: 'from-warning-subtle via-surface to-sunken border-warning-border',
          badge: 'bg-warning-subtle text-warning-text border-warning-border',
          topRule: 'border-t-warning-solid',
          label: lang === 'fa' ? 'بانک پاسارگاد' : 'Pasargad Bank',
        };
      case 'SAMAN':
        return {
          bg: 'from-elevated via-surface to-sunken border-default',
          badge: 'bg-elevated text-secondary border-default',
          topRule: 'border-t-accent-solid/70',
          label: lang === 'fa' ? 'بلوبانک / سامان' : 'Blu / Saman Bank',
        };
      case 'MELLAT':
        return {
          bg: 'from-expense-subtle via-surface to-sunken border-expense-border',
          badge: 'bg-expense-subtle text-expense-text border-expense-border',
          topRule: 'border-t-expense-solid',
          label: lang === 'fa' ? 'بانک ملت' : 'Mellat Bank',
        };
      case 'MELLI':
        return {
          bg: 'from-accent-subtle via-surface to-sunken border-accent-border',
          badge: 'bg-accent-subtle text-accent-text border-accent-border',
          topRule: 'border-t-accent-solid',
          label: lang === 'fa' ? 'بانک ملی ایران' : 'Bank Melli Iran',
        };
      case 'TEJARAT':
        return {
          bg: 'from-income-subtle via-surface to-sunken border-income-border',
          badge: 'bg-income-subtle text-income-text border-income-border',
          topRule: 'border-t-income-solid',
          label: lang === 'fa' ? 'بانک تجارت' : 'Tejarat Bank',
        };
      default:
        return {
          bg: 'from-elevated via-surface to-sunken border-default',
          badge: 'bg-elevated text-secondary border-default',
          topRule: 'border-t-strong',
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
      className={`p-5 rounded-2xl bg-gradient-to-br ${style.bg} border border-t-2 ${style.topRule} shadow-md flex flex-col justify-between h-48 relative overflow-hidden transition-colors hover:border-strong`}
    >
      {/* Top Header */}
      <div className="flex items-center justify-between relative z-10">
        <div className="flex items-center gap-2">
          {account.subtype === 'CASH' ? (
            <Wallet className="w-5 h-5 text-accent-text" />
          ) : (
            <CreditCard className="w-5 h-5 text-accent-text" />
          )}
          <span className="font-bold text-sm text-primary">{account.name}</span>
        </div>
        <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold border ${style.badge}`}>
          {style.label}
        </span>
      </div>

      {/* Brushed Brass Card Chip & Masked Number */}
      <div className="space-y-1.5 relative z-10">
        <div className="w-9 h-6 rounded-md bg-accent-subtle border border-accent-border flex items-center justify-center">
          <div className="w-5 h-3 border-t border-b border-accent-text/60" />
        </div>
        <p className="tabular-nums text-sm tracking-widest text-secondary text-left dir-ltr">
          {account.card_number_masked
            ? account.card_number_masked.replace(/(\d{4})/g, '$1 ').trim()
            : account.card_last_4
            ? `•••• •••• •••• ${account.card_last_4}`
            : '•••• •••• •••• ••••'}
        </p>
      </div>

      {/* Balance Footer */}
      <div className="flex items-end justify-between pt-2 border-t border-separator relative z-10">
        <div>
          <span className="text-[10px] text-muted block">{t.currentBalance}</span>
          <span className="text-xl font-bold text-primary tracking-tight tabular-nums">
            {formattedBalance}
          </span>
        </div>
        <div className="text-left">
          <span className="text-[10px] text-muted block tabular-nums">
            {formatDigits(account.balance_cached.toLocaleString('en-US'), lang)} {lang === 'fa' ? 'ریال' : 'IRR'}
          </span>
        </div>
      </div>
    </div>
  );
};
