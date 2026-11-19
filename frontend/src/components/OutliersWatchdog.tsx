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
      <div className="p-6 rounded-xl border border-dashed border-border/80 flex flex-col items-center justify-center text-center text-muted-foreground text-xs gap-2">
        <div className="w-8 h-8 rounded-full bg-accent/15 text-accent flex items-center justify-center">
          <ShieldCheck className="w-5 h-5 text-accent" />
        </div>
        <p className="font-semibold text-foreground">{t.noOutliersTitle}</p>
        <span>{t.noOutliersDesc}</span>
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
                {formatDigits(item.anomaly_multiplier, lang)} {t.anomalyMultiplier}
              </span>
            </div>

            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <Tag className="w-3 h-3" />
                <span>{item.category}</span>
              </span>
              <span className="flex items-center gap-1 font-mono">
                <Calendar className="w-3 h-3" />
                <span>{formatDigits(item.jalali_date, lang)}</span>
              </span>
              <span className="flex items-center gap-1 text-rose-400 font-semibold">
                <TrendingUp className="w-3 h-3" />
                <span>{t.shareOfTotal}: {formatDigits(item.percentage_of_total, lang)}%</span>
              </span>
            </div>
          </div>

          <div className="text-left">
            <span className="text-base font-bold font-mono text-rose-400 block">
              {formatKToman(item.amount_ktoman, false, true, lang)}
            </span>
            <span className="text-[10px] text-muted-foreground">{t.anomalySpike}</span>
          </div>
        </div>
      ))}
    </div>
  );
};
