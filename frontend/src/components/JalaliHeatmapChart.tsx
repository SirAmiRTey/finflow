import React, { useState, useMemo } from 'react';
import { JalaliHeatmapDTO } from '../lib/api';
import { formatDigits, formatKToman } from '../lib/currency';
import { Language, translations } from '../lib/i18n';
import { Calendar } from 'lucide-react';

interface JalaliHeatmapChartProps {
  data: JalaliHeatmapDTO;
  lang?: Language;
}

export const JalaliHeatmapChart: React.FC<JalaliHeatmapChartProps> = ({ data, lang = 'en' }) => {
  const t = translations[lang];

  if (!data || !data.daily_data || data.daily_data.length === 0) {
    return <div className="text-xs text-muted-foreground p-4 text-center">{t.noBurnData}</div>;
  }

  const maxSpend = useMemo(() => {
    return Math.max(...data.daily_data.map((d) => d.amount_ktoman), 50);
  }, [data]);

  // Find day with highest spend for initial active day
  const defaultDay = useMemo(() => {
    const highest = [...data.daily_data].sort((a, b) => b.amount_ktoman - a.amount_ktoman)[0];
    return highest?.day || data.daily_data[0]?.day || 1;
  }, [data]);

  const [activeDayNumber, setActiveDayNumber] = useState<number>(defaultDay);

  const activeDayData = useMemo(() => {
    return data.daily_data.find((d) => d.day === activeDayNumber) || data.daily_data[0];
  }, [data, activeDayNumber]);

  const getHeatmapColor = (amount: number, isSelected: boolean) => {
    if (amount === 0) {
      return isSelected
        ? 'bg-secondary border-accent/60 text-foreground ring-2 ring-accent/60'
        : 'bg-secondary/40 border-border/40 text-muted-foreground/60 hover:border-accent/40';
    }
    const ratio = amount / maxSpend;
    if (ratio < 0.25) {
      return isSelected
        ? 'bg-cyan-950/90 border-accent text-cyan-200 ring-2 ring-accent'
        : 'bg-cyan-950/50 border-cyan-900/60 text-cyan-300 hover:border-cyan-700';
    }
    if (ratio < 0.5) {
      return isSelected
        ? 'bg-cyan-900 border-accent text-cyan-100 ring-2 ring-accent shadow-sm'
        : 'bg-cyan-900/70 border-cyan-700/70 text-cyan-200 hover:border-cyan-500';
    }
    if (ratio < 0.75) {
      return isSelected
        ? 'bg-cyan-600 border-white text-slate-950 font-extrabold ring-2 ring-accent shadow-md'
        : 'bg-cyan-600/80 border-cyan-400 text-slate-950 font-bold hover:brightness-110';
    }
    return isSelected
      ? 'bg-accent border-white text-slate-950 font-extrabold ring-2 ring-white shadow-glow'
      : 'bg-accent/90 border-cyan-300 text-slate-950 font-extrabold shadow-glow-sm hover:brightness-110';
  };

  const unit = lang === 'fa' ? 'ک.ت' : 'k-Toman';

  return (
    <div className="space-y-4">
      {/* Interactive Active Day Inspector Banner */}
      <div className="p-3 sm:p-4 rounded-xl bg-gradient-to-r from-secondary/80 via-secondary/50 to-accent/10 border border-border flex items-center justify-between gap-3 transition-all">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-accent/15 border border-accent/40 text-accent flex items-center justify-center flex-shrink-0">
            <Calendar className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm font-bold text-foreground truncate">
                {t.dayLabel} {formatDigits(activeDayData.day, lang)}
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-accent/15 text-accent font-mono border border-accent/30 font-semibold">
                {formatDigits(activeDayData.count, lang)} {t.txCount}
              </span>
            </div>
            <p className="text-[10px] sm:text-[11px] text-muted-foreground truncate">
              {activeDayData.amount_ktoman > 0
                ? `${t.amountLabel}: ${formatKToman(activeDayData.amount_ktoman, false, true, lang)}`
                : (lang === 'fa' ? 'بدون هزینه در این روز' : 'Zero spend on this day')}
            </p>
          </div>
        </div>

        <div className="text-right flex-shrink-0">
          <span className="text-sm sm:text-base font-bold font-mono text-accent block">
            {formatKToman(activeDayData.amount_ktoman, false, true, lang)}
          </span>
          <span className="text-[9px] text-muted-foreground">
            {activeDayData.amount_ktoman >= maxSpend * 0.75
              ? (lang === 'fa' ? '🔥 روز اوج مخارج' : '🔥 Peak Spending')
              : activeDayData.amount_ktoman > 0
              ? (lang === 'fa' ? 'عادی' : 'Normal')
              : (lang === 'fa' ? 'روز آرام' : 'Quiet')}
          </span>
        </div>
      </div>

      {/* Adaptive Calendar Grid */}
      <div>
        {/* Mobile View: 7-column Calendar Touch Grid */}
        <div className="grid grid-cols-7 gap-1.5 sm:hidden">
          {data.daily_data.map((item) => {
            const isSelected = item.day === activeDayNumber;
            const colorClass = getHeatmapColor(item.amount_ktoman, isSelected);

            return (
              <button
                key={item.day}
                type="button"
                onClick={() => setActiveDayNumber(item.day)}
                className={`h-11 rounded-lg border flex flex-col items-center justify-center p-1 transition-all active:scale-95 cursor-pointer relative ${colorClass}`}
                title={`${t.dayLabel} ${item.day}: ${item.amount_ktoman} ${unit}`}
              >
                <span className="text-xs font-mono font-bold leading-none">
                  {formatDigits(item.day, lang)}
                </span>
                {item.count > 0 && (
                  <span className="text-[8px] font-mono leading-none mt-1 opacity-90 truncate max-w-full">
                    {item.amount_ktoman > 0 ? formatDigits(Math.round(item.amount_ktoman), lang) : ''}
                  </span>
                )}
                {item.amount_ktoman >= maxSpend * 0.75 && (
                  <span className="w-1.5 h-1.5 rounded-full bg-white absolute top-1 right-1 animate-ping" />
                )}
              </button>
            );
          })}
        </div>

        {/* Desktop View: Full Expanded Multi-Column Tiles */}
        <div className="hidden sm:grid sm:grid-cols-10 md:grid-cols-11 gap-2">
          {data.daily_data.map((item) => {
            const isSelected = item.day === activeDayNumber;
            const colorClass = getHeatmapColor(item.amount_ktoman, isSelected);

            return (
              <div
                key={item.day}
                onClick={() => setActiveDayNumber(item.day)}
                className={`p-2.5 rounded-xl border flex flex-col justify-between transition-all hover:scale-105 active:scale-95 cursor-pointer min-h-[72px] ${colorClass}`}
                title={`${t.dayLabel} ${item.day}: ${item.amount_ktoman} ${unit} (${item.count} ${t.txCount})`}
              >
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span>{t.dayLabel} {formatDigits(item.day, lang)}</span>
                  {item.count > 0 && (
                    <span className="text-[9px] px-1 rounded-full bg-black/40 font-mono">
                      {formatDigits(item.count, lang)}
                    </span>
                  )}
                </div>
                <div className="mt-1 text-start">
                  <span className="text-xs font-mono font-bold block truncate">
                    {item.amount_ktoman > 0 ? formatDigits(item.amount_ktoman, lang) : formatDigits(0, lang)}
                  </span>
                  <span className="text-[9px] opacity-75">{unit}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Cyber Cyan Heatmap Legend */}
      <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t border-border/40">
        <span className="text-[11px] sm:text-xs">
          {t.heatmapLegend.replace('{days}', formatDigits(data.days_in_month, lang))}
        </span>
        <div className="flex items-center gap-1.5 text-[10px]">
          <span>{t.heatmapLess}</span>
          <div className="w-3.5 h-3.5 rounded bg-secondary/40 border border-border/40" title="Zero spend" />
          <div className="w-3.5 h-3.5 rounded bg-cyan-950/60 border border-cyan-900/60" title="Low spend" />
          <div className="w-3.5 h-3.5 rounded bg-cyan-900/80 border border-cyan-700/80" title="Moderate spend" />
          <div className="w-3.5 h-3.5 rounded bg-cyan-600/90 border border-cyan-400" title="High spend" />
          <div className="w-3.5 h-3.5 rounded bg-accent border border-white shadow-glow-sm" title="Peak spend" />
          <span>{t.heatmapMore}</span>
        </div>
      </div>
    </div>
  );
};
