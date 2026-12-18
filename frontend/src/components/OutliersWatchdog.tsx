import React from 'react';
import { AlertTriangle, TrendingUp, Calendar, Tag, ShieldCheck } from 'lucide-react';
import { OutlierDTO } from '../lib/api';
import { formatDigits, formatKToman } from '../lib/currency';
import { Language, translations } from '../lib/i18n';

interface OutliersWatchdogProps {
  outliers: OutlierDTO[];
  lang?: Language;
}

export const OutliersWatchdog: React.FC<OutliersWatchdogProps> = ({ outliers, lang = 'en' }) => {
  const t = translations[lang];

  if (!outliers || outliers.length === 0) {
    return (
      <div className="p-6 rounded-xl border border-dashed border-default flex flex-col items-center justify-center text-center text-muted text-xs gap-2">
        <div className="w-8 h-8 rounded-full bg-accent-subtle border border-accent-border text-accent-text flex items-center justify-center">
          <ShieldCheck className="w-5 h-5 text-accent-text" />
        </div>
        <p className="font-semibold text-primary">{t.noOutliersTitle}</p>
        <span>{t.noOutliersDesc}</span>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {outliers.map((item) => (
        <div
          key={item.id}
          className="p-4 rounded-xl bg-surface border border-expense-border hover:border-strong transition-colors flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-expense-subtle border border-expense-border text-expense-text">
                <AlertTriangle className="w-4 h-4" />
              </span>
              <h4 className="font-bold text-sm text-primary">{item.title}</h4>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-expense-subtle text-expense-text font-bold border border-expense-border">
                {formatDigits(item.anomaly_multiplier, lang)} {t.anomalyMultiplier}
              </span>
            </div>

            <div className="flex items-center gap-4 text-xs text-muted">
              <span className="flex items-center gap-1">
                <Tag className="w-3 h-3" />
                <span>{item.category}</span>
              </span>
              <span className="flex items-center gap-1 tabular-nums">
                <Calendar className="w-3 h-3" />
                <span>{formatDigits(item.jalali_date, lang)}</span>
              </span>
              <span className="flex items-center gap-1 text-expense-text font-semibold tabular-nums">
                <TrendingUp className="w-3 h-3" />
                <span>{t.shareOfTotal}: {formatDigits(item.percentage_of_total, lang)}%</span>
              </span>
            </div>
          </div>

          <div className="text-left">
            <span className="text-base font-bold tabular-nums text-expense-text block">
              {formatKToman(item.amount_ktoman, false, true, lang)}
            </span>
            <span className="text-[10px] text-muted">{t.anomalySpike}</span>
          </div>
        </div>
      ))}
    </div>
  );
};
