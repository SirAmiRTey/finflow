import React from 'react';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import echarts from '../lib/echarts';
import { SankeyDTO } from '../lib/api';
import { formatDigits } from '../lib/currency';
import { Language, translations } from '../lib/i18n';
import { THEME_COLORS } from '../lib/theme';

interface SankeyChartProps {
  data: SankeyDTO;
  lang?: Language;
}

export const SankeyChart: React.FC<SankeyChartProps> = ({ data, lang = 'en' }) => {
  const t = translations[lang];

  if (!data || data.nodes.length === 0 || data.links.length === 0) {
    return (
      <div className="h-64 sm:h-72 flex flex-col items-center justify-center text-muted text-xs gap-2">
        <p>{t.noSankeyData}</p>
        <span className="text-[11px] text-muted/80">
          {t.noSankeyDataSub}
        </span>
      </div>
    );
  }

  const coloredNodes = data.nodes.map((node) => {
    let itemColor: string = THEME_COLORS.chart.sankeyAccountNode;
    if (node.depth === 0) {
      itemColor = THEME_COLORS.chart.sankeyIncomeNode;
    } else if (node.depth === 2) {
      itemColor = THEME_COLORS.chart.sankeyExpenseNode;
    }
    return {
      name: node.name,
      itemStyle: {
        color: itemColor,
        borderRadius: 4,
      },
    };
  });

  const option = {
    backgroundColor: 'transparent',
    textStyle: {
      fontFamily: THEME_COLORS.fontFamily,
    },
    tooltip: {
      trigger: 'item',
      triggerOn: 'mousemove',
      backgroundColor: THEME_COLORS.chart.tooltipBg,
      borderColor: THEME_COLORS.chart.tooltipBorder,
      textStyle: {
        color: THEME_COLORS.chart.tooltipText,
        fontFamily: THEME_COLORS.fontFamily,
      },
      formatter: (params: any) => {
        const valFormatted = `${formatDigits(params.value.toLocaleString('en-US'), lang)} ${lang === 'fa' ? 'ک.ت' : 'k-Toman'}`;
        const dir = lang === 'fa' ? 'rtl' : 'ltr';
        if (params.dataType === 'edge') {
          return `<div dir="${dir}"><b>${params.data.source}</b> ➔ <b>${params.data.target}</b><br/>${t.sankeyFlowAmount}: <span style="color:${THEME_COLORS.accentText};font-weight:bold">${valFormatted}</span></div>`;
        }
        return `<div dir="${dir}"><b>${params.name}</b><br/>${t.sankeyVolume}: <span style="color:${THEME_COLORS.accentText};font-weight:bold">${valFormatted}</span></div>`;
      },
    },
    series: [
      {
        type: 'sankey',
        layout: 'none',
        left: lang === 'fa' ? 124 : 20,
        right: lang === 'fa' ? 20 : 124,
        top: 12,
        bottom: 12,
        emphasis: { focus: 'adjacency' },
        nodeAlign: lang === 'fa' ? 'right' : 'left',
        nodeWidth: 14,
        nodeGap: 12,
        lineStyle: {
          color: 'gradient',
          curveness: 0.5,
          opacity: 0.35,
        },
        label: {
          position: lang === 'fa' ? 'left' : 'right',
          color: THEME_COLORS.textSecondary,
          fontFamily: THEME_COLORS.fontFamily,
          fontSize: 11,
          width: 108,
          overflow: 'truncate',
        },
        data: coloredNodes,
        links: data.links,
      },
    ],
  };

  return <ReactEChartsCore echarts={echarts} option={option} style={{ height: '300px', width: '100%' }} />;
};
