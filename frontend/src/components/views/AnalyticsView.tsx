import React, { useMemo } from 'react';
import { Activity, Calendar, PieChart, Flame, AlertTriangle } from 'lucide-react';
import {
  CategoryDonutDTO,
  CumulativeBurnDTO,
  JalaliHeatmapDTO,
  OutlierDTO,
  SankeyDTO,
} from '../../lib/api';
import { formatDigits } from '../../lib/currency';
import {
  formatJalaliMonthName,
  JALALI_MONTH_NAMES_EN,
  JALALI_MONTH_NAMES_FA,
} from '../../lib/jalali';
import { Language, translations } from '../../lib/i18n';
import { SankeyChart } from '../SankeyChart';
import { CategoryDonutChart } from '../CategoryDonutChart';
import { JalaliHeatmapChart } from '../JalaliHeatmapChart';
import { CumulativeBurnChart } from '../CumulativeBurnChart';
import { OutliersWatchdog } from '../OutliersWatchdog';
import { getDynamicJalaliYears } from '../layout/Navbar';

export interface AnalyticsViewProps {
  lang: Language;
  selectedYear: number;
  selectedMonth: number;
  onChangeYear: (year: number) => void;
  onChangeMonth: (month: number) => void;
  sankeyData: SankeyDTO | null;
  categoryDonut: CategoryDonutDTO | null;
  heatmapData: JalaliHeatmapDTO | null;
  cumulativeBurnData: CumulativeBurnDTO | null;
  outliers: OutlierDTO[];
  onSelectCategory: (categoryId: string, categoryName: string) => void;
  onSelectDay: (day: number) => void;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  lang,
  selectedYear,
  selectedMonth,
  onChangeYear,
  onChangeMonth,
  sankeyData,
  categoryDonut,
  heatmapData,
  cumulativeBurnData,
  outliers,
  onSelectCategory,
  onSelectDay,
}) => {
  const t = translations[lang];
  const monthNames = lang === 'fa' ? JALALI_MONTH_NAMES_FA : JALALI_MONTH_NAMES_EN;
  const jalaliYears = useMemo(() => getDynamicJalaliYears(), []);

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in">
      {/* Dynamic Jalali Period Header Bar */}
      <div className="card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gradient-to-r from-card via-card to-accent/5">
        <div>
          <h3 className="font-bold text-sm sm:text-base text-foreground">{t.tabAnalytics}</h3>
          <p className="text-xs text-muted-foreground">
            {lang === 'fa'
              ? 'بر مبنای داده‌های اتمیک ریال، ارائه کیلوتومان و تقویم خورشیدی رسمی'
              : 'Atomic IRR ledger precision, k-Toman presentation & official Solar Hijri calendar'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-secondary/60 border border-border rounded-lg px-2.5 py-1 text-xs text-muted-foreground">
            <Calendar className="w-3.5 h-3.5 me-1.5 text-accent" />
            <select
              aria-label={`${t.tabAnalytics} Month`}
              value={selectedMonth}
              onChange={(e) => onChangeMonth(Number(e.target.value))}
              className="bg-transparent text-foreground font-semibold focus:outline-none cursor-pointer text-xs"
            >
              {monthNames.map((name, idx) => (
                <option key={name} value={idx + 1} className="bg-card text-foreground">
                  {name}
                </option>
              ))}
            </select>
            <select
              aria-label={`${t.tabAnalytics} Year`}
              value={selectedYear}
              onChange={(e) => onChangeYear(Number(e.target.value))}
              className="bg-transparent text-foreground font-mono font-semibold focus:outline-none cursor-pointer ms-1 text-xs"
            >
              {jalaliYears.map((yr) => (
                <option key={yr} value={yr} className="bg-card text-foreground">
                  {formatDigits(yr, lang)}
                </option>
              ))}
            </select>
          </div>
          <span className="text-xs bg-accent/15 text-accent px-3 py-1 rounded-full font-mono border border-accent/30 font-bold">
            {formatJalaliMonthName(selectedYear, selectedMonth, lang)}
          </span>
        </div>
      </div>

      {/* Grid 1: Sankey Flow & Category Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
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

        <div className="card p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
              <PieChart className="w-4 h-4 text-accent" />
              <span>{t.donutTitle}</span>
            </h4>
            <span className="text-[10px] text-muted-foreground hidden sm:inline">{t.donutDesc}</span>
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
          <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
            <Calendar className="w-4 h-4 text-accent" />
            <span>{t.heatmapTitle}</span>
          </h4>
          <span className="text-[10px] text-muted-foreground font-mono hidden sm:inline">
            {t.heatmapDesc}
          </span>
        </div>
        {heatmapData && (
          <JalaliHeatmapChart
            data={heatmapData}
            lang={lang}
            onSelectDay={(day) => onSelectDay(day)}
          />
        )}
      </div>

      {/* Grid 3: Cumulative Burn vs Runway & Outliers Watchdog */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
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

        <div className="card p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400" />
              <span>{t.outliersTitle}</span>
            </h4>
            <span className="text-[10px] text-muted-foreground hidden sm:inline">
              {t.outliersDesc}
            </span>
          </div>
          <OutliersWatchdog outliers={outliers} lang={lang} />
        </div>
      </div>
    </div>
  );
};
