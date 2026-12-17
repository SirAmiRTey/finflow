import React, { useMemo, useState } from 'react';
import { Search, Plus, Trash2, Pencil, Lock } from 'lucide-react';
import { AccountDTO, CategoryDTO, TransactionDTO } from '../../lib/api';
import { formatDigits, formatKToman } from '../../lib/currency';
import { Language, translations } from '../../lib/i18n';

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
              className={`w-4 h-4 text-muted-foreground absolute ${
                lang === 'fa' ? 'right-3' : 'left-3'
              } top-1/2 -translate-y-1/2`}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t.searchPlaceholder}
              className={`w-full bg-card border border-border focus:border-accent rounded-lg py-2 ${
                lang === 'fa' ? 'pr-9 pl-3' : 'pl-9 pr-3'
              } text-xs text-foreground focus:outline-none`}
            />
          </div>

          <select
            aria-label={t.categoryLabel}
            value={selectedCategoryFilter}
            onChange={(e) => setSelectedCategoryFilter(e.target.value)}
            className="bg-card border border-border focus:border-accent rounded-lg py-2 px-3 text-xs text-foreground focus:outline-none cursor-pointer"
          >
            <option value="ALL">{t.allCategories}</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={onOpenQuickEntry}
          className="btn-primary text-xs py-2 px-4 cursor-pointer flex items-center justify-center gap-1.5 shadow-glow"
        >
          <Plus className="w-4 h-4" />
          <span>{t.quickEntryBtn} [N]</span>
        </button>
      </div>

      {/* Mobile Card Feed View */}
      <div className="block sm:hidden space-y-2.5">
        {filteredTransactions.length === 0 ? (
          <div className="card p-6 text-center text-muted-foreground text-xs">
            {t.noTransactionsSearch}
          </div>
        ) : (
          filteredTransactions.map((tx) => {
            const isVoided = (tx.status || '').toUpperCase() === 'VOIDED';
            const editable = isTransactionEditable(tx, accounts);

            return (
              <div key={tx.id} className="card p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <span className="text-xs font-bold text-foreground block truncate">
                      {tx.description}
                    </span>
                    <div className="flex items-center flex-wrap gap-1.5 mt-1">
                      <span className="px-2 py-0.5 rounded-full bg-secondary text-muted-foreground border border-border/60 text-[10px]">
                        {tx.category_name || 'General'}
                      </span>
                      <span className="text-[10px] text-muted-foreground font-mono">
                        {formatDigits(tx.jalali_date, lang)}
                      </span>
                      {!editable && (
                        <span
                          className="px-1.5 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/30 text-[9px] font-semibold inline-flex items-center gap-0.5"
                          title={t.editTxNonEditableReason}
                        >
                          <Lock className="w-2.5 h-2.5" />
                          <span>{isVoided ? t.editTxVoidedBadge : t.editTxNonEditableBadge}</span>
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <span className="text-xs font-mono font-bold text-accent block">
                      {formatKToman(tx.amount_ktoman, false, true, lang)}
                    </span>
                    <div className="flex items-center justify-end gap-1 mt-1">
                      <button
                        type="button"
                        disabled={!editable}
                        onClick={() => editable && onEditTransaction(tx)}
                        className={`p-1 rounded transition-colors ${
                          editable
                            ? 'text-muted-foreground hover:text-accent cursor-pointer'
                            : 'text-muted-foreground/35 cursor-not-allowed'
                        }`}
                        title={editable ? t.editTxTooltip : t.editTxNonEditableReason}
                        aria-label={t.editTxTooltip}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTransaction(tx.id)}
                        className="text-muted-foreground hover:text-destructive p-1 rounded cursor-pointer"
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
      <div className="hidden sm:block bg-card border border-border/80 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className={`w-full text-xs ${lang === 'fa' ? 'text-right' : 'text-left'}`}>
            <thead className="bg-secondary/40 text-muted-foreground border-b border-border/60">
              <tr>
                <th className="p-3.5 font-semibold">{t.dateLabel}</th>
                <th className="p-3.5 font-semibold">{t.noteField}</th>
                <th className="p-3.5 font-semibold">{t.categoryLabel}</th>
                <th className="p-3.5 font-semibold">{t.sourceLabel}</th>
                <th className="p-3.5 font-semibold">{t.amountLabel}</th>
                <th className="p-3.5 font-semibold text-center">{t.actionsLabel}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40 font-sans">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-muted-foreground">
                    {t.noTransactionsSearch}
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((tx) => {
                  const isVoided = (tx.status || '').toUpperCase() === 'VOIDED';
                  const editable = isTransactionEditable(tx, accounts);

                  return (
                    <tr key={tx.id} className="hover:bg-secondary/20 transition-colors">
                      <td className="p-3.5 font-mono text-muted-foreground">
                        {formatDigits(tx.jalali_date, lang)}
                      </td>
                      <td className="p-3.5 font-semibold text-foreground">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span>{tx.description}</span>
                          {!editable && (
                            <span
                              className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/30 text-[10px] font-semibold inline-flex items-center gap-1"
                              title={t.editTxNonEditableReason}
                            >
                              <Lock className="w-2.5 h-2.5" />
                              <span>{isVoided ? t.editTxVoidedBadge : t.editTxNonEditableBadge}</span>
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-3.5">
                        <span className="px-2 py-0.5 rounded-full bg-secondary text-muted-foreground border border-border/60 text-[11px]">
                          {tx.category_name || 'General'}
                        </span>
                      </td>
                      <td className="p-3.5 text-muted-foreground text-[11px]">
                        {tx.source === 'SMS_PARSER' ? t.sourceSms : t.sourceManual}
                      </td>
                      <td className="p-3.5 font-mono font-bold text-foreground">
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
                                ? 'text-muted-foreground hover:text-accent cursor-pointer'
                                : 'text-muted-foreground/35 cursor-not-allowed'
                            }`}
                            title={editable ? t.editTxTooltip : t.editTxNonEditableReason}
                            aria-label={t.editTxTooltip}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTransaction(tx.id)}
                            className="text-muted-foreground hover:text-destructive p-1 rounded cursor-pointer transition-colors"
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
