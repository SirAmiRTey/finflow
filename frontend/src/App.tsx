import { useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from 'react';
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
  AlertTargetTab,
  AnalyticsOverviewDTO,
  BalanceSheetDTO,
  BudgetDTO,
  BudgetRunwayDTO,
  CategoryDTO,
  CategoryDonutDTO,
  CumulativeBurnDTO,
  DebtDTO,
  JalaliHeatmapDTO,
  OutlierDTO,
  SankeyDTO,
  TimeRange,
  TransactionDTO,
  TransactionListResult,
} from './lib/api';
import { formatDigits } from './lib/currency';
import { getCurrentJalali } from './lib/jalali';
import { Language, translations } from './lib/i18n';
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

export default function App() {
  const currentJDate = getCurrentJalali();
  const [selectedRange, setSelectedRange] = useState<TimeRange>('month');
  const [selectedYear, setSelectedYear] = useState<number>(currentJDate.year);
  const [selectedMonth, setSelectedMonth] = useState<number>(currentJDate.month);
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

  const toggleLanguage = () => {
    setLang((prev) => (prev === 'en' ? 'fa' : 'en'));
  };

  // Modals & drawers state
  const [isQuickEntryOpen, setIsQuickEntryOpen] = useState<boolean>(false);
  const [isAddAccountOpen, setIsAddAccountOpen] = useState<boolean>(false);
  const [isAddDebtOpen, setIsAddDebtOpen] = useState<boolean>(false);
  const [isAddCategoryOpen, setIsAddCategoryOpen] = useState<boolean>(false);
  const [settleDebtTarget, setSettleDebtTarget] = useState<DebtDTO | null>(null);
  const [topupDebtTarget, setTopupDebtTarget] = useState<DebtDTO | null>(null);
  const [editTxTarget, setEditTxTarget] = useState<TransactionDTO | null>(null);
  const [drillCategoryId, setDrillCategoryId] = useState<string | null>(null);
  const [inspectTarget, setInspectTarget] = useState<{
    day: number;
    year: number;
    month: number;
  } | null>(null);

  // Data states
  const [accounts, setAccounts] = useState<AccountDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [transactions, setTransactions] = useState<TransactionDTO[]>([]);
  const [transactionsTotalCount, setTransactionsTotalCount] = useState<number | null>(null);
  const [loadingMoreTransactions, setLoadingMoreTransactions] = useState<boolean>(false);
  const [balanceSheet, setBalanceSheet] = useState<BalanceSheetDTO | null>(null);
  const [analyticsOverview, setAnalyticsOverview] = useState<AnalyticsOverviewDTO | null>(null);
  const [debts, setDebts] = useState<DebtDTO[]>([]);
  const [budgets, setBudgets] = useState<BudgetDTO[]>([]);
  const [budgetRunway, setBudgetRunway] = useState<BudgetRunwayDTO | null>(null);

  // Analytics states
  const [sankeyData, setSankeyData] = useState<SankeyDTO | null>(null);
  const [heatmapData, setHeatmapData] = useState<JalaliHeatmapDTO | null>(null);
  const [cumulativeBurnData, setCumulativeBurnData] = useState<CumulativeBurnDTO | null>(null);
  const [outliers, setOutliers] = useState<OutlierDTO[]>([]);
  const [categoryDonut, setCategoryDonut] = useState<CategoryDonutDTO | null>(null);

  // Alert Center states
  const [alerts, setAlerts] = useState<AlertItemDTO[]>([]);
  const [pendingAlertKeys, setPendingAlertKeys] = useState<Set<string>>(() => new Set());
  const [isMarkingAllAlerts, setIsMarkingAllAlerts] = useState<boolean>(false);
  const alertsRef = useRef<AlertItemDTO[]>([]);
  const pendingAlertKeysRef = useRef<Set<string>>(new Set());

  const alertsUnreadCount = useMemo(
    () => alerts.reduce((sum, item) => (item.state === 'UNREAD' ? sum + 1 : sum), 0),
    [alerts]
  );

  useEffect(() => {
    alertsRef.current = alerts;
  }, [alerts]);

  useEffect(() => {
    pendingAlertKeysRef.current = pendingAlertKeys;
  }, [pendingAlertKeys]);

  const [loading, setLoading] = useState<boolean>(false);
  const [hasLoadedOnce, setHasLoadedOnce] = useState<boolean>(false);
  const [failedSections, setFailedSections] = useState<DataSectionKey[]>([]);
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
      clearUnauthorized();
      showToast(translations[lang].authSessionExpired);
    };
    window.addEventListener('finflow:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('finflow:unauthorized', handleUnauthorized);
  }, [clearUnauthorized, lang, showToast]);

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

  // Fetch all core & analytics data only when authenticated and auth check settled
  const fetchData = useCallback(async () => {
    if (!isAuthenticated || isAuthChecking) {
      return;
    }
    setLoading(true);
    const queryYear = selectedRange === 'month' ? selectedYear : undefined;
    const queryMonth = selectedRange === 'month' ? selectedMonth : undefined;
    try {
      const [
        accsRes,
        catsRes,
        txsRes,
        sheetRes,
        overviewRes,
        debtsRes,
        budgetsRes,
        runwayRes,
        sankeyRes,
        heatmapRes,
        burnRes,
        outliersRes,
        donutRes,
        alertsRes,
      ] = await Promise.allSettled([
        api.getAccounts(),
        api.getCategories(),
        api.getTransactions({
          range: selectedRange,
          year: queryYear,
          month: queryMonth,
          limit: 100,
        }),
        api.getBalanceSheet(),
        api.getAnalyticsOverview(queryYear, queryMonth, selectedRange),
        api.getDebts(),
        api.getBudgets(selectedYear, selectedMonth),
        api.getBudgetRunway(selectedYear, selectedMonth),
        api.getSankey(queryYear, queryMonth, selectedRange),
        api.getJalaliHeatmap(queryYear, queryMonth, selectedRange),
        api.getCumulativeBurn(queryYear, queryMonth, selectedRange),
        api.getOutliers(queryYear, queryMonth, selectedRange),
        api.getCategoryDonut(queryYear, queryMonth, selectedRange),
        api.getAlerts(),
      ]);

      const nextFailed: DataSectionKey[] = [];

      if (accsRes.status === 'fulfilled') {
        setAccounts(accsRes.value);
      } else {
        nextFailed.push('accounts');
      }

      if (catsRes.status === 'fulfilled') {
        setCategories(catsRes.value);
      } else {
        nextFailed.push('categories');
      }

      if (txsRes.status === 'fulfilled') {
        const headerTotal =
          typeof (txsRes.value as TransactionListResult)?.totalCount === 'number'
            ? (txsRes.value as TransactionListResult).totalCount!
            : null;
        setTransactions(txsRes.value);
        setTransactionsTotalCount(headerTotal);
      } else {
        nextFailed.push('transactions');
      }

      if (sheetRes.status === 'fulfilled') {
        setBalanceSheet(sheetRes.value);
      } else {
        nextFailed.push('balanceSheet');
      }

      if (overviewRes.status === 'fulfilled') {
        setAnalyticsOverview(overviewRes.value);
      } else {
        nextFailed.push('analyticsOverview');
      }

      if (debtsRes.status === 'fulfilled') {
        setDebts(debtsRes.value);
      } else {
        nextFailed.push('debts');
      }

      if (budgetsRes.status === 'fulfilled') {
        setBudgets(budgetsRes.value);
      } else {
        nextFailed.push('budgets');
      }

      if (runwayRes.status === 'fulfilled') {
        setBudgetRunway(runwayRes.value);
      } else {
        nextFailed.push('budgetRunway');
      }

      if (sankeyRes.status === 'fulfilled') {
        setSankeyData(sankeyRes.value);
      } else {
        nextFailed.push('sankey');
      }

      if (heatmapRes.status === 'fulfilled') {
        setHeatmapData(heatmapRes.value);
      } else {
        nextFailed.push('heatmap');
      }

      if (burnRes.status === 'fulfilled') {
        setCumulativeBurnData(burnRes.value);
      } else {
        nextFailed.push('cumulativeBurn');
      }

      if (outliersRes.status === 'fulfilled') {
        setOutliers(outliersRes.value);
      } else {
        nextFailed.push('outliers');
      }

      if (donutRes.status === 'fulfilled') {
        setCategoryDonut(donutRes.value);
      } else {
        nextFailed.push('categoryDonut');
      }

      if (alertsRes.status === 'fulfilled' && alertsRes.value) {
        setAlerts(alertsRes.value.alerts);
      } else if (alertsRes.status === 'rejected') {
        nextFailed.push('alerts');
      }

      setFailedSections(nextFailed);
    } finally {
      setHasLoadedOnce(true);
      setLoading(false);
    }
  }, [isAuthenticated, isAuthChecking, selectedYear, selectedMonth, selectedRange]);

  useEffect(() => {
    if (isAuthenticated && !isAuthChecking) {
      fetchData();
    }
  }, [isAuthenticated, isAuthChecking, fetchData]);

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

  const handleLoadMoreTransactions = useCallback(async () => {
    if (!isAuthenticated || loadingMoreTransactions) return;
    setLoadingMoreTransactions(true);
    const queryYear = selectedRange === 'month' ? selectedYear : undefined;
    const queryMonth = selectedRange === 'month' ? selectedMonth : undefined;
    try {
      const nextTxs = await api.getTransactions({
        range: selectedRange,
        year: queryYear,
        month: queryMonth,
        offset: transactions.length,
        limit: 100,
      });
      const headerTotal =
        typeof (nextTxs as TransactionListResult)?.totalCount === 'number'
          ? (nextTxs as TransactionListResult).totalCount!
          : null;
      if (headerTotal !== null) {
        setTransactionsTotalCount(headerTotal);
      }
      setTransactions((prev) => {
        const existingIds = new Set(prev.map((item) => item.id));
        const uniqueNext = nextTxs.filter((item) => !existingIds.has(item.id));
        return [...prev, ...uniqueNext];
      });
    } catch (err) {
      console.error('Error loading more transactions:', err);
    } finally {
      setLoadingMoreTransactions(false);
    }
  }, [isAuthenticated, loadingMoreTransactions, selectedRange, selectedYear, selectedMonth, transactions.length]);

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
      fetchData();
    } catch (err: unknown) {
      setDeleteTxTargetId(null);
      showToast(
        err instanceof Error && err.message ? err.message : translations[lang].txDeletedError,
        'error'
      );
    } finally {
      setIsDeletingTx(false);
    }
  }, [deleteTxTargetId, fetchData, isDeletingTx, lang, showToast]);

  const handleMarkAlertRead = useCallback(
    async (alertKey: string) => {
      if (pendingAlertKeysRef.current.has(alertKey)) return;
      const prevItem = alertsRef.current.find((a) => a.alert_key === alertKey);
      if (!prevItem || prevItem.state === 'READ') return;

      setPendingAlertKeys((prev) => {
        const next = new Set(prev);
        next.add(alertKey);
        return next;
      });
      setAlerts((prev) =>
        prev.map((item) =>
          item.alert_key === alertKey ? { ...item, state: 'READ' as const } : item
        )
      );

      try {
        await api.setAlertState(alertKey, 'READ');
      } catch {
        setAlerts((prev) =>
          prev.map((item) =>
            item.alert_key === alertKey ? { ...item, state: prevItem.state } : item
          )
        );
        showToast(translations[lang].alertsUpdateError);
      } finally {
        setPendingAlertKeys((prev) => {
          const next = new Set(prev);
          next.delete(alertKey);
          return next;
        });
      }
    },
    [lang, showToast]
  );

  const handleDismissAlert = useCallback(
    async (alertKey: string) => {
      if (pendingAlertKeysRef.current.has(alertKey)) return;
      const prevIndex = alertsRef.current.findIndex((a) => a.alert_key === alertKey);
      if (prevIndex === -1) return;
      const prevItem = alertsRef.current[prevIndex];

      setPendingAlertKeys((prev) => {
        const next = new Set(prev);
        next.add(alertKey);
        return next;
      });
      setAlerts((prev) => prev.filter((item) => item.alert_key !== alertKey));

      try {
        await api.setAlertState(alertKey, 'DISMISSED');
      } catch {
        setAlerts((prev) => {
          if (prev.some((item) => item.alert_key === alertKey)) return prev;
          const next = [...prev];
          next.splice(Math.min(prevIndex, next.length), 0, prevItem);
          return next;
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
    [lang, showToast]
  );

  const handleMarkAllAlertsRead = useCallback(async () => {
    if (isMarkingAllAlerts || pendingAlertKeysRef.current.size > 0) return;
    const prevUnreadKeys = new Set(
      alertsRef.current.filter((item) => item.state === 'UNREAD').map((item) => item.alert_key)
    );
    if (prevUnreadKeys.size === 0) return;

    setIsMarkingAllAlerts(true);
    setAlerts((prev) => prev.map((item) => ({ ...item, state: 'READ' as const })));

    try {
      await api.markAllAlertsRead();
      showToast(translations[lang].alertsMarkedAllSuccess);
    } catch {
      setAlerts((prev) =>
        prev.map((item) =>
          prevUnreadKeys.has(item.alert_key) ? { ...item, state: 'UNREAD' as const } : item
        )
      );
      showToast(translations[lang].alertsUpdateError);
    } finally {
      setIsMarkingAllAlerts(false);
    }
  }, [isMarkingAllAlerts, lang, showToast]);

  const handleNavigateAlertTab = useCallback((tab: AlertTargetTab) => {
    setActiveTab(tab);
  }, []);

  const handleLogout = () => {
    setAccounts([]);
    setCategories([]);
    setTransactions([]);
    setTransactionsTotalCount(null);
    setBalanceSheet(null);
    setAnalyticsOverview(null);
    setDebts([]);
    setBudgets([]);
    setBudgetRunway(null);
    setSankeyData(null);
    setHeatmapData(null);
    setCumulativeBurnData(null);
    setOutliers([]);
    setCategoryDonut(null);
    setAlerts([]);
    setPendingAlertKeys(new Set());
    setIsMarkingAllAlerts(false);
    setEditTxTarget(null);
    setDeleteTxTargetId(null);
    setDrillCategoryId(null);
    setInspectTarget(null);
    setFailedSections([]);
    setHasLoadedOnce(false);
    logout();
  };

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
        <AuthModal isOpen={true} lang={lang} />
      </div>
    );
  }

  const resolvedTransactionsTotal =
    transactionsTotalCount ?? analyticsOverview?.transaction_count ?? transactions.length;
  const showInitialSkeleton = loading && !hasLoadedOnce;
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
        onRefresh={fetchData}
        onOpenQuickEntry={() => setIsQuickEntryOpen(true)}
        onOpenAddCategory={() => setIsAddCategoryOpen(true)}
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
              onClick={() => fetchData()}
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
                transactions={transactions}
                totalCount={resolvedTransactionsTotal}
                loadingMore={loadingMoreTransactions}
                onLoadMore={handleLoadMoreTransactions}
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
                  fetchData();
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
              fetchData();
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
              fetchData();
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
              fetchData();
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
              fetchData();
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
              fetchData();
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
              fetchData();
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
              fetchData();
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
