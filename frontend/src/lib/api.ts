import { Language, translations } from './i18n';
import { formatJalaliMonthName } from './jalali';

const API_BASE = '/api/v1';

export type TimeRange = 'month' | '7d' | '30d' | '1y' | 'all';

export function getRangePeriodLabel(
  range: TimeRange,
  year: number,
  month: number,
  lang: Language
): string {
  const t = translations[lang];
  switch (range) {
    case '7d':
      return t.range7dLabel;
    case '30d':
      return t.range30dLabel;
    case '1y':
      return t.range1yLabel;
    case 'all':
      return t.rangeAllLabel;
    case 'month':
    default:
      return formatJalaliMonthName(year, month, lang);
  }
}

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

export interface AuthConfigDTO {
  allow_public_registration: boolean;
}

export type CurrencyPreference = 'k-toman' | 'toman' | 'rial';

export interface UserUpdatePayload {
  full_name?: string | null;
  currency_preference?: CurrencyPreference;
}

export interface ChangePasswordPayload {
  current_password: string;
  new_password: string;
}

export interface MutationRequestOptions {
  idempotencyKey?: string;
  signal?: AbortSignal;
}

export interface LedgerEntryInputDTO {
  account_id: string;
  entry_type: 'DEBIT' | 'CREDIT';
  amount_irr: number;
  notes?: string | null;
}

export interface TransactionCreatePayload {
  transaction_date: string;
  transaction_time?: string | null;
  description: string;
  category_id?: string | null;
  entries: LedgerEntryInputDTO[];
  reference_number?: string | null;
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
  total_receivables_ktoman?: number;
  total_payables_ktoman?: number;
  is_balanced: boolean;
  discrepancy_irr: number;
}

export interface TransactionListResult extends Array<TransactionDTO> {
  totalCount?: number;
}

export interface TransactionsPageDTO {
  items: TransactionDTO[];
  total: number;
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

export interface JalaliHeatmapDayDTO {
  day: number;
  jalali_year?: number;
  jalali_month?: number;
  jalali_day?: number | null;
  jalali_date?: string;
  label?: string;
  bucket_type?: 'day' | 'month';
  amount_irr: number;
  amount_ktoman: number;
  count: number;
}

export interface JalaliHeatmapDTO {
  jalali_year: number;
  jalali_month: number;
  days_in_month: number;
  range?: TimeRange;
  period_label?: string;
  bucket_type?: 'day' | 'month';
  daily_data: JalaliHeatmapDayDTO[];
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
  range?: string;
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
  range?: string;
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

export type AlertSeverity = 'CRITICAL' | 'WARNING' | 'INFO';
export type AlertType =
  | 'BUDGET_WARNING'
  | 'BUDGET_EXCEEDED'
  | 'DEBT_DUE_SOON'
  | 'DEBT_OVERDUE'
  | 'OUTLIER';
export type AlertReadState = 'UNREAD' | 'READ' | 'DISMISSED';
export type AlertPersistedState = 'READ' | 'DISMISSED';
export type AlertTargetTab = 'budgets' | 'debts' | 'analytics';

export interface AlertItemDTO {
  alert_key: string;
  type: AlertType;
  severity: AlertSeverity;
  state: AlertReadState;
  target_tab: AlertTargetTab;
  entity_id: string;
  title: string;
  message: string;
  amount_irr?: number | null;
  amount_ktoman?: number | null;
  metadata: Record<string, unknown>;
}

export interface AlertsResponseDTO {
  unread_count: number;
  total_count: number;
  alerts: AlertItemDTO[];
}

export interface AlertStateResponseDTO {
  alert_key: string;
  state: AlertPersistedState;
  updated_at: string;
}

export interface MarkAllReadResponseDTO {
  marked_count: number;
  unread_count: number;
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

type RefreshOutcome =
  | { ok: true; data: AuthResponseDTO }
  | { ok: false; status: number; message: string; detail?: unknown };

// Single shared in-flight refresh promise across api.auth.refresh(), request(), and fetchTransactionsWithMeta().
let refreshInFlight: Promise<RefreshOutcome> | null = null;

function isAuthEndpoint(endpoint: string): boolean {
  return endpoint.startsWith('/auth/');
}

function dispatchUnauthorized(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('finflow:unauthorized'));
  }
}

function performSingleFlightRefresh(): Promise<RefreshOutcome> {
  if (refreshInFlight) {
    return refreshInFlight;
  }
  refreshInFlight = (async (): Promise<RefreshOutcome> => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        return {
          ok: false,
          status: res.status,
          message: extractErrorMessage(errorData, res.status),
          detail: (errorData as { detail?: unknown })?.detail,
        };
      }
      const data = (await res.json()) as AuthResponseDTO;
      return { ok: true, data };
    } catch (err) {
      return {
        ok: false,
        status: 0,
        message: err instanceof Error ? err.message : 'Network error',
      };
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

async function fetchWithCookieAuth(
  endpoint: string,
  options?: RequestInit,
  isRetry = false
): Promise<Response> {
  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });

