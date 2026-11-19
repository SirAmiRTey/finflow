import React from 'react';
import ReactECharts from 'echarts-for-react';
import { CumulativeBurnDTO } from '../lib/api';
import { toPersianDigits } from '../lib/currency';

interface CumulativeBurnChartProps {
  data: CumulativeBurnDTO;
}

export const CumulativeBurnChart: React.FC<CumulativeBurnChartProps> = ({ data }) => {
  if (!data || !data.days) {
    return <div className="text-xs text-muted-foreground">اطلاعات سوخت بودجه در دسترس نیست.</div>;
  }

  const option = {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      backgroundColor: '#0E1223',
      borderColor: '#334155',
      textStyle: {
        color: '#F8FAFC',
        fontFamily: 'Vazirmatn, sans-serif',
      },
      formatter: (params: any[]) => {
        let text = `<div dir="rtl" style="font-weight:bold;margin-bottom:4px;">روز ${toPersianDigits(params[0].name)}</div>`;
        params.forEach((p) => {
          if (p.value !== null && p.value !== undefined) {
            text += `<div dir="rtl" style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
              <span>${p.marker} ${p.seriesName}:</span>
              <span style="font-family:monospace;font-weight:bold">${toPersianDigits(p.value)} ک.ت</span>
            </div>`;
          }
        });
        return text;
      },
    },
    legend: {
      data: ['مخارج واقعی تجمعی', 'خط بودجه ایده‌آل', 'پیش‌بینی با شیب فعلی'],
      textStyle: { color: '#94A3B8', fontFamily: 'Vazirmatn, sans-serif' },
      top: 0,
      left: 'center',
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '5%',
      top: '15%',
      containLabel: true,
    },
    xAxis: {
      type: 'category',
      data: data.days.map((d) => `روز ${d}`),
      axisLine: { lineStyle: { color: '#334155' } },
      axisLabel: {
        color: '#94A3B8',
        fontFamily: 'Vazirmatn, sans-serif',
        formatter: (v: string) => toPersianDigits(v.replace('روز ', '')),
      },
    },
    yAxis: {
      type: 'value',
      splitLine: { lineStyle: { color: '#1E293B' } },
      axisLabel: {
        color: '#94A3B8',
        fontFamily: 'Vazirmatn, sans-serif',
        formatter: (v: number) => `${toPersianDigits(v)} ک.ت`,
      },
    },
    series: [
      {
        name: 'مخارج واقعی تجمعی',
        type: 'line',
        smooth: true,
        data: data.actual_spend,
        lineStyle: { color: '#22C55E', width: 3 },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(34, 197, 94, 0.35)' },
              { offset: 1, color: 'rgba(34, 197, 94, 0.0)' },
            ],
          },
        },
      },
      {
        name: 'خط بودجه ایده‌آل',
        type: 'line',
        data: data.ideal_spend,
        lineStyle: { color: '#64748B', type: 'dashed', width: 2 },
      },
      {
        name: 'پیش‌بینی با شیب فعلی',
        type: 'line',
        data: data.projected_spend,
        lineStyle: { color: '#F59E0B', type: 'dotted', width: 2.5 },
      },
    ],
  };

  return <ReactECharts option={option} style={{ height: '320px', width: '100%' }} />;
};
