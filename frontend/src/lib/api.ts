const API_BASE = '/api/v1';

export class ApiError extends Error {
  status: number;
  detail?: unknown;

  constructor(message: string, status: number, detail?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

export interface UserDTO {
  id: string;
  username: string;
  email: string;
  full_name?: string | null;
  currency_preference: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AuthResponseDTO {
  access_token: string;
  token_type: string;
  user: UserDTO;
}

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

export interface TransactionEntryDTO {
  id: string;
  account_id: string;
  account_name?: string | null;
  account_type?: string | null;
  account_subtype?: string | null;
  entry_type: 'DEBIT' | 'CREDIT';
  amount_irr: number;
  amount_ktoman: number;
  notes?: string | null;
}

export interface TransactionDTO {
  id: string;
  jalali_date: string;
  jalali_year: number;
  jalali_month: number;
  jalali_day: number;
  transaction_date?: string;
  transaction_time?: string | null;
  description: string;
  reference_number?: string | null;
  source: string;
  status: string;
  category_id?: string;
  category_name?: string;
  category_icon?: string;
  category_color?: string;
  amount_irr: number;
  amount_ktoman: number;
  amount_formatted: string;
  entries: TransactionEntryDTO[];
  created_at: string;
}

export interface TransactionUpdatePayload {
  type?: 'EXPENSE' | 'INCOME' | 'TRANSFER';
  amount_ktoman?: number;
  account_id?: string;
  to_account_id?: string | null;
  category_id?: string | null;
  description?: string | null;
  date?: string | null;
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

export interface BudgetDTO {
  id: string;
  user_id: string;
  category_id: string;
  category_name?: string | null;
  category_color?: string | null;
  jalali_year: number;
  jalali_month: number;
  amount_irr: number;
  amount_ktoman: number;
  amount_formatted: string;
  created_at: string;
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
  series: {
    category_id?: string | null;
    name: string;
    value: number;
    amount_irr: number;
    color: string;
    percentage: number;
  }[];
}

export interface AnalyticsOverviewDTO {
  jalali_year: number;
  jalali_month: number;
  period_label: string;
  income_irr: number;
  income_ktoman: number;
  expense_irr: number;
  expense_ktoman: number;
  net_savings_irr: number;
  net_savings_ktoman: number;
  transaction_count: number;
}

export interface CategoryDrillDTO {
  jalali_year: number;
  jalali_month: number;
  period_label: string;
  category: {
    id: string;
    name: string;
    slug: string;
    type: string;
    icon?: string | null;
    color?: string | null;
  };
  total_irr: number;
  total_ktoman: number;
  total_formatted: string;
  transaction_count: number;
  budget_cap_irr?: number | null;
  budget_cap_ktoman?: number | null;
  budget_percentage?: number | null;
  transactions: TransactionDTO[];
}

export interface HeatmapDayDTO {
  jalali_year: number;
  jalali_month: number;
  jalali_day: number;
  jalali_date: string;
  period_label: string;
  income_irr: number;
  income_ktoman: number;
  expense_irr: number;
  expense_ktoman: number;
  net_irr: number;
  net_ktoman: number;
  transaction_count: number;
  transactions: TransactionDTO[];
}

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const query = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== null && val !== '') {
      query.set(key, String(val));
    }
  }
  const qs = query.toString();
  return qs ? `?${qs}` : '';
}

function extractErrorMessage(errorData: unknown, status: number): string {
  if (errorData && typeof errorData === 'object' && 'detail' in errorData) {
    const detail = (errorData as { detail?: unknown }).detail;
    if (typeof detail === 'string' && detail.trim()) {
      return detail;
    }
    if (Array.isArray(detail) && detail.length > 0) {
      const messages = detail
        .map((item) => (item && typeof item === 'object' && 'msg' in item ? String((item as { msg: unknown }).msg) : ''))
        .filter(Boolean);
      if (messages.length > 0) {
        return messages.join(' ');
      }
    }
  }
  return status >= 500 ? 'خطا در ارتباط با سرور.' : `Request failed (${status})`;
}

// Fetch helper
async function request<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('finflow_token') : null;

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options?.headers,
    },
  });

  if (!response.ok) {
    if (response.status === 401 && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('finflow:unauthorized'));
    }
    const errorData = await response.json().catch(() => ({}));
    throw new ApiError(
      extractErrorMessage(errorData, response.status),
      response.status,
      (errorData as { detail?: unknown })?.detail
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json();
}

