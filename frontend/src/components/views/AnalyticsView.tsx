import React from 'react';
import { Activity, Calendar, PieChart, Flame, AlertTriangle } from 'lucide-react';
import {
  CategoryDonutDTO,
  CumulativeBurnDTO,
  getRangePeriodLabel,
  JalaliHeatmapDTO,
  OutlierDTO,
  SankeyDTO,
  TimeRange,
} from '../../lib/api';
import { Language, translations } from '../../lib/i18n';
import { SankeyChart } from '../SankeyChart';
import { CategoryDonutChart } from '../CategoryDonutChart';
import { JalaliHeatmapChart } from '../JalaliHeatmapChart';
import { CumulativeBurnChart } from '../CumulativeBurnChart';
import { OutliersWatchdog } from '../OutliersWatchdog';

export interface AnalyticsViewProps {
  lang: Language;
  range?: TimeRange;
  selectedYear: number;
  selectedMonth: number;
  sankeyData: SankeyDTO | null;
  categoryDonut: CategoryDonutDTO | null;
  heatmapData: JalaliHeatmapDTO | null;
  cumulativeBurnData: CumulativeBurnDTO | null;
  outliers: OutlierDTO[];
  onSelectCategory: (categoryId: string, categoryName: string) => void;
  onSelectDay: (day: number, year?: number, month?: number) => void;
  onSelectMonth?: (year: number, month: number) => void;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  lang,
  range = 'month',
  selectedYear,
  selectedMonth,
  sankeyData,
  categoryDonut,
  heatmapData,
  cumulativeBurnData,
  outliers,
  onSelectCategory,
  onSelectDay,
  onSelectMonth,
}) => {
  const t = translations[lang];
  const activePeriodLabel = getRangePeriodLabel(range, selectedYear, selectedMonth, lang);

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in">
      {/* Synchronized Period Header Bar */}
      <div className="card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-sm sm:text-base text-primary">{t.tabAnalytics}</h3>
          <p className="text-xs text-muted">
            {lang === 'fa'
              ? 'بر مبنای داده‌های اتمیک ریال، ارائه کیلوتومان و تقویم خورشیدی رسمی'
              : 'Atomic IRR ledger precision, k-Toman presentation & official Solar Hijri calendar'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span
            data-testid="analytics-period-badge"
            className="text-xs bg-accent-subtle text-accent-text px-3 py-1.5 rounded-full tabular-nums border border-accent-border font-semibold inline-flex items-center gap-1.5"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>{activePeriodLabel}</span>
          </span>
        </div>
      </div>

      {/* Grid 1: Sankey Flow & Category Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
        <div className="card p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-sm text-primary flex items-center gap-2">
              <Activity className="w-4 h-4 text-accent-text" />
              <span>{t.sankeyTitle}</span>
            </h4>
            <span className="text-[10px] text-muted hidden sm:inline">{t.sankeyDesc}</span>
          </div>
          {sankeyData && <SankeyChart data={sankeyData} lang={lang} />}
        </div>

        <div className="card p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-sm text-primary flex items-center gap-2">
              <PieChart className="w-4 h-4 text-accent-text" />
              <span>{t.donutTitle}</span>
            </h4>
            <span className="text-[10px] text-muted hidden sm:inline">{t.donutDesc}</span>
          </div>
          {categoryDonut && (
            <CategoryDonutChart
              data={categoryDonut}
              lang={lang}
              onSelectCategory={(categoryId, categoryName) =>
                onSelectCategory(categoryId, categoryName)
              }
            />
          )}
        </div>
      </div>

      {/* Grid 2: Jalali Calendar Heatmap */}
      <div className="card p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="font-bold text-sm text-primary flex items-center gap-2">
            <Calendar className="w-4 h-4 text-accent-text" />
            <span>{t.heatmapTitle}</span>
          </h4>
          <span className="text-[10px] text-muted tabular-nums hidden sm:inline">
            {t.heatmapDesc}
          </span>
        </div>
        {heatmapData && (
          <JalaliHeatmapChart
            data={heatmapData}
            lang={lang}
            onSelectDay={(day, year, month) => onSelectDay(day, year, month)}
            onSelectMonth={onSelectMonth}
          />
        )}
      </div>

      {/* Grid 3: Cumulative Burn vs Runway & Outliers Watchdog */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
        <div className="card p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-sm text-primary flex items-center gap-2">
              <Flame className="w-4 h-4 text-accent-text" />
              <span>{t.burnTitle}</span>
            </h4>
            <span className="text-[10px] text-muted hidden sm:inline">{t.burnDesc}</span>
          </div>
          {cumulativeBurnData && <CumulativeBurnChart data={cumulativeBurnData} lang={lang} />}
        </div>

        <div className="card p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-sm text-primary flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-expense-text" />
              <span>{t.outliersTitle}</span>
            </h4>
            <span className="text-[10px] text-muted hidden sm:inline">
              {t.outliersDesc}
            </span>
          </div>
          <OutliersWatchdog outliers={outliers} lang={lang} />
        </div>
      </div>
    </div>
  );
};
