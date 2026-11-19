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
      <div className="h-64 sm:h-72 flex flex-col items-center justify-center text-muted-foreground text-xs gap-2">
        <p>{t.noSankeyData}</p>
        <span className="text-[11px] text-muted-foreground/70">
          {t.noSankeyDataSub}
        </span>
      </div>
    );
  }

  // 60-30-10 Cyber Cyan & Slate Architecture
  const coloredNodes = data.nodes.map((node) => {
    let itemColor = '#0284C7'; // Tier 2: Accounts / Liquid Pools (Titanium Blue)
    if (node.depth === 0) {
      itemColor = '#00F0FF'; // Tier 1: Income / Inflows (Hyper Cyber Cyan)
    } else if (node.depth === 2) {
      itemColor = '#F43F5E'; // Tier 3: Expenses (Rose Coral)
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
      backgroundColor: '#0D1424',
      borderColor: '#1E2B45',
      textStyle: {
        color: '#F8FAFC',
        fontFamily: lang === 'fa' ? 'Vazirmatn, sans-serif' : 'Fira Sans, sans-serif',
      },
      formatter: (params: any) => {
        const valFormatted = `${formatDigits(params.value.toLocaleString('en-US'), lang)} ${lang === 'fa' ? 'ک.ت' : 'k-Toman'}`;
        const dir = lang === 'fa' ? 'rtl' : 'ltr';
        if (params.dataType === 'edge') {
          return `<div dir="${dir}"><b>${params.data.source}</b> ➔ <b>${params.data.target}</b><br/>${t.sankeyFlowAmount}: <span style="color:#00F0FF;font-weight:bold">${valFormatted}</span></div>`;
        }
        return `<div dir="${dir}"><b>${params.name}</b><br/>${t.sankeyVolume}: <span style="color:#00F0FF;font-weight:bold">${valFormatted}</span></div>`;
      },
    },
    series: [
      {
        type: 'sankey',
        layout: 'none',
        emphasis: { focus: 'adjacency' },
        nodeAlign: lang === 'fa' ? 'right' : 'left',
        nodeWidth: 14,
        nodeGap: 12,
        lineStyle: {
          color: 'gradient',
          curveness: 0.5,
          opacity: 0.4,
        },
        label: {
          position: lang === 'fa' ? 'left' : 'right',
          color: '#F8FAFC',
          fontFamily: lang === 'fa' ? 'Vazirmatn, sans-serif' : 'Fira Sans, sans-serif',
          fontSize: 11,
        },
        data: coloredNodes,
        links: data.links,
      },
    ],
  };

  return <ReactECharts option={option} style={{ height: '300px', width: '100%' }} />;
};
