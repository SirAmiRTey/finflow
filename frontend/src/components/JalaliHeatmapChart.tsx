import React from 'react';
import { JalaliHeatmapDTO } from '../lib/api';
import { formatDigits } from '../lib/currency';
import { Language, translations } from '../lib/i18n';

interface JalaliHeatmapChartProps {
  data: JalaliHeatmapDTO;
  lang?: Language;
}

export const JalaliHeatmapChart: React.FC<JalaliHeatmapChartProps> = ({ data, lang = 'en' }) => {
  const t = translations[lang];

  if (!data || !data.daily_data) {
    return <div className="text-xs text-muted-foreground">{t.noBurnData}</div>;
  }

  const maxSpend = Math.max(...data.daily_data.map((d) => d.amount_ktoman), 100);

  const getHeatmapColor = (amount: number) => {
    if (amount === 0) return 'bg-muted/30 border-border/40 text-muted-foreground';
    const ratio = amount / maxSpend;
    if (ratio < 0.25) return 'bg-indigo-950/60 border-indigo-800 text-indigo-300';
    if (ratio < 0.5) return 'bg-indigo-800/80 border-indigo-600 text-indigo-100 shadow-sm';
    if (ratio < 0.75) return 'bg-amber-900/80 border-amber-600 text-amber-100 shadow-sm';
    return 'bg-rose-900/90 border-rose-500 text-rose-100 shadow-glow';
  };

  const unit = lang === 'fa' ? 'ک.ت' : 'k-Toman';

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-7 sm:grid-cols-10 md:grid-cols-11 gap-1.5 sm:gap-2">
        {data.daily_data.map((item) => {
          const colorClass = getHeatmapColor(item.amount_ktoman);
          const title = `${t.dayLabel} ${item.day}: ${item.amount_ktoman} ${unit} (${item.count} ${t.txCount})`;

          return (
            <div
              key={item.day}
              className={`p-1.5 sm:p-2.5 rounded-lg sm:rounded-xl border flex flex-col justify-between transition-all hover:scale-105 cursor-pointer ${colorClass}`}
              title={title}
            >
              <div className="flex items-center justify-between text-[9px] sm:text-[11px] font-bold">
                <span>{formatDigits(item.day, lang)}</span>
                {item.count > 0 && (
                  <span className="text-[8px] sm:text-[9px] px-1 rounded-full bg-black/40 font-mono">
                    {formatDigits(item.count, lang)}
                  </span>
                )}
              </div>
              <div className="mt-1 sm:mt-2 text-start">
                <span className="text-[10px] sm:text-xs font-mono font-bold block truncate">
                  {item.amount_ktoman > 0 ? formatDigits(item.amount_ktoman, lang) : formatDigits(0, lang)}
                </span>
                <span className="text-[8px] sm:text-[9px] opacity-75">{unit}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t border-border/40">
        <span>{t.heatmapLegend.replace('{days}', formatDigits(data.days_in_month, lang))}</span>
        <div className="flex items-center gap-1.5 text-[10px]">
          <span>{t.heatmapLess}</span>
          <div className="w-3.5 h-3.5 rounded bg-muted/40 border border-border" />
          <div className="w-3.5 h-3.5 rounded bg-indigo-950/60 border border-indigo-800" />
          <div className="w-3.5 h-3.5 rounded bg-indigo-800/80 border border-indigo-600" />
          <div className="w-3.5 h-3.5 rounded bg-amber-900/80 border border-amber-600" />
          <div className="w-3.5 h-3.5 rounded bg-rose-900/90 border border-rose-500" />
          <span>{t.heatmapMore}</span>
        </div>
      </div>
    </div>
  );
};
