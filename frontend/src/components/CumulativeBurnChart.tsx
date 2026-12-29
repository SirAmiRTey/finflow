import React, { useState, useEffect } from 'react';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import echarts from '../lib/echarts';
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
    textStyle: {
      fontFamily: THEME_COLORS.fontFamily,
    },
    tooltip: {
      trigger: 'axis',
      backgroundColor: THEME_COLORS.chart.tooltipBg,
      borderColor: THEME_COLORS.chart.tooltipBorder,
      textStyle: {
        color: THEME_COLORS.chart.tooltipText,
        fontFamily: THEME_COLORS.fontFamily,
      },
      formatter: (params: any[]) => {
        const dir = lang === 'fa' ? 'rtl' : 'ltr';
        const rawName = String(params[0]?.name ?? '');
        const headerLabel = rawName.includes('/')
          ? formatDigits(rawName, lang)
          : `${t.dayLabel} ${formatDigits(rawName.replace(/[^0-9]/g, ''), lang)}`;
        let text = `<div dir="${dir}" style="font-weight:bold;margin-bottom:4px;">${headerLabel}</div>`;
        params.forEach((p) => {
          if (p.value !== null && p.value !== undefined) {
            text += `<div dir="${dir}" style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
              <span>${p.marker} ${p.seriesName}:</span>
              <span style="font-variant-numeric:tabular-nums;font-weight:bold">${formatDigits(p.value, lang)} ${unit}</span>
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
        fontFamily: THEME_COLORS.fontFamily,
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
      data: data.days,
      axisLine: { lineStyle: { color: THEME_COLORS.chart.axisLine } },
      axisLabel: {
        color: THEME_COLORS.textMuted,
        fontFamily: THEME_COLORS.fontFamily,
        interval: isMobile ? 4 : 2,
        formatter: (v: string) => formatDigits(v, lang),
      },
    },
    yAxis: {
      type: 'value',
      splitLine: { lineStyle: { color: THEME_COLORS.chart.splitLine } },
      axisLabel: {
        color: THEME_COLORS.textMuted,
        fontFamily: THEME_COLORS.fontFamily,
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

  return <ReactEChartsCore echarts={echarts} option={option} style={{ height: '300px', width: '100%' }} />;
};
