const API_BASE = '/api/v1';

export interface AccountDTO {
  id: string;
  name: string;
  account_type: string;
  subtype?: string;
  bank_name?: string;
  card_number_masked?: string;
  card_last_4?: string;
  balance_cached: number;
  balance_ktoman: number;
  balance_formatted: string;
  color?: string;
  icon?: string;
  is_active: boolean;
}

export interface CategoryDTO {
  id: string;
  name: string;
  slug: string;
  type: string;
  icon?: string;
  color?: string;
  is_system: boolean;
}

export interface TransactionDTO {
  id: string;
  jalali_date: string;
  jalali_year: number;
  jalali_month: number;
  jalali_day: number;
  description: string;
  source: string;
  status: string;
  category_id?: string;
  category_name?: string;
  category_icon?: string;
  category_color?: string;
  amount_irr: number;
  amount_ktoman: number;
  amount_formatted: string;
  entries: {
    id: string;
    account_id: string;
    account_name?: string;
    entry_type: 'DEBIT' | 'CREDIT';
    amount_irr: number;
    amount_ktoman: number;
  }[];
  created_at: string;
}

export interface ParsedSMSDTO {
  bank: string;
  transaction_type: string;
  amount_irr: number;
  amount_ktoman: number;
  fee_irr?: number;
  fee_ktoman?: number;
  balance_irr?: number;
  balance_ktoman?: number;
  jalali_date: string;
  transaction_time?: string;
  card_last_4?: string;
  account_number?: string;
  reference_number?: string;
  matched_account_id?: string;
  matched_account_name?: string;
  detected_category_slug: string;
  detected_category_id?: string;
  description?: string;
  confidence: number;
  is_valid: boolean;
}

export interface BalanceSheetDTO {
  assets_total_irr: number;
  assets_total_ktoman: number;
  liabilities_total_irr: number;
  liabilities_total_ktoman: number;
  equity_total_irr: number;
  equity_total_ktoman: number;
  income_total_irr: number;
  income_total_ktoman: number;
  expense_total_irr: number;
  expense_total_ktoman: number;
  net_income_irr: number;
  net_income_ktoman: number;
  liquid_net_worth_irr: number;
  liquid_net_worth_ktoman: number;
  is_balanced: boolean;
  discrepancy_irr: number;
}

export interface DebtDTO {
  id: string;
  contact_name: string;
  contact_phone?: string;
  type: 'RECEIVABLE' | 'PAYABLE';
  origin_type?: 'CASH_OUTFLOW' | 'SERVICE_INCOME';
  income_category_id?: string;
  income_category_name?: string;
  total_amount_irr: number;
  total_amount_ktoman: number;
  total_amount_formatted: string;
  remaining_amount_irr: number;
  remaining_amount_ktoman: number;
  remaining_amount_formatted: string;
  account_id: string;
  jalali_due_date?: string;
  status: 'ACTIVE' | 'SETTLED' | 'OVERDUE';
  notes?: string;
  settlements: {
    id: string;
    amount_irr: number;
    amount_ktoman: number;
    jalali_settlement_date: string;
    notes?: string;
  }[];
}

export interface BudgetRunwayDTO {
  jalali_year: number;
  jalali_month: number;
  days_in_month: number;
  day_of_month: number;
  days_remaining: number;
  total_budget_irr: number;
  total_budget_ktoman: number;
  spent_irr: number;
  spent_ktoman: number;
  remaining_budget_irr: number;
  remaining_budget_ktoman: number;
  daily_runway_irr: number;
  daily_runway_ktoman: number;
  burn_velocity_irr_per_day: number;
  burn_velocity_ktoman_per_day: number;
  burn_velocity_index: number;
  projected_spend_irr: number;
  projected_spend_ktoman: number;
  days_to_exhaustion: number | null;
  status: string;
}

export interface SankeyDTO {
  nodes: { name: string; depth: number }[];
  links: { source: string; target: string; value: number }[];
}

export interface JalaliHeatmapDTO {
  jalali_year: number;
  jalali_month: number;
  days_in_month: number;
  daily_data: { day: number; amount_irr: number; amount_ktoman: number; count: number }[];
}

export interface CumulativeBurnDTO {
  days: string[];
  actual_spend: (number | null)[];
  ideal_spend: number[];
  projected_spend: (number | null)[];
  budget_cap_ktoman: number;
}

export interface OutlierDTO {
  id: string;
  title: string;
  category: string;
  category_slug: string;
  amount_irr: number;
  amount_ktoman: number;
  jalali_date: string;
  anomaly_multiplier: number;
  percentage_of_total: number;
}

export interface CategoryDonutDTO {
  total_irr: number;
  total_ktoman: number;
  total_formatted: string;
  series: { name: string; value: number; amount_irr: number; color: string; percentage: number }[];
}

// Fetch helper
async function request<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || 'خطا در ارتباط با سرور.');
  }

  return response.json();
}

