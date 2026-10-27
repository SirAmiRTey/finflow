export interface User {
  id: string;
  email: string;
  full_name: string;
  currency_symbol: string;
  created_at: string;
  updated_at: string;
}

export interface Account {
  id: string;
  user_id: string;
  name: string;
  initial_balance: string;
  current_balance: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  user_id: string | null;
  name: string;
  type: "income" | "expense";
  icon: string;
  color_hex: string;
  is_system: boolean;
  created_at: string;
}

export interface Transaction {
  id: string;
  user_id: string;
  account_id: string;
  category_id: string;
  type: "income" | "expense";
  amount: string;
  description: string | null;
  transaction_date: string;
  j_year: number;
  j_month: number;
  j_day: number;
  j_period: string;
  created_at: string;
  category?: {
    id: string;
    name: string;
    type: string;
    icon: string;
    color_hex: string;
  };
  account?: {
    id: string;
    name: string;
    current_balance: string;
  };
}

export interface TransactionListResponse {
  items: Transaction[];
  total: number;
  limit: number;
  offset: number;
  period: string | null;
  total_income: string;
  total_expense: string;
}

export type TimeRange = "7d" | "30d" | "1y" | "all";

export interface PeriodItem {
  period: string;
  label: string;
  is_current: boolean;
  year: number;
  month: number;
}

export interface PeriodsResponse {
  periods: PeriodItem[];
  current_period: string;
}

export interface OverviewAnalytics {
  period: string;
  period_label: string;
  total_income: string;
  total_expense: string;
  net_savings: string;
  savings_rate_percentage: number;
  total_liquidity: string;
  daily_burn_rate: string;
  runway_days: number;
  days_elapsed: number;
  total_days: number;
  currency_symbol: string;
}

export interface AuthSuccessResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: User;
  default_account?: Account;
}

export interface UserProfileOverview {
  user: User;
  accounts: Account[];
  total_balance: string;
  default_account_id: string | null;
}

// -----------------------------------------------------------------------------
// Visual Analytics Types
// -----------------------------------------------------------------------------
export interface SankeyNode {
  name: string;
  itemStyle?: {
    color?: string;
  };
}

export interface SankeyLink {
  source: string;
  target: string;
  value: number;
}

export interface SankeyResponse {
  period: string;
  nodes: SankeyNode[];
  links: SankeyLink[];
  total_inflow: string;
  total_outflow: string;
}

export interface HeatmapDayItem {
  day: number;
  date_label: string;
  date_str?: string;
  amount: string;
  transaction_count: number;
}

export interface HeatmapResponse {
  period: string;
  period_label: string;
  total_days: number;
  days: HeatmapDayItem[];
  max_daily_spend: string;
}

export interface CumulativeBurnDay {
  day: number;
  date_label: string;
  daily_income: string;
  daily_expense: string;
  cumulative_income: string;
  cumulative_expense: string;
}

export interface CumulativeBurnResponse {
  period: string;
  period_label: string;
  days: CumulativeBurnDay[];
  crossover_occurred: boolean;
  crossover_day: number | null;
}

export interface CategoryBreakdownItem {
  category_id: string;
  category_name: string;
  category_icon: string;
  color_hex: string;
  total_amount: string;
  percentage: number;
  transaction_count: number;
}

export interface CategoryBreakdownResponse {
  period: string;
  total_spend: string;
  breakdown: CategoryBreakdownItem[];
}

export interface TopExpenseItem {
  id: string;
  amount: string;
  description: string | null;
  transaction_date: string;
  day: number;
  account_name: string;
  category_name: string;
  category_icon: string;
  color_hex: string;
}

export interface TopExpensesResponse {
  period: string;
  limit: number;
  expenses: TopExpenseItem[];
}

export interface CategoryDrillCategory {
  id: string;
  name: string;
  type: string;
  icon: string;
  color_hex: string;
}

export interface CategoryDrillTransaction {
  id: string;
  amount: string;
  description: string | null;
  transaction_date: string;
  j_day: number;
  j_period: string;
  account_name: string;
}

export interface CategoryDrillResponse {
  category: CategoryDrillCategory;
  total_amount: string;
  transaction_count: number;
  avg_ticket_size: string;
  burn_velocity: string;
  transactions: CategoryDrillTransaction[];
  period?: string;
  period_label?: string;
}

export interface HeatmapDayTransactionItem {
  id: string;
  amount: string;
  description: string | null;
  category_name: string;
  category_icon: string;
  category_color: string;
  time: string;
  account_name?: string | null;
}

export interface HeatmapDayResponse {
  day: number;
  date_label: string;
  date_str?: string;
  total_income: string;
  total_expense: string;
  net_position: string;
  transaction_count: number;
  inflows: HeatmapDayTransactionItem[];
  outflows: HeatmapDayTransactionItem[];
}

// -----------------------------------------------------------------------------
// Debts & Credits Types
// -----------------------------------------------------------------------------
export interface DebtPayment {
  id: string;
  debt_id: string;
  account_id?: string | null;
  transaction_id?: string | null;
  type?: "repayment" | "loan_increase";
  amount: string;
  payment_date: string;
  j_payment_date: string;
  notes?: string | null;
  created_at: string;
}

export interface Debt {
  id: string;
  user_id: string;
  account_id?: string | null;
  transaction_id?: string | null;
  person_name: string;
  type: "lent" | "borrowed";
  amount: string;
  remaining_amount: string;
  status: "pending" | "partially_paid" | "settled" | "overdue";
  description?: string | null;
  contact_info?: string | null;
  due_date?: string | null;
  j_due_date?: string | null;
  issue_date: string;
  j_issue_date: string;
  days_until_due?: number | null;
  is_overdue: boolean;
  payments_count: number;
  payments: DebtPayment[];
  created_at: string;
  updated_at: string;
}

export interface DebtSummary {
  total_lent: string;
  total_borrowed: string;
  remaining_lent: string;
  remaining_borrowed: string;
  net_balance: string;
  active_lent_count: number;
  active_borrowed_count: number;
  overdue_count: number;
  overdue_amount: string;
  due_soon_count: number;
  settled_count: number;
  settled_amount: string;
  currency_symbol: string;
  recent_urgent_debts: Debt[];
}

export interface CreateDebtPayload {
  person_name: string;
  type: "lent" | "borrowed";
  amount: number | string;
  due_date?: string | null;
  issue_date?: string | null;
  description?: string | null;
  contact_info?: string | null;
  account_id?: string | null;
  update_account_balance?: boolean;
  category_id?: string | null;
}

export interface UpdateDebtPayload {
  person_name?: string;
  type?: "lent" | "borrowed";
  amount?: number | string;
  due_date?: string | null;
  description?: string | null;
  contact_info?: string | null;
  account_id?: string | null;
}

export interface CreateDebtPaymentPayload {
  amount: number | string;
  type?: "repayment" | "loan_increase";
  payment_date?: string | null;
  notes?: string | null;
  account_id?: string | null;
  update_account_balance?: boolean;
  settlement_mode?: "reimbursement" | "income" | "balance_only";
  category_id?: string | null;
}

export interface UpdateTransactionPayload {
  account_id?: string;
  category_id?: string;
  type?: "income" | "expense";
  amount?: number;
  description?: string;
  transaction_date?: string;
}
