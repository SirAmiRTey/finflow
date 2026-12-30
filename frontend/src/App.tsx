import { useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Wallet,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  WifiOff,
  CreditCard,
  HandCoins,
  BarChart3,
  ListFilter,
  Flame,
} from 'lucide-react';
import {
  api,
  AccountDTO,
  AlertItemDTO,
  AlertsResponseDTO,
  AlertTargetTab,
  BudgetDTO,
  CategoryDTO,
  DebtDTO,
  OutlierDTO,
  TimeRange,
  TransactionDTO,
  TransactionListResult,
} from './lib/api';
import { formatDigits } from './lib/currency';
import { getCurrentJalali } from './lib/jalali';
import { Language, translations } from './lib/i18n';
import { queryKeys } from './lib/queryKeys';
import { useAuthStore } from './store/useAuthStore';
import { Navbar } from './components/layout/Navbar';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { OverviewView } from './components/views/OverviewView';
import { AuthModal } from './components/AuthModal';
import { PwaUpdateBanner } from './components/PwaUpdateBanner';
import {
  AccountsSkeleton,
  AnalyticsSkeleton,
  BudgetsSkeleton,
  DebtsSkeleton,
  OverviewSkeleton,
  TransactionsSkeleton,
} from './components/views/ViewSkeletons';

const AnalyticsView = lazy(() =>
  import('./components/views/AnalyticsView').then((m) => ({ default: m.AnalyticsView }))
);
const TransactionsView = lazy(() =>
  import('./components/views/TransactionsView').then((m) => ({ default: m.TransactionsView }))
);
const AccountsView = lazy(() =>
  import('./components/views/AccountsView').then((m) => ({ default: m.AccountsView }))
);
const DebtsView = lazy(() =>
  import('./components/views/DebtsView').then((m) => ({ default: m.DebtsView }))
);
const BudgetsView = lazy(() =>
  import('./components/views/BudgetsView').then((m) => ({ default: m.BudgetsView }))
);
const QuickEntryModal = lazy(() =>
  import('./components/QuickEntryModal').then((m) => ({ default: m.QuickEntryModal }))
);
const EditTransactionModal = lazy(() =>
  import('./components/EditTransactionModal').then((m) => ({ default: m.EditTransactionModal }))
);
const SettleModal = lazy(() =>
  import('./components/SettleModal').then((m) => ({ default: m.SettleModal }))
);
const AddAccountModal = lazy(() =>
  import('./components/AddAccountModal').then((m) => ({ default: m.AddAccountModal }))
);
const AddDebtModal = lazy(() =>
  import('./components/AddDebtModal').then((m) => ({ default: m.AddDebtModal }))
);
const TopUpDebtModal = lazy(() =>
  import('./components/TopUpDebtModal').then((m) => ({ default: m.TopUpDebtModal }))
);
const AddCategoryModal = lazy(() =>
  import('./components/AddCategoryModal').then((m) => ({ default: m.AddCategoryModal }))
);
const CategoryDrillDrawer = lazy(() =>
  import('./components/CategoryDrillDrawer').then((m) => ({ default: m.CategoryDrillDrawer }))
);
const HeatmapDayInspector = lazy(() =>
  import('./components/HeatmapDayInspector').then((m) => ({ default: m.HeatmapDayInspector }))
);
const ConfirmModal = lazy(() =>
  import('./components/ConfirmModal').then((m) => ({ default: m.ConfirmModal }))
);
const AccountSettingsModal = lazy(() =>
  import('./components/AccountSettingsModal').then((m) => ({ default: m.AccountSettingsModal }))
);

type AppTab = 'overview' | 'debts' | 'transactions' | 'analytics' | 'accounts' | 'budgets';

type DataSectionKey =
  | 'accounts'
  | 'categories'
  | 'transactions'
  | 'balanceSheet'
  | 'analyticsOverview'
  | 'debts'
  | 'budgets'
  | 'budgetRunway'
  | 'sankey'
  | 'heatmap'
  | 'cumulativeBurn'
  | 'outliers'
  | 'categoryDonut'
  | 'alerts';

interface ToastState {
  message: string;
  variant: 'success' | 'error';
}

const TX_PAGE_SIZE = 100;
const EMPTY_ACCOUNTS: AccountDTO[] = [];
const EMPTY_CATEGORIES: CategoryDTO[] = [];
const EMPTY_DEBTS: DebtDTO[] = [];
const EMPTY_BUDGETS: BudgetDTO[] = [];
const EMPTY_OUTLIERS: OutlierDTO[] = [];
const EMPTY_ALERTS: AlertItemDTO[] = [];

