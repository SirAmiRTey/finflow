import React from 'react';
import ReactECharts from 'echarts-for-react';
import { CategoryDonutDTO } from '../lib/api';
import { formatDigits } from '../lib/currency';
import { Language, translations } from '../lib/i18n';

interface CategoryDonutChartProps {
  data: CategoryDonutDTO;
  lang?: Language;
}

export const CategoryDonutChart: React.FC<CategoryDonutChartProps> = ({ data, lang = 'en' }) => {
  const t = translations[lang];

  if (!data || !data.series || data.series.length === 0) {
    return (
      <div className="h-64 flex flex-col items-center justify-center text-muted-foreground text-xs gap-1">
        <p>{t.noDonutData}</p>
      </div>
    );
  }

  const totalDisplay = lang === 'fa'
    ? data.total_formatted
    : `${data.total_ktoman.toLocaleString('en-US')} k-Toman`;

  const option = {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'item',
      backgroundColor: '#0F172A',
      borderColor: '#334155',
      textStyle: {
        color: '#F8FAFC',
        fontFamily: lang === 'fa' ? 'Vazirmatn, sans-serif' : 'Fira Sans, sans-serif',
      },
      formatter: (p: any) => {
        const dir = lang === 'fa' ? 'rtl' : 'ltr';
        const unit = lang === 'fa' ? 'ک.ت' : 'k-Toman';
        return `<div dir="${dir}">
          <b>${p.name}</b><br/>
          ${t.donutAmount}: <span style="color:#818CF8;font-weight:bold">${formatDigits(p.value.toLocaleString('en-US'), lang)} ${unit}</span><br/>
          ${t.donutShare}: <b>${formatDigits(p.percent.toFixed(1), lang)}%</b>
        </div>`;
      },
    },
    legend: {
      orient: 'vertical',
      right: lang === 'fa' ? '2%' : 'auto',
      left: lang === 'en' ? '68%' : 'auto',
      top: 'center',
      textStyle: {
        color: '#F8FAFC',
        fontFamily: lang === 'fa' ? 'Vazirmatn, sans-serif' : 'Fira Sans, sans-serif',
        fontSize: 11,
      },
      formatter: (name: string) => name,
    },
    series: [
      {
        name: t.donutTitle,
        type: 'pie',
        radius: ['52%', '78%'],
        center: [lang === 'fa' ? '35%' : '35%', '50%'],
        avoidLabelOverlap: true,
        itemStyle: {
          borderRadius: 8,
          borderColor: '#030712',
          borderWidth: 3,
        },
        label: {
          show: true,
          position: 'center',
          formatter: () => `{total|${totalDisplay}}\n{sub|${t.totalMonthExpense}}`,
          rich: {
            total: {
              fontSize: 16,
              fontWeight: 'bold',
              color: '#F8FAFC',
              fontFamily: 'monospace',
            },
            sub: {
              fontSize: 10,
              color: '#94A3B8',
              fontFamily: lang === 'fa' ? 'Vazirmatn, sans-serif' : 'Fira Sans, sans-serif',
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
    media: [
      {
        query: { maxWidth: 640 },
        option: {
          legend: {
            orient: 'horizontal',
            bottom: '0%',
            left: 'center',
            right: 'auto',
            top: 'auto',
          },
          series: [
            {
              center: ['50%', '42%'],
              radius: ['45%', '68%'],
            },
          ],
        },
      },
    ],
  };

  return <ReactECharts option={option} style={{ height: '320px', width: '100%' }} notMerge={true} lazyUpdate={true} />;
};
