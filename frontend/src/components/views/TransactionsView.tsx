import React, { useMemo, useState } from 'react';
import { Search, Plus, Trash2, Pencil, Lock, Calendar } from 'lucide-react';
import { AccountDTO, CategoryDTO, getRangePeriodLabel, TimeRange, TransactionDTO } from '../../lib/api';
import { formatDigits, formatKToman } from '../../lib/currency';
import { getCurrentJalali } from '../../lib/jalali';
import { Language, translations } from '../../lib/i18n';
import { CategoryBadge } from '../CategoryBadge';

const NON_EDITABLE_SUBTYPES = new Set(['loan_receivable', 'loan_payable']);

export function isTransactionEditable(tx: TransactionDTO, accounts: AccountDTO[] = []): boolean {
  if ((tx.status || '').toUpperCase() === 'VOIDED') return false;
  const entries = tx.entries || [];
  for (const entry of entries) {
    const accType = (
      entry.account_type ||
      accounts.find((a) => a.id === entry.account_id)?.account_type ||
      ''
    ).toUpperCase();
    const accSubtype = (
      entry.account_subtype ||
      accounts.find((a) => a.id === entry.account_id)?.subtype ||
      ''
    ).toLowerCase();
    if (accType === 'EQUITY' || NON_EDITABLE_SUBTYPES.has(accSubtype)) {
      return false;
    }
  }
  return true;
}

