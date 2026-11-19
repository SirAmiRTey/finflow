import React, { useState, useEffect } from 'react';
import ReactECharts from 'echarts-for-react';
import { CumulativeBurnDTO } from '../lib/api';
import { formatDigits } from '../lib/currency';
import { Language, translations } from '../lib/i18n';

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
    return <div className="text-xs text-muted-foreground">{t.noBurnData}</div>;
  }

  const unit = lang === 'fa' ? 'ک.ت' : 'k-Toman';

  const option = {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      backgroundColor: '#0D1424',
      borderColor: '#1E2B45',
      textStyle: {
        color: '#F8FAFC',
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
        color: '#8B9BB4',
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
      axisLine: { lineStyle: { color: '#1E2B45' } },
      axisLabel: {
        color: '#8B9BB4',
        fontFamily: lang === 'fa' ? 'Vazirmatn, sans-serif' : 'Fira Sans, sans-serif',
        interval: isMobile ? 4 : 2,
        formatter: (v: string) => formatDigits(v.replace(/[^0-9]/g, ''), lang),
      },
    },
    yAxis: {
      type: 'value',
      splitLine: { lineStyle: { color: '#141D30' } },
      axisLabel: {
        color: '#8B9BB4',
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
        lineStyle: { color: '#00F0FF', width: 3 },
        itemStyle: { color: '#00F0FF' },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(0, 240, 255, 0.35)' },
              { offset: 1, color: 'rgba(0, 240, 255, 0.0)' },
            ],
          },
        },
      },
      {
        name: t.idealSpendLegend,
        type: 'line',
        data: data.ideal_spend,
        lineStyle: { color: '#475569', type: 'dashed', width: 2 },
      },
      {
        name: t.projectedSpendLegend,
        type: 'line',
        data: data.projected_spend,
        lineStyle: { color: '#F43F5E', type: 'dotted', width: 2 },
      },
    ],
  };

  return <ReactECharts option={option} style={{ height: '300px', width: '100%' }} />;
};
