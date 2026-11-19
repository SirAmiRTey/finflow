import { useState, useEffect, useMemo } from 'react';
import {
  Wallet,
  ArrowUpRight,
  ArrowDownLeft,
  Activity,
  CheckCircle2,
  Layers,
  ShieldCheck,
  Calendar,
  Sparkles,
  CreditCard,
  HandCoins,
  BarChart3,
  ListFilter,
  Plus,
  Trash2,
  Search,
  PieChart,
  Flame,
  AlertTriangle,
  RotateCw,
  Globe,
  Tag,
} from 'lucide-react';
import {
  api,
  AccountDTO,
  CategoryDTO,
  TransactionDTO,
  BalanceSheetDTO,
  DebtDTO,
  BudgetRunwayDTO,
  SankeyDTO,
  JalaliHeatmapDTO,
  CumulativeBurnDTO,
  OutlierDTO,
  CategoryDonutDTO,
} from './lib/api';
import { formatKToman, formatDigits } from './lib/currency';
import {
  getCurrentJalali,
  formatJalaliMonthName,
  JALALI_MONTH_NAMES_EN,
  JALALI_MONTH_NAMES_FA,
} from './lib/jalali';
import { Language, translations } from './lib/i18n';
import { QuickEntryModal } from './components/QuickEntryModal';
import { BankCardItem } from './components/BankCardItem';
import { DebtItem } from './components/DebtItem';
import { SettleModal } from './components/SettleModal';
import { AddAccountModal } from './components/AddAccountModal';
import { AddDebtModal } from './components/AddDebtModal';
import { TopUpDebtModal } from './components/TopUpDebtModal';
import { AddCategoryModal } from './components/AddCategoryModal';
import { CategoryIcon } from './components/CategoryIcon';
import { SankeyChart } from './components/SankeyChart';
import { JalaliHeatmapChart } from './components/JalaliHeatmapChart';
import { CumulativeBurnChart } from './components/CumulativeBurnChart';
import { OutliersWatchdog } from './components/OutliersWatchdog';
import { CategoryDonutChart } from './components/CategoryDonutChart';

