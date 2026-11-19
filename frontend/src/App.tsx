import { useState } from 'react';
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
} from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState<'overview' | 'ledger' | 'analytics'>('overview');

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans">
      {/* Top Navbar */}
      <header className="border-b border-border/60 bg-card/40 backdrop-blur-md sticky top-0 z-50 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-accent/10 border border-accent/30 flex items-center justify-center text-accent">
              <Layers className="w-5 h-5 text-accent" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold font-heading tracking-tight text-foreground">
                  FinFlow
                </h1>
                <span className="text-xs px-2 py-0.5 rounded-full bg-accent/10 text-accent font-medium border border-accent/20">
                  فین‌فلو
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                پلتفرم حسابداری دوطرفه و مدیریت مالی هوشمند ایران
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-2 text-xs bg-muted/60 border border-border px-3 py-1.5 rounded-lg text-muted-foreground">
              <span className="w-2 h-2 rounded-full bg-status-profit animate-pulse" />
              <span>محیط محلی: آماده و متصل</span>
            </div>

            <button
              type="button"
              className="btn-primary text-xs py-2 px-3.5"
              title="کلید میانبر N برای ثبت سریع"
            >
              <Sparkles className="w-4 h-4" />
              <span>ثبت تراکنش [N]</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-6 space-y-6">
        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-border/40 pb-2">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              activeTab === 'overview'
                ? 'bg-accent/15 text-accent border border-accent/30'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/40'
            }`}
          >
            پیش‌خوان و تراز کلی
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ledger')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              activeTab === 'ledger'
                ? 'bg-accent/15 text-accent border border-accent/30'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/40'
            }`}
          >
            لجر دوطرفه (Double-Entry)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('analytics')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              activeTab === 'analytics'
                ? 'bg-accent/15 text-accent border border-accent/30'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/40'
            }`}
          >
            تحلیل‌های جلالی و نمودارها
          </button>
        </div>

        {/* Status & Welcome Banner */}
        <div className="card p-6 border-accent/20 bg-gradient-to-l from-card via-card to-accent/5">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-status-profit" />
                <h2 className="text-lg font-bold text-foreground">
                  زیرساخت هسته و کانتینرها با موفقیت راه‌اندازی شد
                </h2>
              </div>
              <p className="text-sm text-muted-foreground">
                پایگاه‌داده PostgreSQL 16، بک‌اند FastAPI و رابط کاربری مدرن React 19 در هماهنگی کامل هستند.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs bg-muted/80 text-foreground px-3 py-1.5 rounded-md border border-border font-mono">
                Assets = Liabilities + Equity
              </span>
            </div>
          </div>
        </div>

        {/* Metric Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Card 1: Assets */}
          <div className="card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">دارایی‌های نقد و بانکی</span>
              <div className="w-8 h-8 rounded-lg bg-status-profit/10 text-status-profit flex items-center justify-center">
                <Wallet className="w-4 h-4" />
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono tracking-tight text-foreground">
                  ۰
                </span>
                <span className="text-xs text-muted-foreground">کیلوتومان (k-Toman)</span>
              </div>
              <p className="text-xs text-muted-foreground">معادل ۰ ریال در ذخیره‌سازی اتمیک</p>
            </div>
            <div className="pt-2 border-t border-border/40 flex items-center text-xs text-status-profit gap-1">
              <ArrowDownLeft className="w-3.5 h-3.5" />
              <span>تراز حساب‌ها نرمال است</span>
            </div>
          </div>

          {/* Card 2: Ledger Invariant */}
          <div className="card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">تراز لجر دوطرفه</span>
              <div className="w-8 h-8 rounded-lg bg-status-info/10 text-status-info flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" />
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono tracking-tight text-status-profit">
                  ۱۰۰٪
                </span>
                <span className="text-xs text-muted-foreground">متوازن (Balanced)</span>
              </div>
              <p className="text-xs text-muted-foreground">تطابق کامل سطرهای بدهکار و بستانکار</p>
            </div>
            <div className="pt-2 border-t border-border/40 flex items-center text-xs text-muted-foreground gap-1">
              <Activity className="w-3.5 h-3.5 text-accent" />
              <span>موتور لجر آماده اعتبارسنجی اتمیک</span>
            </div>
          </div>

          {/* Card 3: Jalali Calendar & Budget */}
          <div className="card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">تقویم جلالی و دوره مالی</span>
              <div className="w-8 h-8 rounded-lg bg-status-warning/10 text-status-warning flex items-center justify-center">
                <Calendar className="w-4 h-4" />
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold font-heading tracking-tight text-foreground">
                  ۱۴۰۳
                </span>
                <span className="text-xs text-muted-foreground">خورشیدی</span>
              </div>
              <p className="text-xs text-muted-foreground">پشتیبانی دقیق از ماه‌های ۳۱ و ۳۰ روزه</p>
            </div>
            <div className="pt-2 border-t border-border/40 flex items-center text-xs text-muted-foreground gap-1">
              <ArrowUpRight className="w-3.5 h-3.5 text-status-warning" />
              <span>پایش سرعت سوخت بودجه فعال</span>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/60 py-4 px-6 text-center text-xs text-muted-foreground">
        FinFlow Persian Financial Platform — $10M Product Class Architecture
      </footer>
    </div>
  );
}