  if (response.status === 401 && !isAuthEndpoint(endpoint) && !isRetry) {
    const refreshed = await performSingleFlightRefresh();
    if (refreshed.ok) {
      return fetchWithCookieAuth(endpoint, options, true);
    }
    if (refreshed.status === 401 || refreshed.status === 403) {
      dispatchUnauthorized();
    }
    throw new ApiError(refreshed.message, refreshed.status || 401, refreshed.detail);
  }

  if (!response.ok) {
    if (response.status === 401 && !isAuthEndpoint(endpoint)) {
      dispatchUnauthorized();
    }
    const errorData = await response.json().catch(() => ({}));
    throw new ApiError(
      extractErrorMessage(errorData, response.status),
      response.status,
      (errorData as { detail?: unknown })?.detail
    );
  }

  return response;
}

// Fetch helper
async function request<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const response = await fetchWithCookieAuth(endpoint, options);

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json();
}

export interface TransactionsQueryParams {
  year?: number;
  month?: number;
  limit?: number;
  offset?: number;
  range?: TimeRange;
  search?: string;
  category_id?: string;
  account_id?: string;
}

function buildMutationOptions(options?: MutationRequestOptions): RequestInit {
  const init: RequestInit = {};
  if (options?.signal) {
    init.signal = options.signal;
  }
  if (options?.idempotencyKey) {
    init.headers = { 'Idempotency-Key': options.idempotencyKey };
  }
  return init;
}

async function fetchTransactionsWithMeta(
  params?: TransactionsQueryParams,
  signal?: AbortSignal
): Promise<{ items: TransactionDTO[]; totalCount?: number }> {
  const query = buildQuery({
    range: params?.range,
    year: params?.year,
    month: params?.month,
    limit: params?.limit,
    offset: params?.offset,
    search: params?.search,
    category_id: params?.category_id,
    account_id: params?.account_id,
  });

  const response = await fetchWithCookieAuth(`/transactions/${query}`, signal ? { signal } : undefined);

  const rawTotal = response.headers.get('X-Total-Count');
  const parsedTotal =
    rawTotal !== null && rawTotal.trim() !== '' && Number.isFinite(Number(rawTotal))
      ? Number(rawTotal)
      : undefined;
  const items = (await response.json()) as TransactionDTO[];
  return { items, totalCount: parsedTotal };
}

