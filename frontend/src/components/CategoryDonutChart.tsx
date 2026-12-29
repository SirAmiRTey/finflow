import React, { useState, useEffect } from 'react';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import echarts from '../lib/echarts';
import { CategoryDonutDTO } from '../lib/api';
import { formatDigits } from '../lib/currency';
import { Language, translations } from '../lib/i18n';
import { THEME_COLORS } from '../lib/theme';
import { resolveCalmCategoryHex } from './CategoryBadge';

interface CategoryDonutChartProps {
  data: CategoryDonutDTO;
  lang?: Language;
  onSelectCategory?: (categoryId: string, categoryName: string) => void;
}

export const CategoryDonutChart: React.FC<CategoryDonutChartProps> = ({
  data,
  lang = 'en',
  onSelectCategory,
}) => {
  const t = translations[lang];
  const [isMobile, setIsMobile] = useState<boolean>(() => typeof window !== 'undefined' && window.innerWidth < 640);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 640);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  if (!data || !data.series || data.series.length === 0) {
    return (
      <div className="h-64 flex flex-col items-center justify-center text-muted text-xs gap-1">
        <p>{t.noDonutData}</p>
      </div>
    );
  }

  const totalDisplay = lang === 'fa'
    ? data.total_formatted
    : `${data.total_ktoman.toLocaleString('en-US')} k-Toman`;

  const option = {
    backgroundColor: 'transparent',
    textStyle: {
      fontFamily: THEME_COLORS.fontFamily,
    },
    tooltip: {
      trigger: 'item',
      backgroundColor: THEME_COLORS.chart.tooltipBg,
      borderColor: THEME_COLORS.chart.tooltipBorder,
      textStyle: {
        color: THEME_COLORS.chart.tooltipText,
        fontFamily: THEME_COLORS.fontFamily,
      },
      formatter: (p: any) => {
        const dir = lang === 'fa' ? 'rtl' : 'ltr';
        const unit = lang === 'fa' ? 'ک.ت' : 'k-Toman';
        return `<div dir="${dir}">
          <b>${p.name}</b><br/>
          ${t.donutAmount}: <span style="color:${THEME_COLORS.accentText};font-weight:bold">${formatDigits(p.value.toLocaleString('en-US'), lang)} ${unit}</span><br/>
          ${t.donutShare}: <b>${formatDigits(p.percent.toFixed(1), lang)}%</b>
        </div>`;
      },
    },
    legend: isMobile
      ? {
          type: 'scroll',
          orient: 'horizontal',
          bottom: 0,
          left: 'center',
          textStyle: {
            color: THEME_COLORS.textMuted,
            fontFamily: THEME_COLORS.fontFamily,
            fontSize: 10,
          },
          formatter: (name: string) => name,
        }
      : {
          orient: 'vertical',
          right: lang === 'fa' ? '2%' : 'auto',
          left: lang === 'en' ? '68%' : 'auto',
          top: 'center',
          textStyle: {
            color: THEME_COLORS.textMuted,
            fontFamily: THEME_COLORS.fontFamily,
            fontSize: 11,
          },
          formatter: (name: string) => name,
        },
    series: [
      {
        name: t.donutTitle,
        type: 'pie',
        radius: isMobile ? ['44%', '68%'] : ['52%', '78%'],
        center: isMobile ? ['50%', '42%'] : [lang === 'fa' ? '35%' : '35%', '50%'],
        avoidLabelOverlap: true,
        itemStyle: {
          borderRadius: 8,
          borderColor: THEME_COLORS.bgSurface,
          borderWidth: 3,
        },
        label: {
          show: true,
          position: 'center',
          formatter: () => `{total|${totalDisplay}}\n{sub|${t.totalMonthExpense}}`,
          rich: {
            total: {
              fontSize: isMobile ? 14 : 16,
              fontWeight: 'bold',
              color: THEME_COLORS.textPrimary,
              fontFamily: THEME_COLORS.fontFamily,
            },
            sub: {
              fontSize: isMobile ? 9 : 10,
              color: THEME_COLORS.textMuted,
              fontFamily: THEME_COLORS.fontFamily,
              padding: [3, 0, 0, 0],
            },
          },
        },
        data: data.series.map((item) => ({
          name: item.name,
          value: item.value,
          categoryId: item.category_id ?? null,
          itemStyle: { color: resolveCalmCategoryHex(item.color, item.category_id || item.name) },
        })),
      },
    ],
  };

  const handleEvents = onSelectCategory
    ? {
        click: (params: { data?: { categoryId?: string | null; name?: string }; name?: string }) => {
          const catId = params?.data?.categoryId;
          if (catId) {
            onSelectCategory(catId, params?.data?.name || params?.name || '');
          }
        },
      }
    : undefined;

  return (
    <ReactEChartsCore
      echarts={echarts}
      option={option}
      onEvents={handleEvents}
      style={{ height: isMobile ? '310px' : '300px', width: '100%' }}
    />
  );
};