export interface TransactionsViewProps {
  lang: Language;
  range?: TimeRange;
  selectedYear?: number;
  selectedMonth?: number;
  transactions: TransactionDTO[];
  accounts: AccountDTO[];
  categories: CategoryDTO[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenQuickEntry: () => void;
  onEditTransaction: (tx: TransactionDTO) => void;
  onDeleteTransaction: (id: string) => void;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  lang,
  range = 'month',
  selectedYear,
  selectedMonth,
  transactions,
  accounts,
  categories,
  searchQuery,
  onSearchChange,
  onOpenQuickEntry,
  onEditTransaction,
  onDeleteTransaction,
}) => {
  const t = translations[lang];
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('ALL');
  const currentJDate = getCurrentJalali();
  const activePeriodLabel = getRangePeriodLabel(
    range,
    selectedYear ?? currentJDate.year,
    selectedMonth ?? currentJDate.month,
    lang
  );

  const categoryById = useMemo(() => {
    const map = new Map<string, CategoryDTO>();
    for (const c of categories) {
      map.set(c.id, c);
    }
    return map;
  }, [categories]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      const matchesQuery =
        !q ||
        tx.description.toLowerCase().includes(q) ||
        (tx.reference_number || '').toLowerCase().includes(q) ||
        (tx.category_name || '').toLowerCase().includes(q);
      const matchesCategory =
        selectedCategoryFilter === 'ALL' || tx.category_id === selectedCategoryFilter;
      return matchesQuery && matchesCategory;
    });
  }, [transactions, searchQuery, selectedCategoryFilter]);

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search
              className={`w-4 h-4 text-muted absolute ${
                lang === 'fa' ? 'right-3' : 'left-3'
              } top-1/2 -translate-y-1/2`}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t.searchPlaceholder}
              className={`w-full bg-surface border border-default focus:border-accent-solid rounded-lg py-2 ${
                lang === 'fa' ? 'pr-9 pl-3' : 'pl-9 pr-3'
              } text-xs text-primary placeholder:text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
            />
          </div>

          <select
            aria-label={t.categoryLabel}
            value={selectedCategoryFilter}
            onChange={(e) => setSelectedCategoryFilter(e.target.value)}
            className="bg-surface border border-default focus:border-accent-solid rounded-lg py-2 px-3 text-xs text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
          >
            <option value="ALL" className="bg-surface text-primary">{t.allCategories}</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id} className="bg-surface text-primary">
                {cat.name}
              </option>
            ))}
          </select>

          <span
            data-testid="transactions-period-badge"
            className="text-xs bg-accent-subtle text-accent-text px-3 py-2 rounded-lg border border-accent-border font-semibold whitespace-nowrap tabular-nums inline-flex items-center gap-1.5 self-start sm:self-auto"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>{activePeriodLabel}</span>
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenQuickEntry}
          className="btn-primary text-xs py-2 px-4 cursor-pointer flex items-center justify-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>{t.quickEntryBtn} [N]</span>
        </button>
      </div>

      {/* Mobile Card Feed View */}
      <div className="block sm:hidden space-y-2.5">
        {filteredTransactions.length === 0 ? (
          <div className="card p-6 text-center text-muted text-xs">
            {t.noTransactionsSearch}
          </div>
        ) : (
          filteredTransactions.map((tx) => {
            const isVoided = (tx.status || '').toUpperCase() === 'VOIDED';
            const editable = isTransactionEditable(tx, accounts);
            const matchedCat = tx.category_id ? categoryById.get(tx.category_id) : undefined;

            return (
              <div key={tx.id} className="card p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <span className="text-xs font-bold text-primary block truncate">
                      {tx.description}
                    </span>
                    <div className="flex items-center flex-wrap gap-2">
                      <CategoryBadge
                        name={tx.category_name || matchedCat?.name || (lang === 'fa' ? 'عمومی' : 'General')}
                        icon={tx.category_icon ?? matchedCat?.icon}
                        color={tx.category_color ?? matchedCat?.color}
                        size="sm"
                        lang={lang}
                      />
                      <span className="text-[10px] text-muted tabular-nums">
                        {formatDigits(tx.jalali_date, lang)}
                      </span>
                      {!editable && (
                        <span
                          className="px-1.5 py-0.5 rounded-full bg-warning-subtle text-warning-text border border-warning-border text-[9px] font-semibold inline-flex items-center gap-0.5"
                          title={t.editTxNonEditableReason}
                        >
                          <Lock className="w-2.5 h-2.5" />
                          <span>{isVoided ? t.editTxVoidedBadge : t.editTxNonEditableBadge}</span>
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <span className="text-xs font-bold text-accent-text block tabular-nums">
                      {formatKToman(tx.amount_ktoman, false, true, lang)}
                    </span>
                    <div className="flex items-center justify-end gap-1 mt-1">
                      <button
                        type="button"
                        disabled={!editable}
                        onClick={() => editable && onEditTransaction(tx)}
                        className={`p-1 rounded transition-colors ${
                          editable
                            ? 'text-muted hover:text-accent-text cursor-pointer'
                            : 'text-disabled cursor-not-allowed'
                        }`}
                        title={editable ? t.editTxTooltip : t.editTxNonEditableReason}
                        aria-label={t.editTxTooltip}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTransaction(tx.id)}
                        className="text-muted hover:text-expense-text p-1 rounded cursor-pointer"
                        title={t.deleteTxTooltip}
                        aria-label={t.deleteTxTooltip}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Table View */}
      <div className="hidden sm:block bg-surface border border-subtle rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className={`w-full text-xs ${lang === 'fa' ? 'text-right' : 'text-left'}`}>
            <thead className="bg-elevated/70 text-muted border-b border-separator">
              <tr>
                <th className="p-3.5 font-semibold">{t.dateLabel}</th>
                <th className="p-3.5 font-semibold">{t.noteField}</th>
                <th className="p-3.5 font-semibold">{t.categoryLabel}</th>
                <th className="p-3.5 font-semibold">{t.sourceLabel}</th>
                <th className="p-3.5 font-semibold">{t.amountLabel}</th>
                <th className="p-3.5 font-semibold text-center">{t.actionsLabel}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-separator font-sans">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-muted">
                    {t.noTransactionsSearch}
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((tx) => {
                  const isVoided = (tx.status || '').toUpperCase() === 'VOIDED';
                  const editable = isTransactionEditable(tx, accounts);
                  const matchedCat = tx.category_id ? categoryById.get(tx.category_id) : undefined;

                  return (
                    <tr key={tx.id} className="hover:bg-hover/35 transition-colors">
                      <td className="p-3.5 text-muted tabular-nums">
                        {formatDigits(tx.jalali_date, lang)}
                      </td>
                      <td className="p-3.5 font-semibold text-primary">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span>{tx.description}</span>
                          {!editable && (
                            <span
                              className="px-2 py-0.5 rounded-full bg-warning-subtle text-warning-text border border-warning-border text-[10px] font-semibold inline-flex items-center gap-1"
                              title={t.editTxNonEditableReason}
                            >
                              <Lock className="w-2.5 h-2.5" />
                              <span>{isVoided ? t.editTxVoidedBadge : t.editTxNonEditableBadge}</span>
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-3.5">
                        <CategoryBadge
                          name={tx.category_name || matchedCat?.name || (lang === 'fa' ? 'عمومی' : 'General')}
                          icon={tx.category_icon ?? matchedCat?.icon}
                          color={tx.category_color ?? matchedCat?.color}
                          size="sm"
                          lang={lang}
                        />
                      </td>
                      <td className="p-3.5 text-muted text-[11px]">
                        {tx.source === 'SMS_PARSER' ? t.sourceSms : t.sourceManual}
                      </td>
                      <td className="p-3.5 font-bold text-primary tabular-nums">
                        {formatKToman(tx.amount_ktoman, false, true, lang)}
                      </td>
                      <td className="p-3.5 text-center">
                        <div className="inline-flex items-center justify-center gap-1">
                          <button
                            type="button"
                            disabled={!editable}
                            onClick={() => editable && onEditTransaction(tx)}
                            className={`p-1 rounded transition-colors ${
                              editable
                                ? 'text-muted hover:text-accent-text cursor-pointer'
                                : 'text-disabled cursor-not-allowed'
                            }`}
                            title={editable ? t.editTxTooltip : t.editTxNonEditableReason}
                            aria-label={t.editTxTooltip}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTransaction(tx.id)}
                            className="text-muted hover:text-expense-text p-1 rounded cursor-pointer transition-colors"
                            title={t.deleteTxTooltip}
                            aria-label={t.deleteTxTooltip}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
