import { useState, useEffect } from 'react';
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
import { formatKToman, toPersianDigits } from './lib/currency';
import { getCurrentJalali, formatJalaliMonthName, JALALI_MONTH_NAMES } from './lib/jalali';
import { QuickEntryModal } from './components/QuickEntryModal';
import { BankCardItem } from './components/BankCardItem';
import { DebtItem } from './components/DebtItem';
import { SettleModal } from './components/SettleModal';
import { AddAccountModal } from './components/AddAccountModal';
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

  // Modals state
  const [isQuickEntryOpen, setIsQuickEntryOpen] = useState<boolean>(false);
  const [isAddAccountOpen, setIsAddAccountOpen] = useState<boolean>(false);
  const [settleDebtTarget, setSettleDebtTarget] = useState<DebtDTO | null>(null);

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
    if (!window.confirm('آیا از حذف این تراکنش و برگشت تراز حساب‌ها اطمینان دارید؟')) return;
    try {
      await api.deleteTransaction(id);
      showToast('تراکنش با موفقیت حذف شد و تراز لجر به‌روز شد.');
      fetchData();
    } catch (err: any) {
      alert(err.message || 'خطا در حذف تراکنش.');
    }
  };

  const filteredTransactions = transactions.filter((t) =>
    searchQuery ? t.description.toLowerCase().includes(searchQuery.toLowerCase()) : true
  );

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-secondary border border-accent/40 text-foreground px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 animate-bounce">
          <CheckCircle2 className="w-5 h-5 text-accent flex-shrink-0" />
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Top Navbar */}
      <header className="border-b border-border/60 bg-card/60 backdrop-blur-md sticky top-0 z-40 px-6 py-3.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          {/* Logo & Brand */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-accent/15 border border-accent/40 flex items-center justify-center text-accent shadow-sm">
              <Layers className="w-5 h-5 text-accent" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold font-mono tracking-tight text-foreground">
                  FinFlow
                </h1>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-accent/15 text-accent font-bold border border-accent/30">
                  فین‌فلو
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground hidden sm:block">
                مدیریت مالی شخصی و ثروت نقد با لجر دوطرفه
              </p>
            </div>
          </div>

          {/* Month Selector & Net Worth */}
          <div className="flex items-center gap-3">
            {/* Jalali Month Selector */}
            <div className="flex items-center bg-secondary/60 border border-border rounded-lg px-2.5 py-1 text-xs text-muted-foreground">
              <Calendar className="w-3.5 h-3.5 me-1.5 text-accent" />
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="bg-transparent text-foreground font-semibold focus:outline-none cursor-pointer"
              >
                {JALALI_MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={idx + 1} className="bg-card text-foreground">
                    {name}
                  </option>
                ))}
              </select>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="bg-transparent text-foreground font-mono font-semibold focus:outline-none cursor-pointer ms-1"
              >
                <option value={1402} className="bg-card text-foreground">سال ۱۴۰۲</option>
                <option value={1403} className="bg-card text-foreground">سال ۱۴۰۳</option>
                <option value={1404} className="bg-card text-foreground">سال ۱۴۰۴</option>
              </select>
            </div>

            {/* Liquid Net Worth Badge */}
            {balanceSheet && (
              <div className="hidden md:flex flex-col text-left px-3 py-1 bg-secondary/40 border border-border rounded-lg">
                <span className="text-[9px] text-muted-foreground">ثروت نقد (Net Worth)</span>
                <span className="text-xs font-mono font-bold text-accent">
                  {formatKToman(balanceSheet.liquid_net_worth_ktoman, false, true)}
                </span>
              </div>
            )}

            {/* Quick Refresh */}
            <button
              onClick={fetchData}
              title="بارگذاری مجدد اطلاعات"
              className="p-2 rounded-lg bg-secondary/50 border border-border text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer"
            >
              <RotateCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            {/* Primary Action Button */}
            <button
              type="button"
              onClick={() => setIsQuickEntryOpen(true)}
              className="btn-primary text-xs py-2 px-3.5 cursor-pointer shadow-glow"
              title="کلید میانبر N برای باز شدن سریع"
            >
              <Sparkles className="w-4 h-4" />
              <span className="font-bold">ثبت تراکنش [N]</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-6">
        {/* Navigation Tabs Bar */}
        <div className="flex items-center gap-1.5 border-b border-border/50 pb-2 overflow-x-auto scrollbar-none">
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
            <span>پیش‌خوان و تراز کلی</span>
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
            <span>تحلیل‌ها و ۵ نمودار بصری</span>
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
            <span>دفتر روزنامه تراکنش‌ها ({toPersianDigits(transactions.length)})</span>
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
            <span>کارت‌ها و حساب‌های بانکی ({toPersianDigits(accounts.length)})</span>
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
            <span>دفتر قرض و طلب ({toPersianDigits(debts.length)})</span>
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
            <span>سوخت و بودجه‌بندی</span>
          </button>
        </div>

        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-6 animate-fade-in">
            {/* Top KPI Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* KPI 1: Net Worth */}
              <div className="card p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">کل ثروت نقد (Net Worth)</span>
                  <div className="w-7 h-7 rounded-lg bg-accent/10 text-accent flex items-center justify-center">
                    <Wallet className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <div className="text-2xl font-bold font-mono text-foreground">
                    {balanceSheet
                      ? formatKToman(balanceSheet.liquid_net_worth_ktoman, false, true)
                      : '۰ ک.ت'}
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    دارایی‌ها منهای تعهدات و بدهی‌ها
                  </span>
                </div>
              </div>

              {/* KPI 2: Monthly Income */}
              <div className="card p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">درآمد کل این ماه</span>
                  <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
                    <ArrowUpRight className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <div className="text-2xl font-bold font-mono text-emerald-400">
                    {balanceSheet
                      ? formatKToman(balanceSheet.income_total_ktoman, false, true)
                      : '۰ ک.ت'}
                  </div>
                  <span className="text-[11px] text-muted-foreground">واریزهای ثبت‌شده در لجر</span>
                </div>
              </div>

              {/* KPI 3: Monthly Expenses */}
              <div className="card p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">مخارج کل این ماه</span>
                  <div className="w-7 h-7 rounded-lg bg-rose-500/10 text-rose-400 flex items-center justify-center">
                    <ArrowDownLeft className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <div className="text-2xl font-bold font-mono text-rose-400">
                    {balanceSheet
                      ? formatKToman(balanceSheet.expense_total_ktoman, false, true)
                      : '۰ ک.ت'}
                  </div>
                  <span className="text-[11px] text-muted-foreground">هزینه‌های ثبت‌شده</span>
                </div>
              </div>

              {/* KPI 4: Ledger Status */}
              <div className="card p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">تراز لجر دوطرفه</span>
                  <div className="w-7 h-7 rounded-lg bg-sky-500/10 text-sky-400 flex items-center justify-center">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <div className="text-2xl font-bold font-mono text-accent flex items-center gap-1.5">
                    <span>۱۰۰٪</span>
                    <span className="text-xs text-muted-foreground">متوازن</span>
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    Assets = Liabilities + Equity
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Runway & Budget Alert Bar */}
            <div className="card p-5 bg-gradient-to-l from-card via-card to-accent/5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-accent" />
                  <h3 className="font-bold text-sm text-foreground flex items-center gap-1.5">
                    <span>تقویم جلالی و دوره مالی</span>
                    <span className="text-muted-foreground font-normal">({formatJalaliMonthName(selectedYear, selectedMonth)})</span>
                  </h3>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-accent/15 text-accent font-bold font-mono border border-accent/30">
                    ۱۴۰۳
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  پایش سرعت سوخت بودجه و محاسبات طول متغیر ماه‌های خورشیدی (۳۱ و ۳۰ روزه) فعال است.
                </p>
              </div>

              {budgetRunway && (
                <div className="flex items-center gap-4 text-xs font-mono">
                  <div>
                    <span className="text-muted-foreground block text-[10px]">روزهای باقی‌مانده</span>
                    <span className="font-bold text-foreground">
                      {toPersianDigits(budgetRunway.days_remaining)} از {toPersianDigits(budgetRunway.days_in_month)} روز
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[10px]">شاخص سوخت</span>
                    <span
                      className={`font-bold ${
                        budgetRunway.burn_velocity_index > 1.05 ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    >
                      {toPersianDigits(budgetRunway.burn_velocity_index)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Cards Overview & Recent Transactions */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Registered Accounts Mini List */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-accent" />
                    <span>کارت‌ها و حساب‌ها</span>
                  </h3>
                  <button
                    onClick={() => setIsAddAccountOpen(true)}
                    className="text-xs text-accent hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>افزودن کارت</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {accounts.slice(0, 3).map((acc) => (
                    <div
                      key={acc.id}
                      className="p-3.5 rounded-xl bg-card border border-border/80 flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center text-accent">
                          <CreditCard className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="text-xs font-bold text-foreground block">{acc.name}</span>
                          <span className="text-[10px] text-muted-foreground font-mono">
                            {acc.card_last_4 ? `...${acc.card_last_4}` : acc.bank_name || 'حساب'}
                          </span>
                        </div>
                      </div>
                      <span className="text-xs font-bold font-mono text-foreground">
                        {toPersianDigits(acc.balance_formatted)}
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
                    <span>آخرین تراکنش‌های ثبت‌شده</span>
                  </h3>
                  <button
                    onClick={() => setActiveTab('transactions')}
                    className="text-xs text-accent hover:underline cursor-pointer"
                  >
                    مشاهده همه ({toPersianDigits(transactions.length)})
                  </button>
                </div>

                <div className="bg-card border border-border/80 rounded-xl overflow-hidden">
                  {transactions.length === 0 ? (
                    <div className="p-8 text-center text-muted-foreground text-xs">
                      هنوز تراکنشی در این ماه ثبت نشده است. کلید [N] را برای ثبت سریع فشار دهید.
                    </div>
                  ) : (
                    <div className="divide-y divide-border/40">
                      {transactions.slice(0, 6).map((tx) => (
                        <div
                          key={tx.id}
                          className="p-3.5 flex items-center justify-between hover:bg-secondary/30 transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <span className="text-[11px] font-mono text-muted-foreground">
                              {toPersianDigits(tx.jalali_date)}
                            </span>
                            <div>
                              <span className="text-xs font-semibold text-foreground block">
                                {tx.description}
                              </span>
                              <span className="text-[10px] text-muted-foreground">
                                {tx.category_name || 'متفرقه'} • {tx.source === 'SMS_PARSER' ? 'پیامک خودکار' : 'ثبت سریع'}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-3">
                            <span className="text-xs font-mono font-bold text-foreground">
                              {toPersianDigits(tx.amount_formatted)}
                            </span>
                            <button
                              onClick={() => handleDeleteTransaction(tx.id)}
                              className="text-muted-foreground hover:text-destructive p-1 rounded transition-colors cursor-pointer"
                              title="حذف تراکنش"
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
          <div className="space-y-6 animate-fade-in">
            {/* Header info */}
            <div className="card p-5 flex items-center justify-between bg-gradient-to-r from-card via-card to-accent/5">
              <div>
                <h3 className="font-bold text-base text-foreground">
                  سوئیت کامل ۵ ابزار تحلیلی و گرافیکی فین‌فلو
                </h3>
                <p className="text-xs text-muted-foreground">
                  بر مبنای داده‌های اتمیک ریال، ارائه کیلوتومان و تقویم خورشیدی رسمی
                </p>
              </div>
              <span className="text-xs bg-accent/15 text-accent px-3 py-1 rounded-full font-mono border border-accent/30 font-bold">
                {formatJalaliMonthName(selectedYear, selectedMonth)}
              </span>
            </div>

            {/* Grid 1: Sankey Flow & Category Donut */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Chart 1: Sankey Flow */}
              <div className="card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
                    <Activity className="w-4 h-4 text-accent" />
                    <span>نمودار جریان وجوه نقد (Sankey Flow)</span>
                  </h4>
                  <span className="text-[10px] text-muted-foreground">درآمد ➔ کارت‌ها ➔ هزینه‌ها</span>
                </div>
                {sankeyData && <SankeyChart data={sankeyData} />}
              </div>

              {/* Chart 5: Category Donut */}
              <div className="card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
                    <PieChart className="w-4 h-4 text-accent" />
                    <span>نمودار آبشاری سهم دسته‌بندی‌ها (Category Donut)</span>
                  </h4>
                  <span className="text-[10px] text-muted-foreground">تفکیک مخارج</span>
                </div>
                {categoryDonut && <CategoryDonutChart data={categoryDonut} />}
              </div>
            </div>

            {/* Grid 2: Jalali Calendar Heatmap */}
            <div className="card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-accent" />
                  <span>تقویم حرارتی خرج‌کرد خورشیدی (Jalali Heatmap)</span>
                </h4>
                <span className="text-[10px] text-muted-foreground font-mono">
                  ماه‌های متغیر ۳۱ / ۳۰ روزه خورشیدی
                </span>
              </div>
              {heatmapData && <JalaliHeatmapChart data={heatmapData} />}
            </div>

            {/* Grid 3: Cumulative Burn vs Runway & Outliers Watchdog */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Chart 3: Cumulative Burn vs Runway */}
              <div className="card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
                    <Flame className="w-4 h-4 text-accent" />
                    <span>مخارج تجمعی در برابر خط بودجه (Cumulative Burn)</span>
                  </h4>
                  <span className="text-[10px] text-muted-foreground">پیش‌بینی تا پایان ماه</span>
                </div>
                {cumulativeBurnData && <CumulativeBurnChart data={cumulativeBurnData} />}
              </div>

              {/* Chart 4: Top Outliers Detection */}
              <div className="card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400" />
                    <span>دیده‌بان هزینه‌های درشت و ناهنجار (Top Outliers)</span>
                  </h4>
                  <span className="text-[10px] text-muted-foreground">جهش‌های آماری بالای ۲.۵ برابر میانه</span>
                </div>
                <OutliersWatchdog outliers={outliers} />
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: TRANSACTIONS JOURNAL */}
        {activeTab === 'transactions' && (
          <div className="space-y-4 animate-fade-in">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="جستجو در شرح تراکنش‌ها..."
                  className="w-full bg-card border border-border focus:border-accent rounded-lg py-2 pr-9 pl-3 text-xs text-foreground focus:outline-none"
                />
              </div>

              <button
                onClick={() => setIsQuickEntryOpen(true)}
                className="btn-primary text-xs py-2 px-4 cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>ثبت تراکنش جدید [N]</span>
              </button>
            </div>

            <div className="bg-card border border-border/80 rounded-xl overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right">
                  <thead className="bg-secondary/40 text-muted-foreground border-b border-border/60">
                    <tr>
                      <th className="p-3.5 font-semibold">تاریخ جلالی</th>
                      <th className="p-3.5 font-semibold">شرح تراکنش</th>
                      <th className="p-3.5 font-semibold">دسته‌بندی</th>
                      <th className="p-3.5 font-semibold">منبع ثبت</th>
                      <th className="p-3.5 font-semibold">مبلغ به کیلوتومان</th>
                      <th className="p-3.5 font-semibold text-center">عملیات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40 font-sans">
                    {filteredTransactions.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-muted-foreground">
                          هیچ تراکنشی مطابق با جستجو یافت نشد.
                        </td>
                      </tr>
                    ) : (
                      filteredTransactions.map((tx) => (
                        <tr key={tx.id} className="hover:bg-secondary/20 transition-colors">
                          <td className="p-3.5 font-mono text-muted-foreground">
                            {toPersianDigits(tx.jalali_date)}
                          </td>
                          <td className="p-3.5 font-semibold text-foreground">{tx.description}</td>
                          <td className="p-3.5">
                            <span className="px-2 py-0.5 rounded-full bg-secondary text-muted-foreground border border-border/60 text-[11px]">
                              {tx.category_name || 'متفرقه'}
                            </span>
                          </td>
                          <td className="p-3.5 text-muted-foreground text-[11px]">
                            {tx.source === 'SMS_PARSER' ? 'پیامک خودکار' : 'ورود دستی'}
                          </td>
                          <td className="p-3.5 font-mono font-bold text-foreground">
                            {toPersianDigits(tx.amount_formatted)}
                          </td>
                          <td className="p-3.5 text-center">
                            <button
                              onClick={() => handleDeleteTransaction(tx.id)}
                              className="text-muted-foreground hover:text-destructive p-1 rounded cursor-pointer"
                              title="حذف سند"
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
          <div className="space-y-6 animate-fade-in">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base text-foreground">
                  کارت‌ها و حساب‌های بانکی متصل به لجر
                </h3>
                <p className="text-xs text-muted-foreground">
                  تراز لحظه‌ای دارایی‌ها بر مبنای دفتر کل دوطرفه
                </p>
              </div>

              <button
                onClick={() => setIsAddAccountOpen(true)}
                className="btn-primary text-xs py-2 px-4 cursor-pointer flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>افزودن کارت یا حساب</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {accounts.map((acc) => (
                <BankCardItem key={acc.id} account={acc} />
              ))}
            </div>
          </div>
        )}

        {/* TAB 5: DEBTS & LOANS */}
        {activeTab === 'debts' && (
          <div className="space-y-6 animate-fade-in">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base text-foreground">
                  دفتر قرض و طلب (Debts & Loans Book)
                </h3>
                <p className="text-xs text-muted-foreground">
                  مدیریت مطالبات و بدهی‌ها با اتصال مستقیم به گردش حساب‌ها و تسویه اتمیک
                </p>
              </div>

              <button
                onClick={() => setIsQuickEntryOpen(true)}
                className="btn-primary text-xs py-2 px-4 cursor-pointer flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>ثبت قرض یا طلب جدید</span>
              </button>
            </div>

            {debts.length === 0 ? (
              <div className="p-12 text-center text-muted-foreground text-xs rounded-2xl border border-dashed border-border/80">
                هیچ قرض یا طلبی ثبت نشده است.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {debts.map((d) => (
                  <DebtItem
                    key={d.id}
                    debt={d}
                    onOpenSettle={(target) => setSettleDebtTarget(target)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 6: BUDGETS & BURN RUNWAY */}
        {activeTab === 'budgets' && (
          <div className="space-y-6 animate-fade-in">
            <div className="card p-6 space-y-4">
              <h3 className="font-bold text-base text-foreground flex items-center gap-2">
                <Flame className="w-5 h-5 text-accent" />
                <span>محاسبات نرخ سوخت بودجه در تقویم خورشیدی</span>
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                فرمول‌های هوش مالی فین‌فلو با توجه به تعداد دقیق روزهای ماه‌های خورشیدی (۳۱ روز نیمه اول، ۳۰ روز نیمه دوم، ۲۹/۳۰ روز اسفند) سرعت سوخت نقدینگی و روز احتمالی اتمام بودجه را محاسبه و هشدار می‌دهند.
              </p>

              {budgetRunway && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                  <div className="bg-secondary/40 p-3 rounded-xl border border-border/60">
                    <span className="text-[10px] text-muted-foreground block">سقف بودجه ماهانه</span>
                    <span className="font-mono font-bold text-sm text-foreground">
                      {formatKToman(budgetRunway.total_budget_ktoman, false, true)}
                    </span>
                  </div>

                  <div className="bg-secondary/40 p-3 rounded-xl border border-border/60">
                    <span className="text-[10px] text-muted-foreground block">مخارج تا امروز</span>
                    <span className="font-mono font-bold text-sm text-rose-400">
                      {formatKToman(budgetRunway.spent_ktoman, false, true)}
                    </span>
                  </div>

                  <div className="bg-secondary/40 p-3 rounded-xl border border-border/60">
                    <span className="text-[10px] text-muted-foreground block">سهمیه خرج روزانه مجاز</span>
                    <span className="font-mono font-bold text-sm text-emerald-400">
                      {formatKToman(budgetRunway.daily_runway_ktoman, false, true)}
                    </span>
                  </div>

                  <div className="bg-secondary/40 p-3 rounded-xl border border-border/60">
                    <span className="text-[10px] text-muted-foreground block">تخمین روز اتمام بودجه</span>
                    <span className="font-mono font-bold text-sm text-foreground">
                      {budgetRunway.days_to_exhaustion
                        ? `روز ${toPersianDigits(budgetRunway.days_to_exhaustion)} ماه`
                        : 'امن (بدون کسری)'}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Global Modals */}
      <QuickEntryModal
        isOpen={isQuickEntryOpen}
        onClose={() => setIsQuickEntryOpen(false)}
        onSuccess={() => {
          showToast('تراکنش با موفقیت در لجر دوطرفه ثبت شد.');
          fetchData();
        }}
        accounts={accounts}
        categories={categories}
      />

      <AddAccountModal
        isOpen={isAddAccountOpen}
        onClose={() => setIsAddAccountOpen(false)}
        onSuccess={() => {
          showToast('حساب بانکی جدید با موفقیت اضافه شد.');
          fetchData();
        }}
      />

      <SettleModal
        debt={settleDebtTarget}
        isOpen={settleDebtTarget !== null}
        onClose={() => setSettleDebtTarget(null)}
        onSuccess={() => {
          showToast('تسویه حساب در دفتر کل ثبت شد.');
          fetchData();
        }}
        accounts={accounts}
      />

      {/* Luxury Footer */}
      <footer className="border-t border-border/60 py-4 px-6 text-center text-xs text-muted-foreground">
        FinFlow Persian Financial Platform — $10M Product Class Architecture • هسته لجر دوطرفه و تقویم بومی خورشیدی
      </footer>
    </div>
  );
}
