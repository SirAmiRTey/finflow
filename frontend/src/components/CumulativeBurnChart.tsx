import React, { useState, useEffect } from 'react';
import ReactECharts from 'echarts-for-react';
import { CumulativeBurnDTO } from '../lib/api';
import { formatDigits } from '../lib/currency';
import { Language, translations } from '../lib/i18n';
import { THEME_COLORS } from '../lib/theme';

interface CumulativeBurnChartProps {
  data: CumulativeBurnDTO;
  lang?: Language;
}

export const CumulativeBurnChart: React.FC<CumulativeBurnChartProps> = ({ data, lang = 'en' }) => {
  const t = translations[lang];
  const [isMobile, setIsMobile] = useState<boolean>(() => typeof window !== 'undefined' && window.innerWidth < 640);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 640);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  if (!data || !data.days) {
    return <div className="text-xs text-muted">{t.noBurnData}</div>;
  }

  const unit = lang === 'fa' ? 'ک.ت' : 'k-Toman';

  const option = {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      backgroundColor: THEME_COLORS.chart.tooltipBg,
      borderColor: THEME_COLORS.chart.tooltipBorder,
      textStyle: {
        color: THEME_COLORS.chart.tooltipText,
        fontFamily: lang === 'fa' ? 'Vazirmatn, sans-serif' : 'Fira Sans, sans-serif',
      },
      formatter: (params: any[]) => {
        const dir = lang === 'fa' ? 'rtl' : 'ltr';
        let text = `<div dir="${dir}" style="font-weight:bold;margin-bottom:4px;">${t.dayLabel} ${formatDigits(params[0].name.replace(/[^0-9]/g, ''), lang)}</div>`;
        params.forEach((p) => {
          if (p.value !== null && p.value !== undefined) {
            text += `<div dir="${dir}" style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
              <span>${p.marker} ${p.seriesName}:</span>
              <span style="font-family:monospace;font-weight:bold">${formatDigits(p.value, lang)} ${unit}</span>
            </div>`;
          }
        });
        return text;
      },
    },
    legend: {
      data: [t.actualSpendLegend, t.idealSpendLegend, t.projectedSpendLegend],
      textStyle: {
        color: THEME_COLORS.textMuted,
        fontFamily: lang === 'fa' ? 'Vazirmatn, sans-serif' : 'Fira Sans, sans-serif',
        fontSize: isMobile ? 10 : 12,
      },
      top: 0,
      left: 'center',
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '5%',
      top: isMobile ? '20%' : '15%',
      containLabel: true,
    },
    xAxis: {
      type: 'category',
      data: data.days.map((d) => `${t.dayLabel} ${d}`),
      axisLine: { lineStyle: { color: THEME_COLORS.chart.axisLine } },
      axisLabel: {
        color: THEME_COLORS.textMuted,
        fontFamily: lang === 'fa' ? 'Vazirmatn, sans-serif' : 'Fira Sans, sans-serif',
        interval: isMobile ? 4 : 2,
        formatter: (v: string) => formatDigits(v.replace(/[^0-9]/g, ''), lang),
      },
    },
    yAxis: {
      type: 'value',
      splitLine: { lineStyle: { color: THEME_COLORS.chart.splitLine } },
      axisLabel: {
        color: THEME_COLORS.textMuted,
        fontFamily: lang === 'fa' ? 'Vazirmatn, sans-serif' : 'Fira Sans, sans-serif',
        formatter: (v: number) => `${formatDigits(v, lang)} ${unit}`,
      },
    },
    series: [
      {
        name: t.actualSpendLegend,
        type: 'line',
        smooth: true,
        data: data.actual_spend,
        lineStyle: { color: THEME_COLORS.chart.actualLine, width: 3 },
        itemStyle: { color: THEME_COLORS.chart.actualLine },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: THEME_COLORS.chart.actualAreaStart },
              { offset: 1, color: THEME_COLORS.chart.actualAreaEnd },
            ],
          },
        },
      },
      {
        name: t.idealSpendLegend,
        type: 'line',
        data: data.ideal_spend,
        lineStyle: { color: THEME_COLORS.chart.idealLine, type: 'dashed', width: 2 },
        itemStyle: { color: THEME_COLORS.chart.idealLine },
      },
      {
        name: t.projectedSpendLegend,
        type: 'line',
        data: data.projected_spend,
        lineStyle: { color: THEME_COLORS.chart.projectedLine, type: 'dotted', width: 2 },
        itemStyle: { color: THEME_COLORS.chart.projectedLine },
      },
    ],
  };

  return <ReactECharts option={option} style={{ height: '300px', width: '100%' }} />;
};