export const api = {
  // Auth
  auth: {
    login: (data: { identifier?: string; email?: string; username?: string; password: string }) =>
      request<AuthResponseDTO>('/auth/login/json', { method: 'POST', body: JSON.stringify(data) }),
    register: (data: {
      email: string;
      password: string;
      full_name?: string;
      username?: string;
      currency_preference?: string;
    }) => request<AuthResponseDTO>('/auth/register', { method: 'POST', body: JSON.stringify(data) }),
    me: () => request<UserDTO>('/auth/me'),
  },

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
  getTransactions: (params?: { year?: number; month?: number; limit?: number }) =>
    request<TransactionDTO[]>(
      `/transactions/${buildQuery({ year: params?.year, month: params?.month, limit: params?.limit })}`
    ),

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

  updateTransaction: (id: string, data: TransactionUpdatePayload) =>
    request<TransactionDTO>(`/transactions/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),

  deleteTransaction: (id: string) => request<{ success: boolean }>(`/transactions/${id}`, { method: 'DELETE' }),

  // SMS
  parseSMS: (raw_sms: string) =>
    request<ParsedSMSDTO>('/sms/parse', { method: 'POST', body: JSON.stringify({ raw_sms }) }),

  parseAndCreateSMS: (data: { raw_sms: string; account_id?: string; category_id?: string }) =>
    request<TransactionDTO>('/sms/parse-and-create', { method: 'POST', body: JSON.stringify(data) }),

  // Ledger
  getBalanceSheet: () => request<BalanceSheetDTO>('/ledger/balance-sheet'),
  verifyLedger: () =>
    request<{ is_valid: boolean; total_transactions_verified: number; message: string }>('/ledger/verify', {
      method: 'POST',
    }),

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

  topupDebt: (
    debtId: string,
    data: {
      additional_amount_ktoman: number;
      bank_account_id?: string;
      notes?: string;
    }
  ) => request<DebtDTO>(`/debts/${debtId}/topup`, { method: 'POST', body: JSON.stringify(data) }),

  settleDebt: (debtId: string, data: { amount_ktoman: number; bank_account_id: string; notes?: string }) =>
    request<DebtDTO>(`/debts/${debtId}/settle`, { method: 'POST', body: JSON.stringify(data) }),

  // Budgets & Runway
  getBudgets: (year?: number, month?: number) =>
    request<BudgetDTO[]>(`/budgets/${buildQuery({ year, month })}`),

  getBudgetRunway: (year?: number, month?: number) =>
    request<BudgetRunwayDTO>(`/budgets/runway${buildQuery({ year, month })}`),

  upsertBudget: (data: { category_id: string; jalali_year: number; jalali_month: number; amount_ktoman: number }) =>
    request<BudgetDTO>('/budgets/', { method: 'POST', body: JSON.stringify(data) }),

  // Analytics Suite
  getAnalyticsOverview: (year?: number, month?: number) =>
    request<AnalyticsOverviewDTO>(`/analytics/overview${buildQuery({ year, month })}`),

  getCategoryDrill: (categoryId: string, year?: number, month?: number) =>
    request<CategoryDrillDTO>(
      `/analytics/category-drill${buildQuery({ category_id: categoryId, year, month })}`
    ),

  getHeatmapDay: (day: number, year?: number, month?: number) =>
    request<HeatmapDayDTO>(`/analytics/heatmap-day${buildQuery({ day, year, month })}`),

  getSankey: (year?: number, month?: number) =>
    request<SankeyDTO>(`/analytics/sankey${buildQuery({ year, month })}`),

  getJalaliHeatmap: (year?: number, month?: number) =>
    request<JalaliHeatmapDTO>(`/analytics/jalali-heatmap${buildQuery({ year, month })}`),

  getCumulativeBurn: (year?: number, month?: number) =>
    request<CumulativeBurnDTO>(`/analytics/cumulative-burn${buildQuery({ year, month })}`),

  getOutliers: (year?: number, month?: number) =>
    request<OutlierDTO[]>(`/analytics/outliers${buildQuery({ year, month })}`),

  getCategoryDonut: (year?: number, month?: number) =>
    request<CategoryDonutDTO>(`/analytics/category-donut${buildQuery({ year, month })}`),
};
