import React, { useState, useMemo, useEffect } from 'react';
import { JalaliHeatmapDTO } from '../lib/api';
import { formatDigits, formatKToman } from '../lib/currency';
import { Language, translations } from '../lib/i18n';
import { THEME_COLORS } from '../lib/theme';
import { Calendar, Eye } from 'lucide-react';

interface JalaliHeatmapChartProps {
  data: JalaliHeatmapDTO;
  lang?: Language;
  onSelectDay?: (day: number) => void;
}

export const JalaliHeatmapChart: React.FC<JalaliHeatmapChartProps> = ({
  data,
  lang = 'en',
  onSelectDay,
}) => {
  const t = translations[lang];
  const dailyData = useMemo(() => data?.daily_data ?? [], [data]);

  const maxSpend = useMemo(() => {
    if (dailyData.length === 0) return 50;
    return Math.max(...dailyData.map((d) => d.amount_ktoman), 50);
  }, [dailyData]);

  // Find day with highest spend for initial active day
  const defaultDay = useMemo(() => {
    if (dailyData.length === 0) return 1;
    const highest = [...dailyData].sort((a, b) => b.amount_ktoman - a.amount_ktoman)[0];
    return highest?.day || dailyData[0]?.day || 1;
  }, [dailyData]);

  const [activeDayNumber, setActiveDayNumber] = useState<number>(defaultDay);

  useEffect(() => {
    setActiveDayNumber(defaultDay);
  }, [data?.jalali_year, data?.jalali_month, defaultDay]);

  const activeDayData = useMemo(() => {
    if (dailyData.length === 0) return null;
    return dailyData.find((d) => d.day === activeDayNumber) || dailyData[0];
  }, [dailyData, activeDayNumber]);

  if (!data || dailyData.length === 0 || !activeDayData) {
    return <div className="text-xs text-muted p-4 text-center">{t.noBurnData}</div>;
  }

  const handleDayClick = (day: number) => {
    setActiveDayNumber(day);
    onSelectDay?.(day);
  };

  const getHeatmapBucket = (amount: number) => {
    if (amount === 0) return THEME_COLORS.heatmap.zero;
    const ratio = amount / maxSpend;
    if (ratio < 0.25) return THEME_COLORS.heatmap.low;
    if (ratio < 0.5) return THEME_COLORS.heatmap.moderate;
    if (ratio < 0.75) return THEME_COLORS.heatmap.high;
    return THEME_COLORS.heatmap.peak;
  };

  const unit = lang === 'fa' ? 'ک.ت' : 'k-Toman';

  return (
    <div className="space-y-4">
      {/* Interactive Active Day Inspector Banner */}
      <div className="p-3 sm:p-4 rounded-xl bg-elevated border border-subtle flex items-center justify-between gap-3 transition-colors">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-accent-subtle border border-accent-border text-accent-text flex items-center justify-center flex-shrink-0">
            <Calendar className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm font-bold text-primary truncate">
                {t.dayLabel} {formatDigits(activeDayData.day, lang)}
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-accent-subtle text-accent-text font-mono border border-accent-border font-semibold">
                {formatDigits(activeDayData.count, lang)} {t.txCount}
              </span>
            </div>
            <p className="text-[10px] sm:text-[11px] text-muted truncate">
              {activeDayData.amount_ktoman > 0
                ? `${t.amountLabel}: ${formatKToman(activeDayData.amount_ktoman, false, true, lang)}`
                : (lang === 'fa' ? 'بدون هزینه در این روز' : 'Zero spend on this day')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-shrink-0">
          <div className="text-end">
            <span className="text-sm sm:text-base font-bold font-mono text-accent-text block">
              {formatKToman(activeDayData.amount_ktoman, false, true, lang)}
            </span>
            <span className="text-[9px] text-muted">
              {activeDayData.amount_ktoman >= maxSpend * 0.75
                ? (lang === 'fa' ? 'روز اوج مخارج' : 'Peak Spending')
                : activeDayData.amount_ktoman > 0
                ? (lang === 'fa' ? 'عادی' : 'Normal')
                : (lang === 'fa' ? 'روز آرام' : 'Quiet')}
            </span>
          </div>
          {onSelectDay && (
            <button
              type="button"
              onClick={() => onSelectDay(activeDayData.day)}
              className="px-2.5 py-1.5 rounded-lg bg-accent-subtle hover:bg-hover border border-accent-border text-accent-text text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{t.dayInspectorInspectBtn}</span>
            </button>
          )}
        </div>
      </div>

      {/* Adaptive Calendar Grid */}
      <div>
        {/* Mobile View: 7-column Calendar Touch Grid */}
        <div className="grid grid-cols-7 gap-1.5 sm:hidden">
          {dailyData.map((item) => {
            const isSelected = item.day === activeDayNumber;
            const bucket = getHeatmapBucket(item.amount_ktoman);

            return (
              <button
                key={item.day}
                type="button"
                onClick={() => handleDayClick(item.day)}
                style={{
                  backgroundColor: bucket.bg,
                  borderColor: isSelected ? THEME_COLORS.accentText : bucket.border,
                  color: bucket.text,
                }}
                className={`h-11 rounded-lg border flex flex-col items-center justify-center p-1 transition-transform active:scale-95 cursor-pointer relative ${
                  isSelected ? 'ring-2 ring-ring' : ''
                }`}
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
              </button>
            );
          })}
        </div>

        {/* Desktop View: Full Expanded Multi-Column Tiles */}
        <div className="hidden sm:grid sm:grid-cols-10 md:grid-cols-11 gap-2">
          {dailyData.map((item) => {
            const isSelected = item.day === activeDayNumber;
            const bucket = getHeatmapBucket(item.amount_ktoman);

            return (
              <button
                key={item.day}
                type="button"
                onClick={() => handleDayClick(item.day)}
                style={{
                  backgroundColor: bucket.bg,
                  borderColor: isSelected ? THEME_COLORS.accentText : bucket.border,
                  color: bucket.text,
                }}
                className={`p-2.5 rounded-xl border flex flex-col justify-between transition-all hover:brightness-110 active:scale-95 cursor-pointer min-h-[72px] text-start ${
                  isSelected ? 'ring-2 ring-ring shadow-md' : ''
                }`}
                title={`${t.dayLabel} ${item.day}: ${item.amount_ktoman} ${unit} (${item.count} ${t.txCount})`}
              >
                <div className="flex items-center justify-between w-full text-[11px] font-bold">
                  <span>{t.dayLabel} {formatDigits(item.day, lang)}</span>
                  {item.count > 0 && (
                    <span
                      className="text-[9px] px-1 rounded-full font-mono border"
                      style={{
                        backgroundColor: THEME_COLORS.bgCanvas,
                        borderColor: bucket.border,
                        color: THEME_COLORS.textSecondary,
                      }}
                    >
                      {formatDigits(item.count, lang)}
                    </span>
                  )}
                </div>
                <div className="mt-1 text-start w-full">
                  <span className="text-xs font-mono font-bold block truncate">
                    {item.amount_ktoman > 0 ? formatDigits(item.amount_ktoman, lang) : formatDigits(0, lang)}
                  </span>
                  <span className="text-[9px] opacity-85">{unit}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Calm Cobalt Heatmap Legend */}
      <div className="flex items-center justify-between text-xs text-muted pt-2 border-t border-separator">
        <span className="text-[11px] sm:text-xs">
          {t.heatmapLegend.replace('{days}', formatDigits(data.days_in_month, lang))}
        </span>
        <div className="flex items-center gap-1.5 text-[10px]">
          <span>{t.heatmapLess}</span>
          {(
            [
              { bucket: THEME_COLORS.heatmap.zero, title: 'Zero spend' },
              { bucket: THEME_COLORS.heatmap.low, title: 'Low spend' },
              { bucket: THEME_COLORS.heatmap.moderate, title: 'Moderate spend' },
              { bucket: THEME_COLORS.heatmap.high, title: 'High spend' },
              { bucket: THEME_COLORS.heatmap.peak, title: 'Peak spend' },
            ] as const
          ).map(({ bucket, title }) => (
            <div
              key={title}
              className="w-3.5 h-3.5 rounded border"
              style={{ backgroundColor: bucket.bg, borderColor: bucket.border }}
              title={title}
            />
          ))}
          <span>{t.heatmapMore}</span>
        </div>
      </div>
    </div>
  );
};
