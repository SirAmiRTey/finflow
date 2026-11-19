import React from 'react';
import { AlertTriangle, TrendingUp, Calendar, Tag } from 'lucide-react';
import { OutlierDTO } from '../lib/api';
import { toPersianDigits, formatKToman } from '../lib/currency';

interface OutliersWatchdogProps {
  outliers: OutlierDTO[];
}

export const OutliersWatchdog: React.FC<OutliersWatchdogProps> = ({ outliers }) => {
  if (!outliers || outliers.length === 0) {
    return (
      <div className="p-6 rounded-xl border border-dashed border-border/80 flex flex-col items-center justify-center text-center text-muted-foreground text-xs gap-2">
        <div className="w-8 h-8 rounded-full bg-accent/10 text-accent flex items-center justify-center">
          ✓
        </div>
        <p className="font-semibold text-foreground">هیچ هزینه ناهنجار یا خارج از الگویی ثبت نشده است.</p>
        <span>دیده‌بان آماری تمام مخارج شما را در محدوده نرمال ارزیابی می‌کند.</span>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {outliers.map((item) => (
        <div
          key={item.id}
          className="p-4 rounded-xl bg-card border border-rose-500/30 hover:border-rose-500/60 transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400">
                <AlertTriangle className="w-4 h-4" />
              </span>
              <h4 className="font-bold text-sm text-foreground">{item.title}</h4>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 font-bold border border-rose-500/30">
                {toPersianDigits(item.anomaly_multiplier)} برابر میانه مخارج
              </span>
            </div>

            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <Tag className="w-3 h-3" />
                <span>{item.category}</span>
              </span>
              <span className="flex items-center gap-1 font-mono">
                <Calendar className="w-3 h-3" />
                <span>{toPersianDigits(item.jalali_date)}</span>
              </span>
              <span className="flex items-center gap-1 text-rose-400 font-semibold">
                <TrendingUp className="w-3 h-3" />
                <span>سهم از کل ماه: {toPersianDigits(item.percentage_of_total)}٪</span>
              </span>
            </div>
          </div>

          <div className="text-left">
            <span className="text-base font-bold font-mono text-rose-400 block">
              {formatKToman(item.amount_ktoman, false, true)}
            </span>
            <span className="text-[10px] text-muted-foreground">جهش هزینه‌ای شناسایی‌شده</span>
          </div>
        </div>
      ))}
    </div>
  );
};
