import React, { useEffect, useMemo, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Search, Plus, Calendar, Loader2 } from 'lucide-react';
import {
  AccountDTO,
  api,
  CategoryDTO,
  getRangePeriodLabel,
  TimeRange,
  TransactionDTO,
  TransactionListResult,
} from '../../lib/api';
import { formatDigits } from '../../lib/currency';
import { getCurrentJalali } from '../../lib/jalali';
import { Language, translations } from '../../lib/i18n';
import { queryKeys } from '../../lib/queryKeys';
import { TransactionRowCard } from '../TransactionRowCard';

const NON_EDITABLE_SUBTYPES = new Set(['loan_receivable', 'loan_payable']);
const PAGE_SIZE = 100;
const SEARCH_DEBOUNCE_MS = 300;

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
  const [debouncedSearch, setDebouncedSearch] = useState<string>(() => searchQuery.trim());

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setDebouncedSearch('');
      return;
    }
    const timer = setTimeout(() => {
      setDebouncedSearch(trimmed);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const currentJDate = getCurrentJalali();
  const queryYear = range === 'month' ? selectedYear : undefined;
  const queryMonth = range === 'month' ? selectedMonth : undefined;
  const activeCategoryId = selectedCategoryFilter === 'ALL' ? undefined : selectedCategoryFilter;
  const activePeriodLabel = getRangePeriodLabel(
    range,
    selectedYear ?? currentJDate.year,
    selectedMonth ?? currentJDate.month,
    lang
  );

  const txQuery = useInfiniteQuery({
    queryKey: queryKeys.transactions(range, queryYear, queryMonth, debouncedSearch, activeCategoryId),
    initialPageParam: 0,
    queryFn: async ({ pageParam, signal }) => {
      const items = await api.getTransactions(
        {
          range,
          year: queryYear,
          month: queryMonth,
          limit: PAGE_SIZE,
          ...(pageParam > 0 ? { offset: pageParam } : {}),
          ...(debouncedSearch ? { search: debouncedSearch } : {}),
          ...(activeCategoryId ? { category_id: activeCategoryId } : {}),
        },
        signal
      );
      const totalCount =
        typeof (items as TransactionListResult)?.totalCount === 'number'
          ? (items as TransactionListResult).totalCount
          : undefined;
      return { items, totalCount };
    },
    getNextPageParam: (lastPage, allPages) => {
      if (lastPage.totalCount === undefined || lastPage.items.length === 0) {
        return undefined;
      }
      const loaded = allPages.reduce((sum, page) => sum + page.items.length, 0);
      return loaded < lastPage.totalCount ? loaded : undefined;
    },
  });

  const transactions = useMemo(() => {
    const seen = new Set<string>();
    const list: TransactionDTO[] = [];
    for (const page of txQuery.data?.pages ?? []) {
      for (const tx of page.items) {
        if (!seen.has(tx.id)) {
          seen.add(tx.id);
          list.push(tx);
        }
      }
    }
    return list;
  }, [txQuery.data]);

  const totalCount = useMemo(() => {
    const pages = txQuery.data?.pages;
    if (!pages || pages.length === 0) return undefined;
    for (let i = pages.length - 1; i >= 0; i -= 1) {
      if (pages[i].totalCount !== undefined) {
        return pages[i].totalCount;
      }
    }
    return undefined;
  }, [txQuery.data]);

  const categoryById = useMemo(() => {
    const map = new Map<string, CategoryDTO>();
    for (const c of categories) {
      map.set(c.id, c);
    }
    return map;
  }, [categories]);

  const hasMore = Boolean(txQuery.hasNextPage);
  const loadingMore = txQuery.isFetchingNextPage;

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-4 h-4 text-muted absolute start-3 top-1/2 -translate-y-1/2"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full bg-surface border border-default focus:border-accent-solid rounded-lg py-2 ps-9 pe-3 text-xs text-primary placeholder:text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
        {txQuery.isPending ? (
          <div className="p-8 flex items-center justify-center gap-2 text-muted text-xs">
            <Loader2 className="w-4 h-4 animate-spin text-accent-text" />
            <span>{t.loadingMoreBtn}</span>
          </div>
        ) : transactions.length === 0 ? (
          <div className="p-8 text-center text-muted text-xs">{t.noTransactionsSearch}</div>
        ) : (
          <div className="divide-y divide-separator">
            {transactions.map((tx) => (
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
            onClick={() => txQuery.fetchNextPage()}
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
