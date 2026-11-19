import React from 'react';
import ReactECharts from 'echarts-for-react';
import { SankeyDTO } from '../lib/api';
import { formatDigits } from '../lib/currency';
import { Language, translations } from '../lib/i18n';

interface SankeyChartProps {
  data: SankeyDTO;
  lang?: Language;
}

export const SankeyChart: React.FC<SankeyChartProps> = ({ data, lang = 'en' }) => {
  const t = translations[lang];

  if (!data || data.nodes.length === 0 || data.links.length === 0) {
    return (
      <div className="h-72 flex flex-col items-center justify-center text-muted-foreground text-xs gap-2">
        <p>{t.noSankeyData}</p>
        <span className="text-[11px] text-muted-foreground/70">
          {t.noSankeyDataSub}
        </span>
      </div>
    );
  }

  // Modern Electric Indigo / Neo-Cyan / Mint / Rose color mapping
  const coloredNodes = data.nodes.map((node) => {
    let itemColor = '#06B6D4'; // Tier 2: Accounts (Neo-Cyan)
    if (node.depth === 0) {
      itemColor = '#6366F1'; // Tier 1: Income / Inflows (Electric Indigo)
    } else if (node.depth === 2) {
      itemColor = '#F43F5E'; // Tier 3: Expenses (Rose Outflow)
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
    tooltip: {
      trigger: 'item',
      triggerOn: 'mousemove',
      backgroundColor: '#0F172A',
      borderColor: '#334155',
      textStyle: {
        color: '#F8FAFC',
        fontFamily: lang === 'fa' ? 'Vazirmatn, sans-serif' : 'Fira Sans, sans-serif',
      },
      formatter: (params: any) => {
        const valFormatted = `${formatDigits(params.value.toLocaleString('en-US'), lang)} ${lang === 'fa' ? 'ک.ت' : 'k-Toman'}`;
        const dir = lang === 'fa' ? 'rtl' : 'ltr';
        if (params.dataType === 'edge') {
          return `<div dir="${dir}"><b>${params.data.source}</b> ➔ <b>${params.data.target}</b><br/>${t.sankeyFlowAmount}: <span style="color:#818CF8;font-weight:bold">${valFormatted}</span></div>`;
        }
        return `<div dir="${dir}"><b>${params.name}</b><br/>${t.sankeyVolume}: <span style="color:#818CF8;font-weight:bold">${valFormatted}</span></div>`;
      },
    },
    series: [
      {
        type: 'sankey',
        layout: 'none',
        emphasis: { focus: 'adjacency' },
        nodeAlign: lang === 'fa' ? 'right' : 'left',
        nodeWidth: 16,
        nodeGap: 14,
        lineStyle: {
          color: 'gradient',
          curveness: 0.5,
          opacity: 0.35,
        },
        label: {
          position: lang === 'fa' ? 'left' : 'right',
          color: '#F8FAFC',
          fontFamily: lang === 'fa' ? 'Vazirmatn, sans-serif' : 'Fira Sans, sans-serif',
          fontSize: 12,
        },
        data: coloredNodes,
        links: data.links,
      },
    ],
  };

  return <ReactECharts option={option} style={{ height: '320px', width: '100%' }} />;
};