export default function App() {
  const queryClient = useQueryClient();
  const [selectedRange, setSelectedRange] = useState<TimeRange>('month');
  const [selectedYear, setSelectedYear] = useState<number>(() => getCurrentJalali().year);
  const [selectedMonth, setSelectedMonth] = useState<number>(() => getCurrentJalali().month);
  const [activeTab, setActiveTab] = useState<AppTab>('overview');

  // Auth store
  const { user, isAuthenticated, isAuthChecking, checkAuth, logout, clearUnauthorized } =
    useAuthStore();

  // Bilingual state - Default to English per user preference
  const [lang, setLang] = useState<Language>(() => {
    const saved = localStorage.getItem('finflow_lang');
    return saved === 'fa' || saved === 'en' ? saved : 'en';
  });

  const t = translations[lang];

  // Synchronize document direction and lang attribute
  useEffect(() => {
    document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
    localStorage.setItem('finflow_lang', lang);
  }, [lang]);

  const toggleLanguage = useCallback(() => {
    setLang((prev) => (prev === 'en' ? 'fa' : 'en'));
  }, []);

  // Modals & drawers state
  const [isQuickEntryOpen, setIsQuickEntryOpen] = useState<boolean>(false);
  const [isAddAccountOpen, setIsAddAccountOpen] = useState<boolean>(false);
  const [isAddDebtOpen, setIsAddDebtOpen] = useState<boolean>(false);
  const [isAddCategoryOpen, setIsAddCategoryOpen] = useState<boolean>(false);
  const [isAccountSettingsOpen, setIsAccountSettingsOpen] = useState<boolean>(false);
  const [settleDebtTarget, setSettleDebtTarget] = useState<DebtDTO | null>(null);
  const [topupDebtTarget, setTopupDebtTarget] = useState<DebtDTO | null>(null);
  const [editTxTarget, setEditTxTarget] = useState<TransactionDTO | null>(null);
  const [drillCategoryId, setDrillCategoryId] = useState<string | null>(null);
  const [inspectTarget, setInspectTarget] = useState<{
    day: number;
    year: number;
    month: number;
  } | null>(null);

  // Alert mutation tracking
  const [pendingAlertKeys, setPendingAlertKeys] = useState<Set<string>>(() => new Set());
  const [isMarkingAllAlerts, setIsMarkingAllAlerts] = useState<boolean>(false);
  const pendingAlertKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    pendingAlertKeysRef.current = pendingAlertKeys;
  }, [pendingAlertKeys]);

  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [deleteTxTargetId, setDeleteTxTargetId] = useState<string | null>(null);
  const [isDeletingTx, setIsDeletingTx] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string, variant: 'success' | 'error' = 'success') => {
    setToast({ message, variant });
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Track browser online/offline state
  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Verify token on mount
  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  // Listen for 401 unauthorized events from API client
  useEffect(() => {
    const handleUnauthorized = () => {
      queryClient.clear();
      clearUnauthorized();
      showToast(translations[lang].authSessionExpired);
    };
    window.addEventListener('finflow:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('finflow:unauthorized', handleUnauthorized);
  }, [clearUnauthorized, lang, queryClient, showToast]);

  const isReady = isAuthenticated && !isAuthChecking;
  const queryYear = selectedRange === 'month' ? selectedYear : undefined;
  const queryMonth = selectedRange === 'month' ? selectedMonth : undefined;
  const analyticsTabActive = activeTab === 'analytics';
  const budgetsTabActive = activeTab === 'budgets';

  // Core parallel queries (enabled when authenticated and auth check settled)
  const accountsQuery = useQuery({
    queryKey: queryKeys.accounts,
    queryFn: ({ signal }) => api.getAccounts(signal),
    enabled: isReady,
  });

  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories,
    queryFn: ({ signal }) => api.getCategories(signal),
    enabled: isReady,
  });

  const transactionsQuery = useInfiniteQuery({
    queryKey: queryKeys.transactions(selectedRange, queryYear, queryMonth),
    initialPageParam: 0,
    queryFn: async ({ pageParam, signal }) => {
      const items = await api.getTransactions(
        {
          range: selectedRange,
          year: queryYear,
          month: queryMonth,
          limit: TX_PAGE_SIZE,
          ...(pageParam > 0 ? { offset: pageParam } : {}),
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
    enabled: isReady,
  });

  const balanceSheetQuery = useQuery({
    queryKey: queryKeys.balanceSheet,
    queryFn: ({ signal }) => api.getBalanceSheet(signal),
    enabled: isReady,
  });

  const analyticsOverviewQuery = useQuery({
    queryKey: queryKeys.analyticsOverview(selectedRange, queryYear, queryMonth),
    queryFn: ({ signal }) => api.getAnalyticsOverview(queryYear, queryMonth, selectedRange, signal),
    enabled: isReady,
  });

  const debtsQuery = useQuery({
    queryKey: queryKeys.debts,
    queryFn: ({ signal }) => api.getDebts(signal),
    enabled: isReady,
  });

  const budgetRunwayQuery = useQuery({
    queryKey: queryKeys.budgetRunway(selectedYear, selectedMonth),
    queryFn: ({ signal }) => api.getBudgetRunway(selectedYear, selectedMonth, signal),
    enabled: isReady,
  });

  const cumulativeBurnQuery = useQuery({
    queryKey: queryKeys.cumulativeBurn(selectedRange, queryYear, queryMonth),
    queryFn: ({ signal }) => api.getCumulativeBurn(queryYear, queryMonth, selectedRange, signal),
    enabled: isReady,
  });

  const categoryDonutQuery = useQuery({
    queryKey: queryKeys.categoryDonut(selectedRange, queryYear, queryMonth),
    queryFn: ({ signal }) => api.getCategoryDonut(queryYear, queryMonth, selectedRange, signal),
    enabled: isReady,
  });

  const alertsQuery = useQuery({
    queryKey: queryKeys.alerts,
    queryFn: ({ signal }) => api.getAlerts(signal),
    enabled: isReady,
  });

  // Lazy-enabled tab queries (only fetched when their respective tab is active)
  const budgetsQuery = useQuery({
    queryKey: queryKeys.budgets(selectedYear, selectedMonth),
    queryFn: ({ signal }) => api.getBudgets(selectedYear, selectedMonth, signal),
    enabled: isReady && budgetsTabActive,
  });

  const sankeyQuery = useQuery({
    queryKey: queryKeys.sankey(selectedRange, queryYear, queryMonth),
    queryFn: ({ signal }) => api.getSankey(queryYear, queryMonth, selectedRange, signal),
    enabled: isReady && analyticsTabActive,
  });

  const heatmapQuery = useQuery({
    queryKey: queryKeys.heatmap(selectedRange, queryYear, queryMonth),
    queryFn: ({ signal }) => api.getJalaliHeatmap(queryYear, queryMonth, selectedRange, signal),
    enabled: isReady && analyticsTabActive,
  });

  const outliersQuery = useQuery({
    queryKey: queryKeys.outliers(selectedRange, queryYear, queryMonth),
    queryFn: ({ signal }) => api.getOutliers(queryYear, queryMonth, selectedRange, signal),
    enabled: isReady && analyticsTabActive,
  });

  const accounts = accountsQuery.data ?? EMPTY_ACCOUNTS;
  const categories = categoriesQuery.data ?? EMPTY_CATEGORIES;
  const balanceSheet = balanceSheetQuery.data ?? null;
  const analyticsOverview = analyticsOverviewQuery.data ?? null;
  const debts = debtsQuery.data ?? EMPTY_DEBTS;
  const budgets = budgetsQuery.data ?? EMPTY_BUDGETS;
  const budgetRunway = budgetRunwayQuery.data ?? null;
  const sankeyData = sankeyQuery.data ?? null;
  const heatmapData = heatmapQuery.data ?? null;
  const cumulativeBurnData = cumulativeBurnQuery.data ?? null;
  const outliers = outliersQuery.data ?? EMPTY_OUTLIERS;
  const categoryDonut = categoryDonutQuery.data ?? null;
  const alerts = alertsQuery.data?.alerts ?? EMPTY_ALERTS;

  const transactions = useMemo(() => {
    const seen = new Set<string>();
    const list: TransactionDTO[] = [];
    for (const page of transactionsQuery.data?.pages ?? []) {
      for (const tx of page.items) {
        if (!seen.has(tx.id)) {
          seen.add(tx.id);
          list.push(tx);
        }
      }
    }
    return list;
  }, [transactionsQuery.data]);

  const transactionsTotalCount = useMemo(() => {
    const pages = transactionsQuery.data?.pages;
    if (!pages || pages.length === 0) return null;
    for (let i = pages.length - 1; i >= 0; i -= 1) {
      if (pages[i].totalCount !== undefined) {
        return pages[i].totalCount!;
      }
    }
    return null;
  }, [transactionsQuery.data]);

  const alertsUnreadCount = useMemo(
    () => alerts.reduce((sum, item) => (item.state === 'UNREAD' ? sum + 1 : sum), 0),
    [alerts]
  );

  const failedSections = useMemo<DataSectionKey[]>(() => {
    if (!isReady) return [];
    const failed: DataSectionKey[] = [];
    if (accountsQuery.isError) failed.push('accounts');
    if (categoriesQuery.isError) failed.push('categories');
    if (transactionsQuery.isError) failed.push('transactions');
    if (balanceSheetQuery.isError) failed.push('balanceSheet');
    if (analyticsOverviewQuery.isError) failed.push('analyticsOverview');
    if (debtsQuery.isError) failed.push('debts');
    if (budgetsTabActive && budgetsQuery.isError) failed.push('budgets');
    if (budgetRunwayQuery.isError) failed.push('budgetRunway');
    if (analyticsTabActive && sankeyQuery.isError) failed.push('sankey');
    if (analyticsTabActive && heatmapQuery.isError) failed.push('heatmap');
    if (cumulativeBurnQuery.isError) failed.push('cumulativeBurn');
    if (analyticsTabActive && outliersQuery.isError) failed.push('outliers');
    if (categoryDonutQuery.isError) failed.push('categoryDonut');
    if (alertsQuery.isError) failed.push('alerts');
    return failed;
  }, [
    isReady,
    accountsQuery.isError,
    categoriesQuery.isError,
    transactionsQuery.isError,
    balanceSheetQuery.isError,
    analyticsOverviewQuery.isError,
    debtsQuery.isError,
    budgetsTabActive,
    budgetsQuery.isError,
    budgetRunwayQuery.isError,
    analyticsTabActive,
    sankeyQuery.isError,
    heatmapQuery.isError,
    cumulativeBurnQuery.isError,
    outliersQuery.isError,
    categoryDonutQuery.isError,
    alertsQuery.isError,
  ]);

  const loading =
    accountsQuery.isFetching ||
    categoriesQuery.isFetching ||
    transactionsQuery.isFetching ||
    balanceSheetQuery.isFetching ||
    analyticsOverviewQuery.isFetching ||
    debtsQuery.isFetching ||
    budgetRunwayQuery.isFetching ||
    cumulativeBurnQuery.isFetching ||
    categoryDonutQuery.isFetching ||
    alertsQuery.isFetching ||
    (budgetsTabActive && budgetsQuery.isFetching) ||
    (analyticsTabActive && (sankeyQuery.isFetching || heatmapQuery.isFetching || outliersQuery.isFetching));

  const showInitialSkeleton =
    isAuthenticated &&
    (isAuthChecking ||
      (accountsQuery.isPending &&
        categoriesQuery.isPending &&
        balanceSheetQuery.isPending &&
        analyticsOverviewQuery.isPending));

  const refreshActiveData = useCallback(() => {
    if (!isReady) return;
    queryClient.refetchQueries({ type: 'active' });
  }, [isReady, queryClient]);

  const invalidateAllData = useCallback(() => {
    queryClient.invalidateQueries();
  }, [queryClient]);

  // Global N keyboard shortcut listener (authenticated only)
  useEffect(() => {
    if (!isAuthenticated) return;
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }

      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setIsQuickEntryOpen(true);
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [isAuthenticated]);

  // Filter accounts for payments/cards (normalized via uppercase subtype)
  const paymentAccounts = useMemo(() => {
    return accounts.filter((a) => {
      const accountType = (a.account_type || '').toUpperCase();
      const subtype = (a.subtype || '').toUpperCase();
      const isAssetOrLiab = accountType === 'ASSET' || accountType === 'LIABILITY';
      const isBankOrCash = subtype === 'BANK' || subtype === 'CASH' || subtype === '';
      const isNotCategory =
        !a.name.startsWith('حساب دسته‌بندی') && !a.name.startsWith('Category Account');
      const isNotInitialBalance =
        !a.name.includes('موجودی اولیه') && !a.name.includes('Initial Balance');
      const isNotLoanSubtype = subtype !== 'LOAN_RECEIVABLE' && subtype !== 'LOAN_PAYABLE';
      return (
        isAssetOrLiab && isBankOrCash && isNotCategory && isNotInitialBalance && isNotLoanSubtype
      );
    });
  }, [accounts]);

  const handleDeleteTransaction = useCallback((id: string) => {
    setDeleteTxTargetId(id);
  }, []);

  const handleConfirmDeleteTransaction = useCallback(async () => {
    if (!deleteTxTargetId || isDeletingTx) return;
    setIsDeletingTx(true);
    try {
      await api.deleteTransaction(deleteTxTargetId);
      setDeleteTxTargetId(null);
      showToast(translations[lang].txDeletedSuccess);
      invalidateAllData();
    } catch (err: unknown) {
      setDeleteTxTargetId(null);
      showToast(
        err instanceof Error && err.message ? err.message : translations[lang].txDeletedError,
        'error'
      );
    } finally {
      setIsDeletingTx(false);
    }
  }, [deleteTxTargetId, invalidateAllData, isDeletingTx, lang, showToast]);

  const handleMarkAlertRead = useCallback(
    async (alertKey: string) => {
      if (pendingAlertKeysRef.current.has(alertKey)) return;
      const prevData = queryClient.getQueryData<AlertsResponseDTO>(queryKeys.alerts);
      const prevItem = prevData?.alerts.find((a) => a.alert_key === alertKey);
      if (!prevData || !prevItem || prevItem.state === 'READ') return;

      setPendingAlertKeys((prev) => {
        const next = new Set(prev);
        next.add(alertKey);
        return next;
      });
      queryClient.setQueryData<AlertsResponseDTO>(queryKeys.alerts, (current) => {
        if (!current) return current;
        const nextAlerts = current.alerts.map((item) =>
          item.alert_key === alertKey ? { ...item, state: 'READ' as const } : item
        );
        return {
          ...current,
          alerts: nextAlerts,
          unread_count: nextAlerts.reduce((sum, item) => (item.state === 'UNREAD' ? sum + 1 : sum), 0),
        };
      });

      try {
        await api.setAlertState(alertKey, 'READ');
      } catch {
        queryClient.setQueryData<AlertsResponseDTO>(queryKeys.alerts, (current) => {
          if (!current) return current;
          const nextAlerts = current.alerts.map((item) =>
            item.alert_key === alertKey ? { ...item, state: prevItem.state } : item
          );
          return {
            ...current,
            alerts: nextAlerts,
            unread_count: nextAlerts.reduce(
              (sum, item) => (item.state === 'UNREAD' ? sum + 1 : sum),
              0
            ),
          };
        });
        showToast(translations[lang].alertsUpdateError);
      } finally {
        setPendingAlertKeys((prev) => {
          const next = new Set(prev);
          next.delete(alertKey);
          return next;
        });
      }
    },
    [lang, queryClient, showToast]
  );

  const handleDismissAlert = useCallback(
    async (alertKey: string) => {
      if (pendingAlertKeysRef.current.has(alertKey)) return;
      const prevData = queryClient.getQueryData<AlertsResponseDTO>(queryKeys.alerts);
      if (!prevData) return;
      const prevIndex = prevData.alerts.findIndex((a) => a.alert_key === alertKey);
      if (prevIndex === -1) return;
      const prevItem = prevData.alerts[prevIndex];

      setPendingAlertKeys((prev) => {
        const next = new Set(prev);
        next.add(alertKey);
        return next;
      });
      queryClient.setQueryData<AlertsResponseDTO>(queryKeys.alerts, (current) => {
        if (!current) return current;
        const nextAlerts = current.alerts.filter((item) => item.alert_key !== alertKey);
        return {
          ...current,
          alerts: nextAlerts,
          total_count: nextAlerts.length,
          unread_count: nextAlerts.reduce((sum, item) => (item.state === 'UNREAD' ? sum + 1 : sum), 0),
        };
      });

      try {
        await api.setAlertState(alertKey, 'DISMISSED');
      } catch {
        queryClient.setQueryData<AlertsResponseDTO>(queryKeys.alerts, (current) => {
          if (!current) return current;
          if (current.alerts.some((item) => item.alert_key === alertKey)) return current;
          const nextAlerts = [...current.alerts];
          nextAlerts.splice(Math.min(prevIndex, nextAlerts.length), 0, prevItem);
          return {
            ...current,
            alerts: nextAlerts,
            total_count: nextAlerts.length,
            unread_count: nextAlerts.reduce(
              (sum, item) => (item.state === 'UNREAD' ? sum + 1 : sum),
              0
            ),
          };
        });
        showToast(translations[lang].alertsUpdateError);
      } finally {
        setPendingAlertKeys((prev) => {
          const next = new Set(prev);
          next.delete(alertKey);
          return next;
        });
      }
    },
    [lang, queryClient, showToast]
  );

  const handleMarkAllAlertsRead = useCallback(async () => {
    if (isMarkingAllAlerts || pendingAlertKeysRef.current.size > 0) return;
    const prevData = queryClient.getQueryData<AlertsResponseDTO>(queryKeys.alerts);
    if (!prevData) return;
    const prevUnreadKeys = new Set(
      prevData.alerts.filter((item) => item.state === 'UNREAD').map((item) => item.alert_key)
    );
    if (prevUnreadKeys.size === 0) return;

    setIsMarkingAllAlerts(true);
    queryClient.setQueryData<AlertsResponseDTO>(queryKeys.alerts, (current) => {
      if (!current) return current;
      return {
        ...current,
        unread_count: 0,
        alerts: current.alerts.map((item) => ({ ...item, state: 'READ' as const })),
      };
    });

    try {
      await api.markAllAlertsRead();
      showToast(translations[lang].alertsMarkedAllSuccess);
    } catch {
      queryClient.setQueryData<AlertsResponseDTO>(queryKeys.alerts, (current) => {
        if (!current) return current;
        const nextAlerts = current.alerts.map((item) =>
          prevUnreadKeys.has(item.alert_key) ? { ...item, state: 'UNREAD' as const } : item
        );
        return {
          ...current,
          alerts: nextAlerts,
          unread_count: nextAlerts.reduce((sum, item) => (item.state === 'UNREAD' ? sum + 1 : sum), 0),
        };
      });
      showToast(translations[lang].alertsUpdateError);
    } finally {
      setIsMarkingAllAlerts(false);
    }
  }, [isMarkingAllAlerts, lang, queryClient, showToast]);

  const handleNavigateAlertTab = useCallback((tab: AlertTargetTab) => {
    setActiveTab(tab);
  }, []);

  const handleLogout = useCallback(() => {
    setPendingAlertKeys(new Set());
    setIsMarkingAllAlerts(false);
    setEditTxTarget(null);
    setDeleteTxTargetId(null);
    setDrillCategoryId(null);
    setInspectTarget(null);
    setIsAccountSettingsOpen(false);
    queryClient.clear();
    logout();
  }, [logout, queryClient]);

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-canvas text-primary flex flex-col font-sans transition-colors">
        {toast && (
          <div
            role={toast.variant === 'error' ? 'alert' : 'status'}
            className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] bg-elevated border text-primary px-4 py-3 rounded-xl shadow-xl flex items-center gap-2 ${
              toast.variant === 'error' ? 'border-expense-border' : 'border-accent-border'
            }`}
          >
            {toast.variant === 'error' ? (
              <AlertTriangle className="w-5 h-5 text-expense-text flex-shrink-0" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-accent-text flex-shrink-0" />
            )}
            <span className="text-xs font-semibold">{toast.message}</span>
          </div>
        )}
        <AuthModal isOpen={true} lang={lang} onToggleLanguage={toggleLanguage} />
        <PwaUpdateBanner lang={lang} />
      </div>
    );
  }

  const resolvedTransactionsTotal =
    transactionsTotalCount ?? analyticsOverview?.transaction_count ?? transactions.length;
  const debtsUnavailable =
    balanceSheet === null && debts.length === 0 && failedSections.includes('debts');

  return (
    <div className="min-h-screen bg-canvas text-primary flex flex-col font-sans transition-colors">
      {/* Toast Notification */}
      {toast && (
        <div
          role={toast.variant === 'error' ? 'alert' : 'status'}
          data-testid="app-toast"
          className={`fixed bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 z-50 bg-elevated border text-primary px-4 py-3 rounded-xl shadow-xl flex items-center gap-2 animate-fade-in ${
            toast.variant === 'error' ? 'border-expense-border' : 'border-accent-border'
          }`}
        >
          {toast.variant === 'error' ? (
            <AlertTriangle className="w-5 h-5 text-expense-text flex-shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-accent-text flex-shrink-0" />
          )}
          <span className="text-xs font-semibold">{toast.message}</span>
        </div>
      )}

      {/* Modular Top Navbar */}
      <Navbar
        lang={lang}
        onToggleLanguage={toggleLanguage}
        range={selectedRange}
        onChangeRange={setSelectedRange}
        selectedYear={selectedYear}
        selectedMonth={selectedMonth}
        onChangeYear={setSelectedYear}
        onChangeMonth={setSelectedMonth}
        balanceSheet={balanceSheet}
        loading={loading}
        onRefresh={refreshActiveData}
        onOpenQuickEntry={() => setIsQuickEntryOpen(true)}
        onOpenAddCategory={() => setIsAddCategoryOpen(true)}
        onOpenAccountSettings={() => setIsAccountSettingsOpen(true)}
        user={user}
        onLogout={handleLogout}
        alerts={alerts}
        alertsUnreadCount={alertsUnreadCount}
        pendingAlertKeys={pendingAlertKeys}
        isMarkingAllAlerts={isMarkingAllAlerts}
        onMarkAlertRead={handleMarkAlertRead}
        onDismissAlert={handleDismissAlert}
        onMarkAllAlertsRead={handleMarkAllAlertsRead}
        onNavigateAlertTab={handleNavigateAlertTab}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-3 sm:p-6 pb-24 md:pb-8 space-y-5 sm:space-y-6">
        {/* Desktop Navigation Tabs Bar (md+) */}
        <div
          role="tablist"
          aria-label="Primary Navigation"
          className="hidden md:flex flex-wrap items-center gap-1 lg:gap-1.5 border-b border-separator pb-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'overview'}
            onClick={() => setActiveTab('overview')}
            className={`px-2.5 lg:px-3 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'overview'
                ? 'bg-accent-subtle text-accent-text border border-accent-border shadow-sm'
                : 'text-muted hover:text-primary hover:bg-hover/60 border border-transparent'
            }`}
          >
            <Wallet className="w-4 h-4" />
            <span>{t.tabOverview}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'debts'}
            onClick={() => setActiveTab('debts')}
            className={`px-2.5 lg:px-3 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'debts'
                ? 'bg-accent-subtle text-accent-text border border-accent-border shadow-sm'
                : 'text-muted hover:text-primary hover:bg-hover/60 border border-transparent'
            }`}
          >
            <HandCoins className="w-4 h-4" />
            <span className="tabular-nums">
              {t.tabDebts} ({formatDigits(debts.length, lang)})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'transactions'}
            onClick={() => setActiveTab('transactions')}
            className={`px-2.5 lg:px-3 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'transactions'
                ? 'bg-accent-subtle text-accent-text border border-accent-border shadow-sm'
                : 'text-muted hover:text-primary hover:bg-hover/60 border border-transparent'
            }`}
          >
            <ListFilter className="w-4 h-4" />
            <span className="tabular-nums">
              {t.tabLedger} ({formatDigits(resolvedTransactionsTotal, lang)})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'analytics'}
            onClick={() => setActiveTab('analytics')}
            className={`px-2.5 lg:px-3 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'analytics'
                ? 'bg-accent-subtle text-accent-text border border-accent-border shadow-sm'
                : 'text-muted hover:text-primary hover:bg-hover/60 border border-transparent'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>{t.tabAnalytics}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'accounts'}
            onClick={() => setActiveTab('accounts')}
            className={`px-2.5 lg:px-3 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'accounts'
                ? 'bg-accent-subtle text-accent-text border border-accent-border shadow-sm'
                : 'text-muted hover:text-primary hover:bg-hover/60 border border-transparent'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span className="tabular-nums">
              {t.tabAccounts} ({formatDigits(paymentAccounts.length, lang)})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'budgets'}
            onClick={() => setActiveTab('budgets')}
            className={`px-2.5 lg:px-3 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'budgets'
                ? 'bg-accent-subtle text-accent-text border border-accent-border shadow-sm'
                : 'text-muted hover:text-primary hover:bg-hover/60 border border-transparent'
            }`}
          >
            <Flame className="w-4 h-4" />
            <span>{t.tabBudgets}</span>
          </button>
        </div>

        {/* Offline Status Banner */}
        {isOffline && (
          <div
            role="status"
            data-testid="offline-banner"
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-warning-subtle border border-warning-border text-warning-text text-xs font-medium"
          >
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>{t.offlineBannerText}</span>
          </div>
        )}

        {/* Partial Fetch Error & Retry Banner */}
        {failedSections.length > 0 && (
          <div
            role="alert"
            data-testid="partial-error-banner"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-expense-subtle border border-expense-border text-expense-text text-xs font-medium"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="break-words">
                {t.partialErrorBannerText.replace(
                  '{count}',
                  formatDigits(failedSections.length, lang)
                )}
              </span>
            </div>
            <button
              type="button"
              data-testid="retry-fetch-btn"
              onClick={refreshActiveData}
              disabled={loading}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface border border-expense-border text-expense-text hover:bg-elevated transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{t.retryBtn}</span>
            </button>
          </div>
        )}

        {/* Active View */}
        {activeTab === 'overview' &&
          (showInitialSkeleton ? (
            <OverviewSkeleton />
          ) : (
            <OverviewView
              lang={lang}
              range={selectedRange}
              selectedYear={selectedYear}
              selectedMonth={selectedMonth}
              balanceSheet={balanceSheet}
              analyticsOverview={analyticsOverview}
              budgetRunway={budgetRunway}
              paymentAccounts={paymentAccounts}
              categories={categories}
              debts={debts}
              transactions={transactions}
              totalTransactionsCount={resolvedTransactionsTotal}
              debtsUnavailable={debtsUnavailable}
              categoryDonut={categoryDonut}
              cumulativeBurnData={cumulativeBurnData}
              onOpenAddAccount={() => setIsAddAccountOpen(true)}
              onViewAllTransactions={() => setActiveTab('transactions')}
              onEditTransaction={(tx) => setEditTxTarget(tx)}
              onDeleteTransaction={handleDeleteTransaction}
              onSelectCategory={(catId) => setDrillCategoryId(catId)}
            />
          ))}

        {activeTab === 'analytics' &&
          (showInitialSkeleton ? (
            <AnalyticsSkeleton />
          ) : (
            <Suspense fallback={<AnalyticsSkeleton />}>
              <AnalyticsView
                lang={lang}
                range={selectedRange}
                selectedYear={selectedYear}
                selectedMonth={selectedMonth}
                sankeyData={sankeyData}
                categoryDonut={categoryDonut}
                heatmapData={heatmapData}
                cumulativeBurnData={cumulativeBurnData}
                outliers={outliers}
                onSelectCategory={(catId) => setDrillCategoryId(catId)}
                onSelectDay={(day, year, month) =>
                  setInspectTarget({
                    day,
                    year: year ?? selectedYear,
                    month: month ?? selectedMonth,
                  })
                }
                onSelectMonth={(year, month) => {
                  setSelectedYear(year);
                  setSelectedMonth(month);
                  setSelectedRange('month');
                }}
              />
            </Suspense>
          ))}

        {activeTab === 'transactions' &&
          (showInitialSkeleton ? (
            <TransactionsSkeleton />
          ) : (
            <Suspense fallback={<TransactionsSkeleton />}>
              <TransactionsView
                lang={lang}
                range={selectedRange}
                selectedYear={selectedYear}
                selectedMonth={selectedMonth}
                accounts={accounts}
                categories={categories}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                onOpenQuickEntry={() => setIsQuickEntryOpen(true)}
                onEditTransaction={(tx) => setEditTxTarget(tx)}
                onDeleteTransaction={handleDeleteTransaction}
              />
            </Suspense>
          ))}

        {activeTab === 'accounts' &&
          (showInitialSkeleton ? (
            <AccountsSkeleton />
          ) : (
            <Suspense fallback={<AccountsSkeleton />}>
              <AccountsView
                lang={lang}
                paymentAccounts={paymentAccounts}
                balanceSheet={balanceSheet}
                onOpenAddAccount={() => setIsAddAccountOpen(true)}
                onNotify={showToast}
              />
            </Suspense>
          ))}

        {activeTab === 'debts' &&
          (showInitialSkeleton ? (
            <DebtsSkeleton />
          ) : (
            <Suspense fallback={<DebtsSkeleton />}>
              <DebtsView
                lang={lang}
                debts={debts}
                onOpenAddDebt={() => setIsAddDebtOpen(true)}
                onOpenSettle={(target) => setSettleDebtTarget(target)}
                onOpenTopUp={(target) => setTopupDebtTarget(target)}
              />
            </Suspense>
          ))}

        {activeTab === 'budgets' &&
          (showInitialSkeleton ? (
            <BudgetsSkeleton />
          ) : (
            <Suspense fallback={<BudgetsSkeleton />}>
              <BudgetsView
                lang={lang}
                selectedYear={selectedYear}
                selectedMonth={selectedMonth}
                budgetRunway={budgetRunway}
                budgets={budgets}
                categories={categories}
                categoryDonut={categoryDonut}
                onOpenAddCategory={() => setIsAddCategoryOpen(true)}
                onBudgetSaved={() => {
                  showToast(t.budgetCapSavedSuccess);
                  invalidateAllData();
                }}
              />
            </Suspense>
          ))}
      </main>

      {/* Global Modals & Drawers */}
      <Suspense fallback={null}>
        {isQuickEntryOpen && (
          <QuickEntryModal
            isOpen={isQuickEntryOpen}
            onClose={() => setIsQuickEntryOpen(false)}
            onSuccess={() => {
              showToast(t.txCreatedSuccess);
              invalidateAllData();
            }}
            accounts={paymentAccounts}
            categories={categories}
            recentTransactions={transactions}
            lang={lang}
            onOpenAddCategory={() => setIsAddCategoryOpen(true)}
          />
        )}

        {editTxTarget !== null && (
          <EditTransactionModal
            isOpen={editTxTarget !== null}
            onClose={() => setEditTxTarget(null)}
            onSuccess={() => {
              showToast(t.editTxSuccess);
              invalidateAllData();
            }}
            transaction={editTxTarget}
            accounts={paymentAccounts}
            categories={categories}
            lang={lang}
          />
        )}

        {isAddAccountOpen && (
          <AddAccountModal
            isOpen={isAddAccountOpen}
            onClose={() => setIsAddAccountOpen(false)}
            onSuccess={() => {
              showToast(t.accountCreatedSuccess);
              invalidateAllData();
            }}
            lang={lang}
          />
        )}

        {isAddDebtOpen && (
          <AddDebtModal
            isOpen={isAddDebtOpen}
            onClose={() => setIsAddDebtOpen(false)}
            onSuccess={() => {
              showToast(t.debtCreatedSuccess);
              invalidateAllData();
            }}
            accounts={paymentAccounts}
            categories={categories}
            lang={lang}
          />
        )}

        {topupDebtTarget !== null && (
          <TopUpDebtModal
            debt={topupDebtTarget}
            isOpen={topupDebtTarget !== null}
            onClose={() => setTopupDebtTarget(null)}
            onSuccess={() => {
              showToast(t.topupSuccess);
              invalidateAllData();
            }}
            accounts={paymentAccounts}
            lang={lang}
          />
        )}

        {isAddCategoryOpen && (
          <AddCategoryModal
            isOpen={isAddCategoryOpen}
            onClose={() => setIsAddCategoryOpen(false)}
            onSuccess={() => {
              showToast(t.categoryCreatedSuccess);
              invalidateAllData();
            }}
            lang={lang}
          />
        )}

        {settleDebtTarget !== null && (
          <SettleModal
            debt={settleDebtTarget}
            isOpen={settleDebtTarget !== null}
            onClose={() => setSettleDebtTarget(null)}
            onSuccess={() => {
              showToast(t.debtSettledSuccess);
              invalidateAllData();
            }}
            accounts={paymentAccounts}
            lang={lang}
          />
        )}

        {drillCategoryId !== null && (
          <CategoryDrillDrawer
            isOpen={drillCategoryId !== null}
            categoryId={drillCategoryId}
            year={selectedYear}
            month={selectedMonth}
            range={selectedRange}
            onClose={() => setDrillCategoryId(null)}
            lang={lang}
          />
        )}

        {inspectTarget !== null && (
          <HeatmapDayInspector
            isOpen={inspectTarget !== null}
            day={inspectTarget?.day ?? null}
            year={inspectTarget?.year ?? selectedYear}
            month={inspectTarget?.month ?? selectedMonth}
            onClose={() => setInspectTarget(null)}
            lang={lang}
          />
        )}

        {deleteTxTargetId !== null && (
          <ConfirmModal
            isOpen={deleteTxTargetId !== null}
            message={t.confirmDeleteTx}
            loading={isDeletingTx}
            lang={lang}
            onConfirm={handleConfirmDeleteTransaction}
            onCancel={() => setDeleteTxTargetId(null)}
          />
        )}

        {isAccountSettingsOpen && (
          <AccountSettingsModal
            isOpen={isAccountSettingsOpen}
            user={user}
            onClose={() => setIsAccountSettingsOpen(false)}
            onNotify={showToast}
            lang={lang}
          />
        )}
      </Suspense>

      <PwaUpdateBanner lang={lang} />

      {/* Mobile Bottom Navigation Bar (< md) */}
      <MobileBottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenQuickEntry={() => setIsQuickEntryOpen(true)}
        lang={lang}
        accountsCount={paymentAccounts.length}
      />

      {/* Calm Footer */}
      <footer className="border-t border-separator pt-4 pb-24 md:py-4 px-6 text-center text-xs text-muted">
        {t.footerText}
      </footer>
    </div>
  );
}