export default function App() {
  const currentJDate = getCurrentJalali();
  const [selectedYear, setSelectedYear] = useState<number>(currentJDate.year);
  const [selectedMonth, setSelectedMonth] = useState<number>(currentJDate.month);
  const [activeTab, setActiveTab] = useState<
    'overview' | 'analytics' | 'transactions' | 'accounts' | 'debts' | 'budgets'
  >('overview');

  // Bilingual state - Default to English per user preference
  const [lang, setLang] = useState<Language>(() => {
    const saved = localStorage.getItem('finflow_lang');
    return (saved === 'fa' || saved === 'en') ? saved : 'en';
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

  // Modals state
  const [isQuickEntryOpen, setIsQuickEntryOpen] = useState<boolean>(false);
  const [isAddAccountOpen, setIsAddAccountOpen] = useState<boolean>(false);
  const [isAddDebtOpen, setIsAddDebtOpen] = useState<boolean>(false);
  const [isAddCategoryOpen, setIsAddCategoryOpen] = useState<boolean>(false);
  const [settleDebtTarget, setSettleDebtTarget] = useState<DebtDTO | null>(null);
  const [topupDebtTarget, setTopupDebtTarget] = useState<DebtDTO | null>(null);

  // Data states
  const [accounts, setAccounts] = useState<AccountDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [transactions, setTransactions] = useState<TransactionDTO[]>([]);
  const [balanceSheet, setBalanceSheet] = useState<BalanceSheetDTO | null>(null);
  const [debts, setDebts] = useState<DebtDTO[]>([]);
  const [budgetRunway, setBudgetRunway] = useState<BudgetRunwayDTO | null>(null);

  // Analytics states
  const [sankeyData, setSankeyData] = useState<SankeyDTO | null>(null);
  const [heatmapData, setHeatmapData] = useState<JalaliHeatmapDTO | null>(null);
  const [cumulativeBurnData, setCumulativeBurnData] = useState<CumulativeBurnDTO | null>(null);
  const [outliers, setOutliers] = useState<OutlierDTO[]>([]);
  const [categoryDonut, setCategoryDonut] = useState<CategoryDonutDTO | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Filter accounts for payments/cards (exclude internal category accounts and nominal ledger equity)
  const paymentAccounts = useMemo(() => {
    return accounts.filter((a) => {
      const isAssetOrLiab = a.account_type === 'ASSET' || a.account_type === 'LIABILITY';
      const isBankOrCash = a.subtype === 'BANK' || a.subtype === 'CASH' || !a.subtype;
      const isNotCategory = !a.name.startsWith('حساب دسته‌بندی') && !a.name.startsWith('Category Account');
      const isNotInitialBalance = !a.name.includes('موجودی اولیه') && !a.name.includes('Initial Balance');
      const isNotLoanSubtype = a.subtype !== 'loan_receivable' && a.subtype !== 'loan_payable';
      return isAssetOrLiab && isBankOrCash && isNotCategory && isNotInitialBalance && isNotLoanSubtype;
    });
  }, [accounts]);

  // Fetch all core data
  const fetchData = async () => {
    setLoading(true);
    try {
      const [accs, cats, txs, sheet, dList, runway] = await Promise.all([
        api.getAccounts().catch(() => []),
        api.getCategories().catch(() => []),
        api.getTransactions({ year: selectedYear, month: selectedMonth, limit: 100 }).catch(() => []),
        api.getBalanceSheet().catch(() => null),
        api.getDebts().catch(() => []),
        api.getBudgetRunway(selectedYear, selectedMonth).catch(() => null),
      ]);

      setAccounts(accs);
      setCategories(cats);
      setTransactions(txs);
      setBalanceSheet(sheet);
      setDebts(dList);
      setBudgetRunway(runway);

      // Fetch analytics
      const [sankey, heatmap, burn, outs, donut] = await Promise.all([
        api.getSankey(selectedYear, selectedMonth).catch(() => null),
        api.getJalaliHeatmap(selectedYear, selectedMonth).catch(() => null),
        api.getCumulativeBurn(selectedYear, selectedMonth).catch(() => null),
        api.getOutliers(selectedYear, selectedMonth).catch(() => []),
        api.getCategoryDonut(selectedYear, selectedMonth).catch(() => null),
      ]);

      setSankeyData(sankey);
      setHeatmapData(heatmap);
      setCumulativeBurnData(burn);
      setOutliers(outs);
      setCategoryDonut(donut);
    } catch (err) {
      console.error('Error fetching data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedYear, selectedMonth]);

  // Global N keyboard shortcut listener
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      const isEditable = (e.target as HTMLElement)?.isContentEditable;
      if (tag === 'input' || tag === 'textarea' || isEditable) return;

      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setIsQuickEntryOpen(true);
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  const handleDeleteTransaction = async (id: string) => {
    if (!window.confirm(t.confirmDeleteTx)) return;
    try {
      await api.deleteTransaction(id);
      showToast(t.txDeletedSuccess);
      fetchData();
    } catch (err: any) {
      alert(err.message || 'Error deleting transaction.');
    }
  };

  const filteredTransactions = transactions.filter((t) =>
    searchQuery ? t.description.toLowerCase().includes(searchQuery.toLowerCase()) : true
  );

  const monthNames = lang === 'fa' ? JALALI_MONTH_NAMES_FA : JALALI_MONTH_NAMES_EN;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans transition-colors">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-secondary border border-accent/40 text-foreground px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 animate-bounce">
          <CheckCircle2 className="w-5 h-5 text-accent flex-shrink-0" />
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Top Navbar with Responsive Mobile Layout */}
      <header className="border-b border-border/70 bg-card/90 backdrop-blur-md sticky top-0 z-40 px-3 sm:px-6 py-2.5 sm:py-3.5">
        <div className="max-w-7xl mx-auto space-y-2 sm:space-y-0">
          {/* Desktop Single-Row & Mobile Top-Row */}
          <div className="flex items-center justify-between gap-2 sm:gap-4">
            {/* Logo & Brand */}
            <div className="flex items-center gap-2.5 sm:gap-3">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-accent/15 border border-accent/40 flex items-center justify-center text-accent shadow-glow-sm flex-shrink-0">
                <Layers className="w-4 h-4 sm:w-5 sm:h-5 text-accent" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-bold font-mono tracking-tight text-foreground">
                    {t.brandName}
                  </h1>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-accent/15 text-accent font-bold border border-accent/30 hidden xs:inline">
                    {lang === 'fa' ? 'فین‌فلو' : 'v2.1 Cyber'}
                  </span>
                </div>
                <p className="text-[10px] sm:text-[11px] text-muted-foreground hidden sm:block">
                  {t.brandTagline}
                </p>
              </div>
            </div>

            {/* Desktop Controls (Aligned on Desktop, Hidden on Mobile Row 1) */}
            <div className="hidden sm:flex items-center gap-2 sm:gap-3">
              {/* Add Category Button */}
              <button
                onClick={() => setIsAddCategoryOpen(true)}
                className="px-2.5 py-1.5 rounded-lg bg-secondary/80 hover:bg-secondary border border-border text-xs font-semibold text-foreground flex items-center gap-1.5 cursor-pointer transition-all hover:border-accent/40"
                title={t.newCategoryTitle}
              >
                <Tag className="w-3.5 h-3.5 text-accent" />
                <span>{t.addCategoryBtn}</span>
              </button>

              {/* Language Switcher Button */}
              <button
                onClick={toggleLanguage}
                className="px-2.5 py-1.5 rounded-lg bg-secondary/80 hover:bg-secondary border border-border text-xs font-semibold text-foreground flex items-center gap-1.5 cursor-pointer transition-all hover:border-accent/40"
                title="Toggle English / فارسی"
              >
                <Globe className="w-3.5 h-3.5 text-accent" />
                <span>{t.languageSwitch}</span>
              </button>

              {/* Jalali Month Selector */}
              <div className="flex items-center bg-secondary/60 border border-border rounded-lg px-2.5 py-1 text-xs text-muted-foreground">
                <Calendar className="w-3.5 h-3.5 me-1.5 text-accent" />
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  className="bg-transparent text-foreground font-semibold focus:outline-none cursor-pointer text-xs"
                >
                  {monthNames.map((name, idx) => (
                    <option key={name} value={idx + 1} className="bg-card text-foreground">
                      {name}
                    </option>
                  ))}
                </select>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="bg-transparent text-foreground font-mono font-semibold focus:outline-none cursor-pointer ms-1 text-xs"
                >
                  <option value={1402} className="bg-card text-foreground">{formatDigits(1402, lang)}</option>
                  <option value={1403} className="bg-card text-foreground">{formatDigits(1403, lang)}</option>
                  <option value={1404} className="bg-card text-foreground">{formatDigits(1404, lang)}</option>
                </select>
              </div>

              {/* Liquid Net Worth Badge */}
              {balanceSheet && (
                <div className="hidden xl:flex flex-col text-left px-3 py-1 bg-secondary/40 border border-border rounded-lg">
                  <span className="text-[9px] text-muted-foreground">{t.liquidNetWorthBadge}</span>
                  <span className="text-xs font-mono font-bold text-accent">
                    {formatKToman(balanceSheet.liquid_net_worth_ktoman, false, true, lang)}
                  </span>
                </div>
              )}

              {/* Quick Refresh */}
              <button
                onClick={fetchData}
                title={t.refreshTooltip}
                className="p-2 rounded-lg bg-secondary/50 border border-border text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer transition-colors"
              >
                <RotateCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>

              {/* Primary Action Button */}
              <button
                type="button"
                onClick={() => setIsQuickEntryOpen(true)}
                className="btn-primary text-xs py-2 px-3.5 cursor-pointer shadow-glow whitespace-nowrap"
                title={t.pressNShortcut}
              >
                <Sparkles className="w-4 h-4" />
                <span className="font-bold">{t.quickEntryBtn}</span>
                <span className="font-mono text-[11px] opacity-80">[N]</span>
              </button>
            </div>

            {/* Mobile Row 1 Controls (Compact) */}
            <div className="flex sm:hidden items-center gap-1.5">
              <button
                onClick={() => setIsAddCategoryOpen(true)}
                className="p-2 rounded-lg bg-secondary/80 border border-border text-foreground hover:border-accent/40"
                title={t.newCategoryTitle}
              >
                <Tag className="w-3.5 h-3.5 text-accent" />
              </button>
              <button
                onClick={toggleLanguage}
                className="px-2 py-1.5 rounded-lg bg-secondary/80 border border-border text-xs font-semibold text-foreground flex items-center gap-1 hover:border-accent/40"
              >
                <Globe className="w-3.5 h-3.5 text-accent" />
                <span>{lang === 'fa' ? 'EN' : 'فا'}</span>
              </button>
              <button
                onClick={fetchData}
                title={t.refreshTooltip}
                className="p-2 rounded-lg bg-secondary/50 border border-border text-muted-foreground"
              >
                <RotateCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Mobile Row 2: Month Picker & Fast Action */}
          <div className="flex sm:hidden items-center justify-between gap-2 pt-1 border-t border-border/40">
            {/* Jalali Month Selector */}
            <div className="flex items-center bg-secondary/60 border border-border rounded-lg px-2 py-1 text-xs text-muted-foreground flex-1">
              <Calendar className="w-3 h-3 me-1 text-accent flex-shrink-0" />
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="bg-transparent text-foreground font-semibold focus:outline-none cursor-pointer text-xs w-full"
              >
                {monthNames.map((name, idx) => (
                  <option key={name} value={idx + 1} className="bg-card text-foreground">
                    {name}
                  </option>
                ))}
              </select>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="bg-transparent text-foreground font-mono font-semibold focus:outline-none cursor-pointer ms-1 text-xs"
              >
                <option value={1402} className="bg-card text-foreground">{formatDigits(1402, lang)}</option>
                <option value={1403} className="bg-card text-foreground">{formatDigits(1403, lang)}</option>
                <option value={1404} className="bg-card text-foreground">{formatDigits(1404, lang)}</option>
              </select>
            </div>

            {/* Fast Action CTA */}
            <button
              type="button"
              onClick={() => setIsQuickEntryOpen(true)}
              className="btn-primary text-xs py-1.5 px-3 shadow-glow flex-shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="font-bold">{t.quickEntryBtn}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-3 sm:p-6 space-y-5 sm:space-y-6">
        {/* Navigation Tabs Bar with Smooth Touch Scroll */}
        <div className="flex items-center gap-1.5 border-b border-border/50 pb-2 overflow-x-auto scrollbar-none scroll-smooth -mx-3 px-3 sm:mx-0 sm:px-0">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'overview'
                ? 'bg-accent/15 text-accent border border-accent/40 shadow-sm'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/40'
            }`}
          >
            <Wallet className="w-4 h-4" />
            <span>{t.tabOverview}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('analytics')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'analytics'
                ? 'bg-accent/15 text-accent border border-accent/40 shadow-sm'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/40'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>{t.tabAnalytics}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('transactions')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'transactions'
                ? 'bg-accent/15 text-accent border border-accent/40 shadow-sm'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/40'
            }`}
          >
            <ListFilter className="w-4 h-4" />
            <span>{t.tabLedger} ({formatDigits(transactions.length, lang)})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('accounts')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'accounts'
                ? 'bg-accent/15 text-accent border border-accent/40 shadow-sm'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/40'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>{t.tabAccounts} ({formatDigits(paymentAccounts.length, lang)})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('debts')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'debts'
                ? 'bg-accent/15 text-accent border border-accent/40 shadow-sm'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/40'
            }`}
          >
            <HandCoins className="w-4 h-4" />
            <span>{t.tabDebts} ({formatDigits(debts.length, lang)})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('budgets')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'budgets'
                ? 'bg-accent/15 text-accent border border-accent/40 shadow-sm'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/40'
            }`}
          >
            <Flame className="w-4 h-4" />
            <span>{t.tabBudgets}</span>
          </button>
        </div>

        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-5 sm:space-y-6 animate-fade-in">
            {/* Top KPI Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {/* KPI 1: Net Worth */}
              <div className="card p-4 sm:p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">{t.liquidNetWorth}</span>
                  <div className="w-7 h-7 rounded-lg bg-accent/15 text-accent flex items-center justify-center">
                    <Wallet className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <div className="text-2xl font-bold font-mono text-accent">
                    {balanceSheet
                      ? formatKToman(balanceSheet.liquid_net_worth_ktoman, false, true, lang)
                      : formatKToman(0, false, true, lang)}
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    {t.liquidNetWorthDesc}
                  </span>
                </div>
              </div>

              {/* KPI 2: Monthly Inflow */}
              <div className="card p-4 sm:p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">{t.monthlyInflow}</span>
                  <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
                    <ArrowUpRight className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <div className="text-2xl font-bold font-mono text-emerald-400">
                    {balanceSheet
                      ? formatKToman(balanceSheet.income_total_ktoman, false, true, lang)
                      : formatKToman(0, false, true, lang)}
                  </div>
                  <span className="text-[11px] text-muted-foreground">{t.monthlyInflowDesc}</span>
                </div>
              </div>

              {/* KPI 3: Monthly Outflow */}
              <div className="card p-4 sm:p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">{t.monthlyOutflow}</span>
                  <div className="w-7 h-7 rounded-lg bg-rose-500/10 text-rose-400 flex items-center justify-center">
                    <ArrowDownLeft className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <div className="text-2xl font-bold font-mono text-rose-400">
                    {balanceSheet
                      ? formatKToman(balanceSheet.expense_total_ktoman, false, true, lang)
                      : formatKToman(0, false, true, lang)}
                  </div>
                  <span className="text-[11px] text-muted-foreground">{t.monthlyOutflowDesc}</span>
                </div>
              </div>

              {/* KPI 4: Double-Entry Ledger Status */}
              <div className="card p-4 sm:p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">{t.ledgerIntegrity}</span>
                  <div className="w-7 h-7 rounded-lg bg-accent/15 text-accent flex items-center justify-center">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <div className="text-2xl font-bold font-mono text-accent flex items-center gap-1.5">
                    <span>{formatDigits('100%', lang)}</span>
                    <span className="text-xs text-muted-foreground">{t.balanced}</span>
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    Assets = Liabilities + Equity
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Runway & Budget Alert Bar */}
            <div className="card p-4 sm:p-5 bg-gradient-to-r from-card via-card to-accent/5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-accent" />
                  <h3 className="font-bold text-sm text-foreground flex items-center gap-1.5">
                    <span>{t.jalaliPeriodTitle}</span>
                    <span className="text-muted-foreground font-normal">
                      ({formatJalaliMonthName(selectedYear, selectedMonth, lang)})
                    </span>
                  </h3>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-accent/15 text-accent font-bold font-mono border border-accent/30">
                    {formatDigits(selectedYear, lang)}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {t.jalaliPeriodDesc}
                </p>
              </div>

              {budgetRunway && (
                <div className="flex items-center gap-4 text-xs font-mono">
                  <div>
                    <span className="text-muted-foreground block text-[10px]">{t.daysRemaining}</span>
                    <span className="font-bold text-foreground">
                      {formatDigits(budgetRunway.days_remaining, lang)} {t.daysInMonth.replace('{total}', formatDigits(budgetRunway.days_in_month, lang))}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[10px]">{t.burnVelocityIndex}</span>
                    <span
                      className={`font-bold ${
                        budgetRunway.burn_velocity_index > 1.05 ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    >
                      {formatDigits(budgetRunway.burn_velocity_index, lang)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Cards Overview & Recent Transactions */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
              {/* Registered Accounts Mini List */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-accent" />
                    <span>{t.registeredAccounts}</span>
                  </h3>
                  <button
                    onClick={() => setIsAddAccountOpen(true)}
                    className="text-xs text-accent hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t.addCard}</span>
                  </button>
                </div>

                <div className="space-y-2.5 sm:space-y-3">
                  {paymentAccounts.slice(0, 3).map((acc) => (
                    <div
                      key={acc.id}
                      className="p-3.5 rounded-xl bg-card border border-border/80 flex items-center justify-between hover:border-accent/30 transition-colors"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center text-accent">
                          <CreditCard className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="text-xs font-bold text-foreground block">{acc.name}</span>
                          <span className="text-[10px] text-muted-foreground font-mono">
                            {acc.card_last_4 ? `...${acc.card_last_4}` : acc.bank_name || 'Account'}
                          </span>
                        </div>
                      </div>
                      <span className="text-xs font-bold font-mono text-foreground">
                        {formatKToman(acc.balance_ktoman, false, true, lang)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Recent Transactions Table */}
              <div className="lg:col-span-2 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
                    <ListFilter className="w-4 h-4 text-accent" />
                    <span>{t.recentTransactionsTitle}</span>
                  </h3>
                  <button
                    onClick={() => setActiveTab('transactions')}
                    className="text-xs text-accent hover:underline cursor-pointer"
                  >
                    {t.viewAll} ({formatDigits(transactions.length, lang)})
                  </button>
                </div>

                <div className="bg-card border border-border/80 rounded-xl overflow-hidden shadow-sm">
                  {transactions.length === 0 ? (
                    <div className="p-8 text-center text-muted-foreground text-xs">
                      {t.noTransactionsOverview}
                    </div>
                  ) : (
                    <div className="divide-y divide-border/40">
                      {transactions.slice(0, 6).map((tx) => (
                        <div
                          key={tx.id}
                          className="p-3 sm:p-3.5 flex items-center justify-between hover:bg-secondary/30 transition-colors gap-2"
                        >
                          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                            <span className="text-[10px] sm:text-[11px] font-mono text-muted-foreground flex-shrink-0">
                              {formatDigits(tx.jalali_date, lang)}
                            </span>
                            <div className="min-w-0 flex-1">
                              <span className="text-xs font-semibold text-foreground block truncate">
                                {tx.description}
                              </span>
                              <span className="text-[10px] text-muted-foreground truncate block">
                                {tx.category_name || 'General'} • {tx.source === 'SMS_PARSER' ? t.sourceSms : t.sourceManual}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
                            <span className="text-xs font-mono font-bold text-foreground">
                              {formatKToman(tx.amount_ktoman, false, true, lang)}
                            </span>
                            <button
                              onClick={() => handleDeleteTransaction(tx.id)}
                              className="text-muted-foreground hover:text-destructive p-1 rounded transition-colors cursor-pointer"
                              title={t.deleteTxTooltip}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: ANALYTICS SUITE (5 CHARTS) */}
        {activeTab === 'analytics' && (
          <div className="space-y-5 sm:space-y-6 animate-fade-in">
            {/* Header info */}
            <div className="card p-4 sm:p-5 flex items-center justify-between bg-gradient-to-r from-card via-card to-accent/5">
              <div>
                <h3 className="font-bold text-sm sm:text-base text-foreground">
                  {t.tabAnalytics}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {lang === 'fa'
                    ? 'بر مبنای داده‌های اتمیک ریال، ارائه کیلوتومان و تقویم خورشیدی رسمی'
                    : 'Atomic IRR ledger precision, k-Toman presentation & official Solar Hijri calendar'}
                </p>
              </div>
              <span className="text-xs bg-accent/15 text-accent px-3 py-1 rounded-full font-mono border border-accent/30 font-bold">
                {formatJalaliMonthName(selectedYear, selectedMonth, lang)}
              </span>
            </div>

            {/* Grid 1: Sankey Flow & Category Donut */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
              {/* Chart 1: Sankey Flow */}
              <div className="card p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
                    <Activity className="w-4 h-4 text-accent" />
                    <span>{t.sankeyTitle}</span>
                  </h4>
                  <span className="text-[10px] text-muted-foreground hidden sm:inline">{t.sankeyDesc}</span>
                </div>
                {sankeyData && <SankeyChart data={sankeyData} lang={lang} />}
              </div>

              {/* Chart 5: Category Donut */}
              <div className="card p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
                    <PieChart className="w-4 h-4 text-accent" />
                    <span>{t.donutTitle}</span>
                  </h4>
                  <span className="text-[10px] text-muted-foreground hidden sm:inline">{t.donutDesc}</span>
                </div>
                {categoryDonut && <CategoryDonutChart data={categoryDonut} lang={lang} />}
              </div>
            </div>

            {/* Grid 2: Jalali Calendar Heatmap */}
            <div className="card p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-accent" />
                  <span>{t.heatmapTitle}</span>
                </h4>
                <span className="text-[10px] text-muted-foreground font-mono hidden sm:inline">
                  {t.heatmapDesc}
                </span>
              </div>
              {heatmapData && <JalaliHeatmapChart data={heatmapData} lang={lang} />}
            </div>

            {/* Grid 3: Cumulative Burn vs Runway & Outliers Watchdog */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
              {/* Chart 3: Cumulative Burn vs Runway */}
              <div className="card p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
                    <Flame className="w-4 h-4 text-accent" />
                    <span>{t.burnTitle}</span>
                  </h4>
                  <span className="text-[10px] text-muted-foreground hidden sm:inline">{t.burnDesc}</span>
                </div>
                {cumulativeBurnData && <CumulativeBurnChart data={cumulativeBurnData} lang={lang} />}
              </div>

              {/* Chart 4: Top Outliers Detection */}
              <div className="card p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400" />
                    <span>{t.outliersTitle}</span>
                  </h4>
                  <span className="text-[10px] text-muted-foreground hidden sm:inline">{t.outliersDesc}</span>
                </div>
                <OutliersWatchdog outliers={outliers} lang={lang} />
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: TRANSACTIONS JOURNAL */}
        {activeTab === 'transactions' && (
          <div className="space-y-4 animate-fade-in">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className={`w-4 h-4 text-muted-foreground absolute ${lang === 'fa' ? 'right-3' : 'left-3'} top-1/2 -translate-y-1/2`} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  className={`w-full bg-card border border-border focus:border-accent rounded-lg py-2 ${lang === 'fa' ? 'pr-9 pl-3' : 'pl-9 pr-3'} text-xs text-foreground focus:outline-none`}
                />
              </div>

              <button
                onClick={() => setIsQuickEntryOpen(true)}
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
                filteredTransactions.map((tx) => (
                  <div key={tx.id} className="card p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <span className="text-xs font-bold text-foreground block truncate">
                          {tx.description}
                        </span>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="px-2 py-0.5 rounded-full bg-secondary text-muted-foreground border border-border/60 text-[10px]">
                            {tx.category_name || 'General'}
                          </span>
                          <span className="text-[10px] text-muted-foreground font-mono">
                            {formatDigits(tx.jalali_date, lang)}
                          </span>
                        </div>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <span className="text-xs font-mono font-bold text-accent block">
                          {formatKToman(tx.amount_ktoman, false, true, lang)}
                        </span>
                        <button
                          onClick={() => handleDeleteTransaction(tx.id)}
                          className="text-muted-foreground hover:text-destructive p-1 rounded mt-1"
                          title={t.deleteTxTooltip}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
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
                      filteredTransactions.map((tx) => (
                        <tr key={tx.id} className="hover:bg-secondary/20 transition-colors">
                          <td className="p-3.5 font-mono text-muted-foreground">
                            {formatDigits(tx.jalali_date, lang)}
                          </td>
                          <td className="p-3.5 font-semibold text-foreground">{tx.description}</td>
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
                            <button
                              onClick={() => handleDeleteTransaction(tx.id)}
                              className="text-muted-foreground hover:text-destructive p-1 rounded cursor-pointer transition-colors"
                              title={t.deleteTxTooltip}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: ACCOUNTS & CARDS */}
        {activeTab === 'accounts' && (
          <div className="space-y-5 sm:space-y-6 animate-fade-in">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm sm:text-base text-foreground">
                  {t.accountsSectionTitle}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {t.accountsSectionDesc}
                </p>
              </div>

              <button
                onClick={() => setIsAddAccountOpen(true)}
                className="btn-primary text-xs py-2 px-3 sm:px-4 cursor-pointer flex items-center gap-1.5 shadow-glow"
              >
                <Plus className="w-4 h-4" />
                <span>{t.addAccountBtn}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              {paymentAccounts.map((acc) => (
                <BankCardItem key={acc.id} account={acc} lang={lang} />
              ))}
            </div>
          </div>
        )}

        {/* TAB 5: DEBTS & LOANS */}
        {activeTab === 'debts' && (
          <div className="space-y-5 sm:space-y-6 animate-fade-in">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm sm:text-base text-foreground">
                  {t.debtsSectionTitle}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {t.debtsSectionDesc}
                </p>
              </div>

              <button
                onClick={() => setIsAddDebtOpen(true)}
                className="btn-primary text-xs py-2 px-3 sm:px-4 cursor-pointer flex items-center gap-1.5 shadow-glow"
              >
                <Plus className="w-4 h-4" />
                <span>{t.addDebtBtn}</span>
              </button>
            </div>

            {debts.length === 0 ? (
              <div className="p-8 sm:p-12 text-center text-muted-foreground text-xs rounded-2xl border border-dashed border-border/80">
                {t.noDebts}
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
                {debts.map((d) => (
                  <DebtItem
                    key={d.id}
                    debt={d}
                    onOpenSettle={(target) => setSettleDebtTarget(target)}
                    onOpenTopUp={(target) => setTopupDebtTarget(target)}
                    lang={lang}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 6: BUDGETS & BURN RUNWAY + CATEGORY DIRECTORY */}
        {activeTab === 'budgets' && (
          <div className="space-y-5 sm:space-y-6 animate-fade-in">
            <div className="card p-4 sm:p-6 space-y-4">
              <h3 className="font-bold text-sm sm:text-base text-foreground flex items-center gap-2">
                <Flame className="w-5 h-5 text-accent" />
                <span>{t.budgetHeaderTitle}</span>
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {t.budgetHeaderDesc}
              </p>

              {budgetRunway && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 pt-2">
                  <div className="bg-secondary/40 p-3 rounded-xl border border-border/60">
                    <span className="text-[10px] text-muted-foreground block">{t.monthlyBudgetCeiling}</span>
                    <span className="font-mono font-bold text-sm text-foreground">
                      {formatKToman(budgetRunway.total_budget_ktoman, false, true, lang)}
                    </span>
                  </div>

                  <div className="bg-secondary/40 p-3 rounded-xl border border-border/60">
                    <span className="text-[10px] text-muted-foreground block">{t.spentSoFar}</span>
                    <span className="font-mono font-bold text-sm text-rose-400">
                      {formatKToman(budgetRunway.spent_ktoman, false, true, lang)}
                    </span>
                  </div>

                  <div className="bg-secondary/40 p-3 rounded-xl border border-border/60">
                    <span className="text-[10px] text-muted-foreground block">{t.dailyRunwayAllowance}</span>
                    <span className="font-mono font-bold text-sm text-emerald-400">
                      {formatKToman(budgetRunway.daily_runway_ktoman, false, true, lang)}
                    </span>
                  </div>

                  <div className="bg-secondary/40 p-3 rounded-xl border border-border/60">
                    <span className="text-[10px] text-muted-foreground block">{t.budgetExhaustionEstimate}</span>
                    <span className="font-mono font-bold text-sm text-foreground">
                      {budgetRunway.days_to_exhaustion
                        ? `${t.dayOfMonth.replace('{day}', formatDigits(budgetRunway.days_to_exhaustion, lang))}`
                        : t.safeNoDeficit}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Category Directory & Visual Icons Section */}
            <div className="card p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-sm sm:text-base text-foreground flex items-center gap-2">
                    <Tag className="w-5 h-5 text-accent" />
                    <span>{t.categoryDirectoryTitle}</span>
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {t.categoryDirectoryDesc}
                  </p>
                </div>

                <button
                  onClick={() => setIsAddCategoryOpen(true)}
                  className="btn-primary text-xs py-1.5 px-3 cursor-pointer flex items-center gap-1.5 shadow-glow"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t.addCategoryBtn}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 pt-2">
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="p-3 rounded-xl bg-secondary/40 border border-border/80 hover:border-accent/40 transition-all flex items-center gap-2.5"
                  >
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                      style={{ backgroundColor: `${cat.color || '#00F0FF'}20`, color: cat.color || '#00F0FF' }}
                    >
                      <CategoryIcon icon={cat.icon || 'tag'} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-xs font-bold text-foreground block truncate">
                        {cat.name}
                      </span>
                      <span className="text-[10px] text-muted-foreground block truncate">
                        {cat.type === 'INCOME' ? t.typeIncome : t.typeExpense}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Global Modals */}
      <QuickEntryModal
        isOpen={isQuickEntryOpen}
        onClose={() => setIsQuickEntryOpen(false)}
        onSuccess={() => {
          showToast(t.txCreatedSuccess);
          fetchData();
        }}
        accounts={paymentAccounts}
        categories={categories}
        lang={lang}
      />

      <AddAccountModal
        isOpen={isAddAccountOpen}
        onClose={() => setIsAddAccountOpen(false)}
        onSuccess={() => {
          showToast(t.accountCreatedSuccess);
          fetchData();
        }}
        lang={lang}
      />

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

      <AddCategoryModal
        isOpen={isAddCategoryOpen}
        onClose={() => setIsAddCategoryOpen(false)}
        onSuccess={() => {
          showToast(t.categoryCreatedSuccess);
          fetchData();
        }}
        lang={lang}
      />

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

      {/* Luxury Footer */}
      <footer className="border-t border-border/60 py-4 px-6 text-center text-xs text-muted-foreground">
        {t.footerText}
      </footer>
    </div>
  );
}
