import React from 'react';
import ReactECharts from 'echarts-for-react';
import { CategoryDonutDTO } from '../lib/api';
import { toPersianDigits } from '../lib/currency';

interface CategoryDonutChartProps {
  data: CategoryDonutDTO;
}

export const CategoryDonutChart: React.FC<CategoryDonutChartProps> = ({ data }) => {
  if (!data || !data.series || data.series.length === 0) {
    return (
      <div className="h-64 flex flex-col items-center justify-center text-muted-foreground text-xs gap-1">
        <p>هنوز هزینه‌ای در دسته‌بندی‌ها ثبت نشده است.</p>
      </div>
    );
  }

  const option = {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'item',
      backgroundColor: '#0E1223',
      borderColor: '#334155',
      textStyle: { color: '#F8FAFC', fontFamily: 'Vazirmatn, sans-serif' },
      formatter: (p: any) => {
        return `<div dir="rtl">
          <b>${p.name}</b><br/>
          مبلغ: <span style="color:#22C55E;font-weight:bold">${toPersianDigits(p.value)} ک.ت</span><br/>
          سهم: <b>${toPersianDigits(p.percent.toFixed(1))}٪</b>
        </div>`;
      },
    },
    legend: {
      orient: 'vertical',
      right: '2%',
      top: 'center',
      textStyle: { color: '#F8FAFC', fontFamily: 'Vazirmatn, sans-serif', fontSize: 12 },
      formatter: (name: string) => name,
    },
    series: [
      {
        name: 'دسته‌بندی مخارج',
        type: 'pie',
        radius: ['52%', '78%'],
        center: ['35%', '50%'],
        avoidLabelOverlap: true,
        itemStyle: {
          borderRadius: 8,
          borderColor: '#020617',
          borderWidth: 3,
        },
        label: {
          show: true,
          position: 'center',
          formatter: () => `{total|${toPersianDigits(data.total_formatted)}}\n{sub|مجموع مخارج ماه}`,
          rich: {
            total: {
              fontSize: 18,
              fontWeight: 'bold',
              color: '#F8FAFC',
              fontFamily: 'Vazirmatn, sans-serif',
            },
            sub: {
              fontSize: 11,
              color: '#94A3B8',
              fontFamily: 'Vazirmatn, sans-serif',
              padding: [4, 0, 0, 0],
            },
          },
        },
        data: data.series.map((item) => ({
          name: item.name,
          value: item.value,
          itemStyle: { color: item.color },
        })),
      },
    ],
  };

  return <ReactECharts option={option} style={{ height: '300px', width: '100%' }} />;
};
