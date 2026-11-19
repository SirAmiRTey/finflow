import React from 'react';
import ReactECharts from 'echarts-for-react';
import { SankeyDTO } from '../lib/api';
import { toPersianDigits } from '../lib/currency';

interface SankeyChartProps {
  data: SankeyDTO;
}

export const SankeyChart: React.FC<SankeyChartProps> = ({ data }) => {
  if (!data || data.nodes.length === 0 || data.links.length === 0) {
    return (
      <div className="h-72 flex flex-col items-center justify-center text-muted-foreground text-xs gap-2">
        <p>داده‌های جریان نقدینگی (درآمد به حساب‌ها به هزینه‌ها) برای این ماه کافی نیست.</p>
        <span className="text-[11px] text-muted-foreground/70">
          با ثبت چند تراکنش، نمودار سانکی جریان وجوه را نمایش خواهد داد.
        </span>
      </div>
    );
  }

  // Color mapping based on node type/depth
  const coloredNodes = data.nodes.map((node) => {
    let itemColor = '#38BDF8'; // Tier 2: Accounts (Sky)
    if (node.depth === 0) {
      itemColor = '#22C55E'; // Tier 1: Income (Emerald)
    } else if (node.depth === 2) {
      itemColor = '#F97316'; // Tier 3: Expenses (Orange)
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
      backgroundColor: '#0E1223',
      borderColor: '#334155',
      textStyle: {
        color: '#F8FAFC',
        fontFamily: 'Vazirmatn, sans-serif',
      },
      formatter: (params: any) => {
        const valFormatted = `${toPersianDigits(params.value.toLocaleString('en-US'))} ک.ت`;
        if (params.dataType === 'edge') {
          return `<div dir="rtl"><b>${params.data.source}</b> ➔ <b>${params.data.target}</b><br/>مبلغ جریان: <span style="color:#22C55E;font-weight:bold">${valFormatted}</span></div>`;
        }
        return `<div dir="rtl"><b>${params.name}</b><br/>حجم: <span style="color:#22C55E;font-weight:bold">${valFormatted}</span></div>`;
      },
    },
    series: [
      {
        type: 'sankey',
        layout: 'none',
        emphasis: { focus: 'adjacency' },
        nodeAlign: 'right',
        nodeWidth: 16,
        nodeGap: 14,
        lineStyle: {
          color: 'gradient',
          curveness: 0.5,
          opacity: 0.35,
        },
        label: {
          position: 'left',
          color: '#F8FAFC',
          fontFamily: 'Vazirmatn, sans-serif',
          fontSize: 12,
        },
        data: coloredNodes,
        links: data.links,
      },
    ],
  };

  return <ReactECharts option={option} style={{ height: '320px', width: '100%' }} />;
};
