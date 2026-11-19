import React from 'react';
import { JalaliHeatmapDTO } from '../lib/api';
import { toPersianDigits } from '../lib/currency';

interface JalaliHeatmapChartProps {
  data: JalaliHeatmapDTO;
}

export const JalaliHeatmapChart: React.FC<JalaliHeatmapChartProps> = ({ data }) => {
  if (!data || !data.daily_data) {
    return <div className="text-xs text-muted-foreground">اطلاعات تقویم بارگذاری نشد.</div>;
  }

  const maxSpend = Math.max(...data.daily_data.map((d) => d.amount_ktoman), 100);

  const getHeatmapColor = (amount: number) => {
    if (amount === 0) return 'bg-muted/40 border-border/50 text-muted-foreground';
    const ratio = amount / maxSpend;
    if (ratio < 0.25) return 'bg-emerald-950/60 border-emerald-800 text-emerald-400';
    if (ratio < 0.5) return 'bg-emerald-800/80 border-emerald-600 text-emerald-200';
    if (ratio < 0.75) return 'bg-amber-800/80 border-amber-500 text-amber-200';
    return 'bg-rose-900/90 border-rose-500 text-rose-200 shadow-sm';
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-7 sm:grid-cols-10 md:grid-cols-11 gap-2">
        {data.daily_data.map((item) => {
          const colorClass = getHeatmapColor(item.amount_ktoman);
          return (
            <div
              key={item.day}
              className={`p-2.5 rounded-xl border flex flex-col justify-between transition-all hover:scale-105 cursor-pointer ${colorClass}`}
              title={`روز ${item.day}: ${item.amount_ktoman} ک.ت (${item.count} تراکنش)`}
            >
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span>روز {toPersianDigits(item.day)}</span>
                {item.count > 0 && (
                  <span className="text-[9px] px-1 rounded-full bg-black/40">
                    {toPersianDigits(item.count)}
                  </span>
                )}
              </div>
              <div className="mt-2 text-left">
                <span className="text-xs font-mono font-bold block">
                  {item.amount_ktoman > 0 ? `${toPersianDigits(item.amount_ktoman)}` : '۰'}
                </span>
                <span className="text-[9px] opacity-75">ک.ت</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t border-border/40">
        <span>شدت خرج‌کرد روزهای ماه جلالی ({toPersianDigits(data.days_in_month)} روز)</span>
        <div className="flex items-center gap-1.5 text-[10px]">
          <span>کمتر</span>
          <div className="w-3.5 h-3.5 rounded bg-muted/40 border border-border" />
          <div className="w-3.5 h-3.5 rounded bg-emerald-950/60 border border-emerald-800" />
          <div className="w-3.5 h-3.5 rounded bg-emerald-800/80 border border-emerald-600" />
          <div className="w-3.5 h-3.5 rounded bg-amber-800/80 border border-amber-500" />
          <div className="w-3.5 h-3.5 rounded bg-rose-900/90 border border-rose-500" />
          <span>بیشتر</span>
        </div>
      </div>
    </div>
  );
};
