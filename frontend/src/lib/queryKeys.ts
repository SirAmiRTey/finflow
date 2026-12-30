import { TimeRange } from './api';

export const queryKeys = {
  authConfig: ['auth', 'config'] as const,
  accounts: ['accounts'] as const,
  categories: ['categories'] as const,
  balanceSheet: ['balanceSheet'] as const,
  debts: ['debts'] as const,
  alerts: ['alerts'] as const,
  budgets: (year: number, month: number) => ['budgets', year, month] as const,
  budgetRunway: (year: number, month: number) => ['budgetRunway', year, month] as const,
  analyticsOverview: (range: TimeRange, year?: number, month?: number) =>
    ['analyticsOverview', range, year ?? null, month ?? null] as const,
  sankey: (range: TimeRange, year?: number, month?: number) =>
    ['sankey', range, year ?? null, month ?? null] as const,
  heatmap: (range: TimeRange, year?: number, month?: number) =>
    ['heatmap', range, year ?? null, month ?? null] as const,
  cumulativeBurn: (range: TimeRange, year?: number, month?: number) =>
    ['cumulativeBurn', range, year ?? null, month ?? null] as const,
  outliers: (range: TimeRange, year?: number, month?: number) =>
    ['outliers', range, year ?? null, month ?? null] as const,
  categoryDonut: (range: TimeRange, year?: number, month?: number) =>
    ['categoryDonut', range, year ?? null, month ?? null] as const,
  transactions: (
    range: TimeRange,
    year?: number,
    month?: number,
    search?: string,
    categoryId?: string
  ) =>
    [
      'transactions',
      range,
      year ?? null,
      month ?? null,
      (search ?? '').trim(),
      categoryId ?? '',
    ] as const,
  categoryDrill: (categoryId: string, range: TimeRange, year?: number, month?: number) =>
    ['categoryDrill', categoryId, range, year ?? null, month ?? null] as const,
  heatmapDay: (day: number, year: number, month: number) =>
    ['heatmapDay', year, month, day] as const,
};
