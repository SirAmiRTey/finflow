import React, { useMemo, useState } from 'react';
import { Search, Plus, Calendar, Loader2 } from 'lucide-react';
import {
  AccountDTO,
  CategoryDTO,
  getRangePeriodLabel,
  TimeRange,
  TransactionDTO,
} from '../../lib/api';
import { formatDigits } from '../../lib/currency';
import { getCurrentJalali } from '../../lib/jalali';
import { Language, translations } from '../../lib/i18n';
import { TransactionRowCard } from '../TransactionRowCard';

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
  totalCount?: number;
  loadingMore?: boolean;
  onLoadMore?: () => void;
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
  totalCount,
  loadingMore = false,
  onLoadMore,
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

  const hasMore = Boolean(onLoadMore && totalCount !== undefined && transactions.length < totalCount);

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
            <option value="ALL" className="bg-surface text-primary">
              {t.allCategories}
            </option>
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

      {/* Unified Scannable Transaction Card Feed (Desktop & Mobile) */}
      <div className="bg-surface border border-subtle rounded-xl overflow-hidden shadow-sm">
        {filteredTransactions.length === 0 ? (
          <div className="p-8 text-center text-muted text-xs">{t.noTransactionsSearch}</div>
        ) : (
          <div className="divide-y divide-separator">
            {filteredTransactions.map((tx) => (
              <TransactionRowCard
                key={tx.id}
                transaction={tx}
                lang={lang}
                editable={isTransactionEditable(tx, accounts)}
                matchedCategory={tx.category_id ? categoryById.get(tx.category_id) : undefined}
                accounts={accounts}
                onEdit={onEditTransaction}
                onDelete={onDeleteTransaction}
              />
            ))}
          </div>
        )}
      </div>

      {/* Load More Pagination Bar */}
      {hasMore && totalCount !== undefined && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-1">
          <span className="text-xs text-muted tabular-nums">
            {t.showingTransactionsCount
              .replace('{shown}', formatDigits(transactions.length, lang))
              .replace('{total}', formatDigits(totalCount, lang))}
          </span>
          <button
            type="button"
            data-testid="load-more-transactions-btn"
            onClick={onLoadMore}
            disabled={loadingMore}
            className="btn-secondary text-xs py-2 px-5 min-h-[40px] cursor-pointer flex items-center gap-2"
          >
            {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin text-accent-text" />}
            <span>{loadingMore ? t.loadingMoreBtn : t.loadMoreBtn}</span>
          </button>
        </div>
      )}
    </div>
  );
};
