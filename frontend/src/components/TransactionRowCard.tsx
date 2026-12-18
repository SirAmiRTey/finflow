import React from 'react';
import { Pencil, Trash2, Lock } from 'lucide-react';
import { AccountDTO, CategoryDTO, TransactionDTO } from '../lib/api';
import { formatDigits, formatKToman } from '../lib/currency';
import { Language, translations } from '../lib/i18n';
import { formatCategoryTint } from '../lib/theme';
import { resolveCalmCategoryHex } from './CategoryBadge';
import { CategoryIcon } from './CategoryIcon';

export interface TransactionRowCardProps {
  transaction: TransactionDTO;
  lang: Language;
  editable: boolean;
  matchedCategory?: CategoryDTO;
  accounts?: AccountDTO[];
  onEdit: (tx: TransactionDTO) => void;
  onDelete: (id: string) => void;
}

function resolveAccountLabel(tx: TransactionDTO, accounts: AccountDTO[]): string | null {
  const entries = tx.entries || [];
  if (entries.length === 0) return null;

  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const assetEntries = entries.filter((e) => {
    const type = (e.account_type || accountMap.get(e.account_id)?.account_type || '').toUpperCase();
    return type === 'ASSET' || type === 'LIABILITY';
  });

  if (assetEntries.length === 0) return null;

  const getEntryAccountName = (entry: (typeof assetEntries)[number]) =>
    entry.account_name || accountMap.get(entry.account_id)?.name || null;

  if (assetEntries.length >= 2) {
    const fromEntry = assetEntries.find((e) => e.entry_type === 'CREDIT');
    const toEntry = assetEntries.find((e) => e.entry_type === 'DEBIT');
    const fromName = fromEntry ? getEntryAccountName(fromEntry) : null;
    const toName = toEntry ? getEntryAccountName(toEntry) : null;
    if (fromName && toName && fromName !== toName) {
      return `${fromName} → ${toName}`;
    }
    return fromName || toName;
  }

  return getEntryAccountName(assetEntries[0]);
}

function resolveFlowKind(tx: TransactionDTO): 'EXPENSE' | 'INCOME' | 'TRANSFER' {
  const entries = tx.entries || [];
  if (entries.some((e) => (e.account_type || '').toUpperCase() === 'EXPENSE')) {
    return 'EXPENSE';
  }
  if (entries.some((e) => (e.account_type || '').toUpperCase() === 'INCOME')) {
    return 'INCOME';
  }
  if (entries.length >= 2) {
    return 'TRANSFER';
  }
  return 'EXPENSE';
}

export const TransactionRowCard: React.FC<TransactionRowCardProps> = ({
  transaction: tx,
  lang,
  editable,
  matchedCategory,
  accounts = [],
  onEdit,
  onDelete,
}) => {
  const t = translations[lang];
  const isVoided = (tx.status || '').toUpperCase() === 'VOIDED';
  const normalizedSource = (tx.source || '').toUpperCase();
  const isSmsSource = normalizedSource === 'SMS' || normalizedSource === 'SMS_PARSER';

  const categoryName =
    tx.category_name || matchedCategory?.name || (lang === 'fa' ? 'عمومی' : 'General');
  const categoryIcon = tx.category_icon ?? matchedCategory?.icon;
  const categoryColor = tx.category_color ?? matchedCategory?.color;
  const calmHex = resolveCalmCategoryHex(categoryColor, categoryName);

  const accountName = resolveAccountLabel(tx, accounts);
  const flowKind = resolveFlowKind(tx);

  const amountClass =
    flowKind === 'INCOME'
      ? 'text-income-text'
      : flowKind === 'TRANSFER'
      ? 'text-accent-text'
      : 'text-primary';

  const amountPrefix = flowKind === 'INCOME' ? '+' : '';

  return (
    <div
      data-testid={`tx-row-${tx.id}`}
      className={`p-3 sm:p-3.5 flex items-center justify-between gap-3 hover:bg-hover/40 transition-colors ${
        isVoided ? 'opacity-65' : ''
      }`}
    >
      {/* Leading 40px Tinted Category Icon + 2-Line Body */}
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <span
          aria-hidden="true"
          data-testid={`tx-icon-${tx.id}`}
          className="w-10 h-10 rounded-xl border flex items-center justify-center shrink-0"
          style={{
            backgroundColor: formatCategoryTint(calmHex, 0.14),
            borderColor: formatCategoryTint(calmHex, 0.26),
            color: calmHex,
          }}
        >
          <CategoryIcon icon={categoryIcon} name={categoryName} className="w-5 h-5" />
        </span>

        <div className="min-w-0 flex-1">
          {/* Primary Line: Bold Description + Status Lock if applicable */}
          <div className="flex items-center gap-2 min-w-0">
            <span
              dir="auto"
              className={`text-xs sm:text-sm font-bold text-primary truncate ${
                isVoided ? 'line-through' : ''
              }`}
            >
              {tx.description}
            </span>
            {!editable && (
              <span
                className="px-1.5 py-0.5 rounded-full bg-warning-subtle text-warning-text border border-warning-border text-[9px] font-semibold inline-flex items-center gap-0.5 shrink-0"
                title={t.editTxNonEditableReason}
              >
                <Lock className="w-2.5 h-2.5" />
                <span>{isVoided ? t.editTxVoidedBadge : t.editTxNonEditableBadge}</span>
              </span>
            )}
          </div>

          {/* Secondary Line: Category • Account • Jalali Date • SMS Badge (only if SMS) */}
          <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 mt-0.5 text-[11px] text-muted">
            <span dir="auto" className="font-medium text-secondary truncate max-w-[140px]">
              {categoryName}
            </span>
            {accountName && (
              <>
                <span aria-hidden="true">•</span>
                <span dir="auto" className="truncate max-w-[150px]">
                  {accountName}
                </span>
              </>
            )}
            <span aria-hidden="true">•</span>
            <span className="tabular-nums whitespace-nowrap">
              {formatDigits(tx.jalali_date, lang)}
            </span>
            {isSmsSource && (
              <span
                data-testid={`tx-sms-badge-${tx.id}`}
                className="px-1.5 py-0.5 rounded bg-accent-subtle text-accent-text border border-accent-border text-[9px] font-semibold uppercase tracking-wide ms-0.5"
              >
                {t.smsBadge}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Trailing: Prominent Tabular Amount + Subtle Edit/Delete Icon Buttons */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <span className={`text-xs sm:text-sm font-bold tabular-nums whitespace-nowrap ${amountClass}`}>
          {amountPrefix}
          {formatKToman(tx.amount_ktoman, false, true, lang)}
        </span>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            disabled={!editable}
            onClick={() => editable && onEdit(tx)}
            className={`p-1.5 rounded-lg transition-colors ${
              editable
                ? 'text-muted hover:text-accent-text hover:bg-hover/60 cursor-pointer'
                : 'text-disabled cursor-not-allowed'
            }`}
            title={editable ? t.editTxTooltip : t.editTxNonEditableReason}
            aria-label={t.editTxTooltip}
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(tx.id)}
            className="text-muted hover:text-expense-text hover:bg-hover/60 p-1.5 rounded-lg transition-colors cursor-pointer"
            title={t.deleteTxTooltip}
            aria-label={t.deleteTxTooltip}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