export const api = {
  // Auth
  auth: {
    config: (signal?: AbortSignal) =>
      request<AuthConfigDTO>('/auth/config', signal ? { signal } : undefined),
    login: (data: { identifier?: string; email?: string; username?: string; password: string }) =>
      request<AuthResponseDTO>('/auth/login/json', { method: 'POST', body: JSON.stringify(data) }),
    register: (data: {
      email: string;
      password: string;
      full_name?: string;
      username?: string;
      currency_preference?: string;
    }) => request<AuthResponseDTO>('/auth/register', { method: 'POST', body: JSON.stringify(data) }),
    refresh: async (): Promise<AuthResponseDTO> => {
      const outcome = await performSingleFlightRefresh();
      if (!outcome.ok) {
        throw new ApiError(outcome.message, outcome.status, outcome.detail);
      }
      return outcome.data;
    },
    logout: () => request<{ success: boolean }>('/auth/logout', { method: 'POST' }),
    me: (signal?: AbortSignal) =>
      request<UserDTO>('/auth/me', signal ? { signal } : undefined),
    updateProfile: (data: UserUpdatePayload) =>
      request<UserDTO>('/auth/me', { method: 'PATCH', body: JSON.stringify(data) }),
    changePassword: (data: ChangePasswordPayload) =>
      request<AuthResponseDTO>('/auth/change-password', { method: 'POST', body: JSON.stringify(data) }),
  },

  // Accounts
  getAccounts: (signal?: AbortSignal) =>
    request<AccountDTO[]>('/accounts/', signal ? { signal } : undefined),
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
  getCategories: (signal?: AbortSignal) =>
    request<CategoryDTO[]>('/categories/', signal ? { signal } : undefined),
  createCategory: (data: {
    name: string;
    slug: string;
    type: string;
    parent_id?: string;
    icon?: string;
    color?: string;
  }) => request<CategoryDTO>('/categories/', { method: 'POST', body: JSON.stringify(data) }),

  // Transactions
  getTransactions: async (
    params?: TransactionsQueryParams,
    signal?: AbortSignal
  ): Promise<TransactionListResult> => {
    const { items, totalCount } = await fetchTransactionsWithMeta(params, signal);
    if (totalCount !== undefined) {
      Object.defineProperty(items, 'totalCount', {
        value: totalCount,
        enumerable: false,
        configurable: true,
      });
    }
    return items;
  },

  getTransactionsPage: async (
    params?: TransactionsQueryParams,
    signal?: AbortSignal
  ): Promise<TransactionsPageDTO> => {
    const { items, totalCount } = await fetchTransactionsWithMeta(params, signal);
    return { items, total: totalCount ?? items.length };
  },

  createTransaction: (data: TransactionCreatePayload, options?: MutationRequestOptions) =>
    request<TransactionDTO>('/transactions/', {
      method: 'POST',
      body: JSON.stringify(data),
      ...buildMutationOptions(options),
    }),

  createQuickEntry: (
    data: {
      amount_ktoman: number;
      type: 'EXPENSE' | 'INCOME' | 'TRANSFER';
      account_id: string;
      to_account_id?: string;
      category_id?: string;
      description: string;
      date?: string;
      raw_sms?: string;
    },
    options?: MutationRequestOptions
  ) =>
    request<TransactionDTO>('/transactions/quick-entry', {
      method: 'POST',
      body: JSON.stringify(data),
      ...buildMutationOptions(options),
    }),

  updateTransaction: (id: string, data: TransactionUpdatePayload) =>
    request<TransactionDTO>(`/transactions/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),

  deleteTransaction: (id: string) => request<{ success: boolean }>(`/transactions/${id}`, { method: 'DELETE' }),

  // SMS
  parseSMS: (raw_sms: string) =>
    request<ParsedSMSDTO>('/sms/parse', { method: 'POST', body: JSON.stringify({ raw_sms }) }),

  parseAndCreateSMS: (
    data: { raw_sms: string; account_id?: string; category_id?: string },
    options?: MutationRequestOptions
  ) =>
    request<TransactionDTO>('/sms/parse-and-create', {
      method: 'POST',
      body: JSON.stringify(data),
      ...buildMutationOptions(options),
    }),

  // Ledger
  getBalanceSheet: (signal?: AbortSignal) =>
    request<BalanceSheetDTO>('/ledger/balance-sheet', signal ? { signal } : undefined),
  verifyLedger: () =>
    request<{ is_valid: boolean; total_transactions_verified: number; message: string }>('/ledger/verify', {
      method: 'POST',
    }),

  // Debts
  getDebts: (signal?: AbortSignal) =>
    request<DebtDTO[]>('/debts/', signal ? { signal } : undefined),
  createDebt: (
    data: {
      contact_name: string;
      type: 'RECEIVABLE' | 'PAYABLE';
      amount_ktoman: number;
      bank_account_id?: string;
      origin_type?: 'CASH_OUTFLOW' | 'SERVICE_INCOME';
      income_category_id?: string;
      due_date?: string;
      contact_phone?: string;
      notes?: string;
    },
    options?: MutationRequestOptions
  ) =>
    request<DebtDTO>('/debts/', {
      method: 'POST',
      body: JSON.stringify(data),
      ...buildMutationOptions(options),
    }),

  topupDebt: (
    debtId: string,
    data: {
      additional_amount_ktoman: number;
      bank_account_id?: string;
      notes?: string;
    },
    options?: MutationRequestOptions
  ) =>
    request<DebtDTO>(`/debts/${debtId}/topup`, {
      method: 'POST',
      body: JSON.stringify(data),
      ...buildMutationOptions(options),
    }),

  settleDebt: (
    debtId: string,
    data: { amount_ktoman: number; bank_account_id: string; notes?: string },
    options?: MutationRequestOptions
  ) =>
    request<DebtDTO>(`/debts/${debtId}/settle`, {
      method: 'POST',
      body: JSON.stringify(data),
      ...buildMutationOptions(options),
    }),

  // Budgets & Runway
  getBudgets: (year?: number, month?: number, signal?: AbortSignal) =>
    request<BudgetDTO[]>(`/budgets/${buildQuery({ year, month })}`, signal ? { signal } : undefined),

  getBudgetRunway: (year?: number, month?: number, signal?: AbortSignal) =>
    request<BudgetRunwayDTO>(
      `/budgets/runway${buildQuery({ year, month })}`,
      signal ? { signal } : undefined
    ),

  upsertBudget: (data: { category_id: string; jalali_year: number; jalali_month: number; amount_ktoman: number }) =>
    request<BudgetDTO>('/budgets/', { method: 'POST', body: JSON.stringify(data) }),

  // Analytics Suite
  getAnalyticsOverview: (year?: number, month?: number, range?: TimeRange, signal?: AbortSignal) =>
    request<AnalyticsOverviewDTO>(
      `/analytics/overview${buildQuery({ range, year, month })}`,
      signal ? { signal } : undefined
    ),

  getCategoryDrill: (
    categoryId: string,
    year?: number,
    month?: number,
    range?: TimeRange,
    signal?: AbortSignal
  ) =>
    request<CategoryDrillDTO>(
      `/analytics/category-drill${buildQuery({ category_id: categoryId, range, year, month })}`,
      signal ? { signal } : undefined
    ),

  getHeatmapDay: (day: number, year?: number, month?: number, signal?: AbortSignal) =>
    request<HeatmapDayDTO>(
      `/analytics/heatmap-day${buildQuery({ day, year, month })}`,
      signal ? { signal } : undefined
    ),

  getSankey: (year?: number, month?: number, range?: TimeRange, signal?: AbortSignal) =>
    request<SankeyDTO>(
      `/analytics/sankey${buildQuery({ range, year, month })}`,
      signal ? { signal } : undefined
    ),

  getJalaliHeatmap: (year?: number, month?: number, range?: TimeRange, signal?: AbortSignal) =>
    request<JalaliHeatmapDTO>(
      `/analytics/jalali-heatmap${buildQuery({ range, year, month })}`,
      signal ? { signal } : undefined
    ),

  getCumulativeBurn: (year?: number, month?: number, range?: TimeRange, signal?: AbortSignal) =>
    request<CumulativeBurnDTO>(
      `/analytics/cumulative-burn${buildQuery({ range, year, month })}`,
      signal ? { signal } : undefined
    ),

  getOutliers: (year?: number, month?: number, range?: TimeRange, signal?: AbortSignal) =>
    request<OutlierDTO[]>(
      `/analytics/outliers${buildQuery({ range, year, month })}`,
      signal ? { signal } : undefined
    ),

  getCategoryDonut: (year?: number, month?: number, range?: TimeRange, signal?: AbortSignal) =>
    request<CategoryDonutDTO>(
      `/analytics/category-donut${buildQuery({ range, year, month })}`,
      signal ? { signal } : undefined
    ),

  // Alerts Center
  getAlerts: (signal?: AbortSignal) =>
    request<AlertsResponseDTO>('/alerts/', signal ? { signal } : undefined),

  setAlertState: (alertKey: string, state: AlertPersistedState) =>
    request<AlertStateResponseDTO>('/alerts/state', {
      method: 'POST',
      body: JSON.stringify({ alert_key: alertKey, state }),
    }),

  markAllAlertsRead: () =>
    request<MarkAllReadResponseDTO>('/alerts/mark-all-read', {
      method: 'POST',
    }),
};