export const api = {
  // Accounts
  getAccounts: () => request<AccountDTO[]>('/accounts/'),
  createAccount: (data: {
    name: string;
    account_type: string;
    subtype?: string;
    bank_name?: string;
    card_number_masked?: string;
    card_last_4?: string;
    initial_balance_ktoman?: number;
    color?: string;
    icon?: string;
  }) => request<AccountDTO>('/accounts/', { method: 'POST', body: JSON.stringify(data) }),

  // Categories
  getCategories: () => request<CategoryDTO[]>('/categories/'),
  createCategory: (data: {
    name: string;
    slug: string;
    type: string;
    parent_id?: string;
    icon?: string;
    color?: string;
  }) => request<CategoryDTO>('/categories/', { method: 'POST', body: JSON.stringify(data) }),

  // Transactions
  getTransactions: (params?: { year?: number; month?: number; limit?: number }) => {
    const query = new URLSearchParams();
    if (params?.year) query.set('year', String(params.year));
    if (params?.month) query.set('month', String(params.month));
    if (params?.limit) query.set('limit', String(params.limit));
    return request<TransactionDTO[]>(`/transactions/?${query.toString()}`);
  },

  createQuickEntry: (data: {
    amount_ktoman: number;
    type: 'EXPENSE' | 'INCOME' | 'TRANSFER';
    account_id: string;
    to_account_id?: string;
    category_id?: string;
    description: string;
    date?: string;
    raw_sms?: string;
  }) => request<TransactionDTO>('/transactions/quick-entry', { method: 'POST', body: JSON.stringify(data) }),

  deleteTransaction: (id: string) => request<{ success: boolean }>(`/transactions/${id}`, { method: 'DELETE' }),

  // SMS
  parseSMS: (raw_sms: string) =>
    request<ParsedSMSDTO>('/sms/parse', { method: 'POST', body: JSON.stringify({ raw_sms }) }),

  parseAndCreateSMS: (data: { raw_sms: string; account_id?: string; category_id?: string }) =>
    request<TransactionDTO>('/sms/parse-and-create', { method: 'POST', body: JSON.stringify(data) }),

  // Ledger
  getBalanceSheet: () => request<BalanceSheetDTO>('/ledger/balance-sheet'),
  verifyLedger: () => request<{ is_valid: boolean; total_transactions_verified: number; message: string }>('/ledger/verify', { method: 'POST' }),

  // Debts
  getDebts: () => request<DebtDTO[]>('/debts/'),
  createDebt: (data: {
    contact_name: string;
    type: 'RECEIVABLE' | 'PAYABLE';
    amount_ktoman: number;
    bank_account_id?: string;
    origin_type?: 'CASH_OUTFLOW' | 'SERVICE_INCOME';
    income_category_id?: string;
    due_date?: string;
    contact_phone?: string;
    notes?: string;
  }) => request<DebtDTO>('/debts/', { method: 'POST', body: JSON.stringify(data) }),

  topupDebt: (debtId: string, data: {
    additional_amount_ktoman: number;
    bank_account_id?: string;
    notes?: string;
  }) => request<DebtDTO>(`/debts/${debtId}/topup`, { method: 'POST', body: JSON.stringify(data) }),

  settleDebt: (debtId: string, data: { amount_ktoman: number; bank_account_id: string; notes?: string }) =>
    request<any>(`/debts/${debtId}/settle`, { method: 'POST', body: JSON.stringify(data) }),

  // Budgets & Runway
  getBudgetRunway: (year?: number, month?: number) => {
    const query = new URLSearchParams();
    if (year) query.set('year', String(year));
    if (month) query.set('month', String(month));
    return request<BudgetRunwayDTO>(`/budgets/runway?${query.toString()}`);
  },
  upsertBudget: (data: { category_id: string; jalali_year: number; jalali_month: number; amount_ktoman: number }) =>
    request<any>('/budgets/', { method: 'POST', body: JSON.stringify(data) }),

  // Analytics Suite
  getSankey: (year?: number, month?: number) => {
    const query = new URLSearchParams();
    if (year) query.set('year', String(year));
    if (month) query.set('month', String(month));
    return request<SankeyDTO>(`/analytics/sankey?${query.toString()}`);
  },
  getJalaliHeatmap: (year?: number, month?: number) => {
    const query = new URLSearchParams();
    if (year) query.set('year', String(year));
    if (month) query.set('month', String(month));
    return request<JalaliHeatmapDTO>(`/analytics/jalali-heatmap?${query.toString()}`);
  },
  getCumulativeBurn: (year?: number, month?: number) => {
    const query = new URLSearchParams();
    if (year) query.set('year', String(year));
    if (month) query.set('month', String(month));
    return request<CumulativeBurnDTO>(`/analytics/cumulative-burn?${query.toString()}`);
  },
  getOutliers: (year?: number, month?: number) => {
    const query = new URLSearchParams();
    if (year) query.set('year', String(year));
    if (month) query.set('month', String(month));
    return request<OutlierDTO[]>(`/analytics/outliers?${query.toString()}`);
  },
  getCategoryDonut: (year?: number, month?: number) => {
    const query = new URLSearchParams();
    if (year) query.set('year', String(year));
    if (month) query.set('month', String(month));
    return request<CategoryDonutDTO>(`/analytics/category-donut?${query.toString()}`);
  },
};
