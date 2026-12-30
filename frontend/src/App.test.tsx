import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Cigarette, Coffee, Folder, Utensils } from 'lucide-react';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { api, ApiError, BudgetRunwayDTO, TransactionListResult } from './lib/api';
import { THEME_COLORS } from './lib/theme';
import { useAuthStore } from './store/useAuthStore';
import { getCurrentJalali, getTehranJalaliOffset } from './lib/jalali';
import { resolveCategoryIcon } from './components/CategoryIcon';

vi.mock('echarts-for-react/lib/core', () => ({
  default: ({ option, onEvents }: { option?: any; onEvents?: Record<string, (p: any) => void> }) => {
    const firstSeries = option?.series?.[0];
    const items = Array.isArray(firstSeries?.data) ? firstSeries.data : [];
    return (
      <div
        data-testid="mock-echarts"
        data-font-family={option?.textStyle?.fontFamily ?? ''}
      >
        {items.map((item: any, idx: number) =>
          item?.categoryId ? (
            <button
              key={`${item.categoryId}-${idx}`}
              type="button"
              data-testid={`donut-slice-${item.categoryId}`}
              onClick={() =>
                onEvents?.click?.({
                  data: { categoryId: item.categoryId, name: item.name },
                  name: item.name,
                })
              }
            >
              {item.name}
            </button>
          ) : null
        )}
      </div>
    );
  },
}));

const MOCK_USER = {
  id: 'user-1',
  username: 'amir',
  email: 'amir@finflow.ir',
  full_name: 'Amir Hossein',
  currency_preference: 'k-toman',
  is_active: true,
  created_at: '2025-01-01T00:00:00Z',
  updated_at: '2025-01-01T00:00:00Z',
};

const SAMPLE_TX = {
  id: 'tx-1',
  jalali_date: '1405/01/15',
  jalali_year: 1405,
  jalali_month: 1,
  jalali_day: 15,
  description: 'Hyperstar Groceries',
  source: 'MANUAL',
  status: 'POSTED',
  category_id: 'cat-1',
  category_name: 'Groceries & Market',
  amount_irr: 2500000,
  amount_ktoman: 250,
  amount_formatted: '۲۵۰ ک.ت',
  created_at: '2026-04-04T10:00:00Z',
  entries: [
    {
      id: 'e-1',
      account_id: 'cat-acc-1',
      account_name: 'Category Account',
      account_type: 'EXPENSE',
      account_subtype: null,
      entry_type: 'DEBIT' as const,
      amount_irr: 2500000,
      amount_ktoman: 250,
    },
    {
      id: 'e-2',
      account_id: 'acc-1',
      account_name: 'Pasargad Bank',
      account_type: 'ASSET',
      account_subtype: 'BANK',
      entry_type: 'CREDIT' as const,
      amount_irr: 2500000,
      amount_ktoman: 250,
    },
  ],
};

const VOIDED_TX = {
  ...SAMPLE_TX,
  id: 'tx-void',
  description: 'Voided Entry',
  status: 'VOIDED',
};

vi.mock('./lib/api', async () => {
  const actual = await vi.importActual<typeof import('./lib/api')>('./lib/api');

  return {
    ApiError: actual.ApiError,
    getRangePeriodLabel: actual.getRangePeriodLabel,
    api: {
      auth: {
        config: vi.fn().mockResolvedValue({ allow_public_registration: true }),
        login: vi.fn().mockResolvedValue({
          access_token: 'test-jwt-token',
          token_type: 'bearer',
          user: {
            id: 'user-1',
            username: 'amir',
            email: 'amir@finflow.ir',
            full_name: 'Amir Hossein',
            currency_preference: 'k-toman',
            is_active: true,
            created_at: '2025-01-01T00:00:00Z',
            updated_at: '2025-01-01T00:00:00Z',
          },
        }),
        register: vi.fn().mockResolvedValue({
          access_token: 'test-jwt-token',
          token_type: 'bearer',
          user: {
            id: 'user-1',
            username: 'amir',
            email: 'amir@finflow.ir',
            full_name: 'Amir Hossein',
            currency_preference: 'k-toman',
            is_active: true,
            created_at: '2025-01-01T00:00:00Z',
            updated_at: '2025-01-01T00:00:00Z',
          },
        }),
        refresh: vi.fn().mockResolvedValue({
          access_token: 'test-jwt-token',
          token_type: 'bearer',
          user: {
            id: 'user-1',
            username: 'amir',
            email: 'amir@finflow.ir',
            full_name: 'Amir Hossein',
            currency_preference: 'k-toman',
            is_active: true,
            created_at: '2025-01-01T00:00:00Z',
            updated_at: '2025-01-01T00:00:00Z',
          },
        }),
        logout: vi.fn().mockResolvedValue({ success: true }),
        me: vi.fn().mockResolvedValue({
          id: 'user-1',
          username: 'amir',
          email: 'amir@finflow.ir',
          full_name: 'Amir Hossein',
          currency_preference: 'k-toman',
          is_active: true,
          created_at: '2025-01-01T00:00:00Z',
          updated_at: '2025-01-01T00:00:00Z',
        }),
        updateProfile: vi.fn().mockResolvedValue({
          id: 'user-1',
          username: 'amir',
          email: 'amir@finflow.ir',
          full_name: 'Amir Updated',
          currency_preference: 'k-toman',
          is_active: true,
          created_at: '2025-01-01T00:00:00Z',
          updated_at: '2025-01-02T00:00:00Z',
        }),
        changePassword: vi.fn().mockResolvedValue({
          access_token: 'rotated-jwt-token',
          token_type: 'bearer',
          user: {
            id: 'user-1',
            username: 'amir',
            email: 'amir@finflow.ir',
            full_name: 'Amir Hossein',
            currency_preference: 'k-toman',
            is_active: true,
            created_at: '2025-01-01T00:00:00Z',
            updated_at: '2025-01-03T00:00:00Z',
          },
        }),
      },
      getAccounts: vi.fn().mockResolvedValue([
        {
          id: 'acc-1',
          name: 'Pasargad Bank',
          account_type: 'ASSET',
          subtype: 'BANK',
          balance_cached: 10000000,
          balance_ktoman: 1000.0,
          balance_formatted: '۱,۰۰۰ ک.ت',
          is_active: true,
        },
      ]),
      getCategories: vi.fn().mockResolvedValue([
        {
          id: 'cat-1',
          name: 'Groceries & Market',
          slug: 'groceries',
          type: 'EXPENSE',
          is_system: true,
        },
      ]),
      getTransactions: vi.fn().mockResolvedValue([]),
      getBalanceSheet: vi.fn().mockResolvedValue({
        assets_total_irr: 10000000,
        assets_total_ktoman: 1000.0,
        liabilities_total_irr: 0,
        liabilities_total_ktoman: 0,
        equity_total_irr: 10000000,
        equity_total_ktoman: 1000.0,
        income_total_irr: 99000000,
        income_total_ktoman: 9900.0,
        expense_total_irr: 44000000,
        expense_total_ktoman: 4400.0,
        net_income_irr: 55000000,
        net_income_ktoman: 5500.0,
        liquid_net_worth_irr: 10000000,
        liquid_net_worth_ktoman: 1000.0,
        is_balanced: true,
        discrepancy_irr: 0,
      }),
      getAnalyticsOverview: vi.fn().mockResolvedValue({
        jalali_year: 1405,
        jalali_month: 1,
        period_label: '1405/01',
        income_irr: 12000000,
        income_ktoman: 1200,
        expense_irr: 3500000,
        expense_ktoman: 350,
        net_savings_irr: 8500000,
        net_savings_ktoman: 850,
        transaction_count: 4,
      }),
      getDebts: vi.fn().mockResolvedValue([
        {
          id: 'debt-1',
          contact_name: 'Amirali',
          type: 'RECEIVABLE',
          origin_type: 'CASH_OUTFLOW',
          total_amount_irr: 10000000,
          total_amount_ktoman: 1000.0,
          total_amount_formatted: '۱,۰۰۰ ک.ت',
          remaining_amount_irr: 10000000,
          remaining_amount_ktoman: 1000.0,
          remaining_amount_formatted: '۱,۰۰۰ ک.ت',
          account_id: 'acc-1',
          status: 'ACTIVE',
          settlements: [],
        },
      ]),
      getBudgets: vi.fn().mockResolvedValue([]),
      upsertBudget: vi.fn().mockResolvedValue({
        id: 'budget-1',
        user_id: 'user-1',
        category_id: 'cat-1',
        category_name: 'Groceries & Market',
        jalali_year: 1405,
        jalali_month: 1,
        amount_irr: 50000000,
        amount_ktoman: 5000,
        amount_formatted: '۵,۰۰۰ ک.ت',
        created_at: '2026-04-04T10:00:00Z',
      }),
      getBudgetRunway: vi.fn().mockResolvedValue(null),
      getSankey: vi.fn().mockResolvedValue({ nodes: [], links: [] }),
      getJalaliHeatmap: vi.fn().mockResolvedValue({
        jalali_year: 1403,
        jalali_month: 8,
        days_in_month: 30,
        daily_data: [],
      }),
      getCumulativeBurn: vi.fn().mockResolvedValue(null),
      getOutliers: vi.fn().mockResolvedValue([]),
      getCategoryDonut: vi.fn().mockResolvedValue({
        total_irr: 0,
        total_ktoman: 0,
        total_formatted: '0 k-Toman',
        series: [],
      }),
      getAlerts: vi.fn().mockResolvedValue({
        unread_count: 0,
        total_count: 0,
        alerts: [],
      }),
      setAlertState: vi.fn().mockResolvedValue({
        alert_key: 'budget:11111111-1111-1111-1111-111111111111:1405-01:warning',
        state: 'READ',
        updated_at: '2026-04-04T10:00:00Z',
      }),
      markAllAlertsRead: vi.fn().mockResolvedValue({
        marked_count: 0,
        unread_count: 0,
      }),
      getCategoryDrill: vi.fn().mockResolvedValue({
        jalali_year: 1405,
        jalali_month: 1,
        period_label: '1405/01',
        category: {
          id: 'cat-1',
          name: 'Groceries & Market',
          slug: 'groceries',
          type: 'EXPENSE',
          icon: 'shopping-cart',
          color: '#84B7F9',
        },
        total_irr: 2500000,
        total_ktoman: 250,
        total_formatted: '250 k-Toman',
        transaction_count: 1,
        budget_cap_irr: 50000000,
        budget_cap_ktoman: 5000,
        budget_percentage: 5,
        transactions: [],
      }),
      getHeatmapDay: vi.fn().mockResolvedValue({
        jalali_year: 1405,
        jalali_month: 1,
        jalali_day: 15,
        jalali_date: '1405/01/15',
        period_label: '1405/01/15',
        income_irr: 0,
        income_ktoman: 0,
        expense_irr: 2500000,
        expense_ktoman: 250,
        net_irr: -2500000,
        net_ktoman: -250,
        transaction_count: 1,
        transactions: [],
      }),
      createTransaction: vi.fn().mockResolvedValue({}),
      createQuickEntry: vi.fn().mockResolvedValue({}),
      updateTransaction: vi.fn().mockResolvedValue({}),
      deleteTransaction: vi.fn().mockResolvedValue({ success: true }),
      parseSMS: vi.fn().mockResolvedValue({
        bank: 'MELLAT',
        transaction_type: 'DEBIT',
        amount_irr: 500000,
        amount_ktoman: 50.0,
        jalali_date: '1403/08/25',
        confidence: 0.95,
        is_valid: true,
        detected_category_slug: 'groceries',
      }),
      parseAndCreateSMS: vi.fn().mockResolvedValue({}),
      verifyLedger: vi.fn().mockResolvedValue({
        is_valid: true,
        total_transactions_verified: 0,
        message: 'OK',
      }),
      createDebt: vi.fn().mockResolvedValue({ id: 'debt-1', contact_name: 'Amirali' }),
      topupDebt: vi.fn().mockResolvedValue({ id: 'debt-1', total_amount_ktoman: 1500 }),
      settleDebt: vi.fn().mockResolvedValue({}),
      createAccount: vi.fn().mockResolvedValue({}),
      createCategory: vi.fn().mockResolvedValue({
        id: 'cat-2',
        name: 'Software',
        slug: 'software',
        type: 'EXPENSE',
      }),
    },
  };
});

function seedAuthenticatedSession() {
  localStorage.setItem('finflow_user', JSON.stringify(MOCK_USER));
  useAuthStore.setState({
    user: MOCK_USER,
    isAuthenticated: true,
    isAuthChecking: false,
  });
}

let activeTestQueryClient: QueryClient;

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
      },
    },
  });
}

function renderApp(client?: QueryClient) {
  activeTestQueryClient = client ?? createTestQueryClient();
  return render(
    <QueryClientProvider client={activeTestQueryClient}>
      <App />
    </QueryClientProvider>
  );
}

describe('FinFlow App Component (Bilingual, Auth-Gated & Modular)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(api.auth.config).mockResolvedValue({ allow_public_registration: true });
    vi.mocked(api.getTransactions).mockResolvedValue([]);
    vi.mocked(api.getBudgetRunway).mockResolvedValue(null as unknown as BudgetRunwayDTO);
    vi.mocked(api.getBalanceSheet).mockResolvedValue({
      assets_total_irr: 10000000,
      assets_total_ktoman: 1000.0,
      liabilities_total_irr: 0,
      liabilities_total_ktoman: 0,
      equity_total_irr: 10000000,
      equity_total_ktoman: 1000.0,
      income_total_irr: 99000000,
      income_total_ktoman: 9900.0,
      expense_total_irr: 44000000,
      expense_total_ktoman: 4400.0,
      net_income_irr: 55000000,
      net_income_ktoman: 5500.0,
      liquid_net_worth_irr: 10000000,
      liquid_net_worth_ktoman: 1000.0,
      is_balanced: true,
      discrepancy_irr: 0,
    });
    vi.mocked(api.getAnalyticsOverview).mockResolvedValue({
      jalali_year: 1405,
      jalali_month: 1,
      period_label: '1405/01',
      income_irr: 12000000,
      income_ktoman: 1200,
      expense_irr: 3500000,
      expense_ktoman: 350,
      net_savings_irr: 8500000,
      net_savings_ktoman: 850,
      transaction_count: 4,
    });
    vi.mocked(api.getCategoryDonut).mockResolvedValue({
      total_irr: 0,
      total_ktoman: 0,
      total_formatted: '0 k-Toman',
      series: [],
    });
    seedAuthenticatedSession();
  });

  it('renders AuthModal when unauthenticated without firing protected data fetches', async () => {
    localStorage.clear();
    vi.mocked(api.auth.me).mockRejectedValueOnce(new ApiError('Unauthorized', 401));
    vi.mocked(api.auth.refresh).mockRejectedValueOnce(new ApiError('Unauthorized', 401));
    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
      isAuthChecking: false,
    });

    renderApp();

    await waitFor(() => {
      expect(screen.getByText('Welcome Back')).toBeInTheDocument();
      expect(screen.getByText('Sign In to FinFlow')).toBeInTheDocument();
    });

    expect(api.getAccounts).not.toHaveBeenCalled();
    expect(api.getCategories).not.toHaveBeenCalled();
    expect(api.getTransactions).not.toHaveBeenCalled();
    expect(api.getBalanceSheet).not.toHaveBeenCalled();
    expect(api.getAnalyticsOverview).not.toHaveBeenCalled();
  });

  it('renders PwaUpdateBanner above AuthModal when unauthenticated', async () => {
    localStorage.clear();
    vi.mocked(api.auth.me).mockRejectedValueOnce(new ApiError('Unauthorized', 401));
    vi.mocked(api.auth.refresh).mockRejectedValueOnce(new ApiError('Unauthorized', 401));
    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
      isAuthChecking: false,
    });

    renderApp();

    await waitFor(() => {
      expect(screen.getByText('Sign In to FinFlow')).toBeInTheDocument();
    });

    const updateSW = vi.fn();
    act(() => {
      window.dispatchEvent(new CustomEvent('finflow:sw-update', { detail: { updateSW } }));
    });

    const banner = await screen.findByTestId('pwa-update-banner');
    expect(banner).toBeInTheDocument();
    expect(banner.className).toContain('z-[70]');
    fireEvent.click(within(banner).getByRole('button', { name: 'Update' }));
    expect(updateSW).toHaveBeenCalledTimes(1);
  });

  it('renders FinFlow title, English interface, and monthly KPIs from /analytics/overview', async () => {
    renderApp();
    await waitFor(() => {
      expect(screen.getByText('FinFlow')).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Overview' })).toBeInTheDocument();
      expect(screen.getAllByText('Liquid Net Worth').length).toBeGreaterThan(0);
      expect(document.documentElement.dir).toBe('ltr');
      // Uses /analytics/overview (1,200 / 350) instead of all-time balanceSheet (9,900 / 4,400)
      const inflowEl = screen.getByTestId('monthly-inflow-value');
      const outflowEl = screen.getByTestId('monthly-outflow-value');
      expect(inflowEl).toHaveTextContent('1,200 k-Toman');
      expect(outflowEl).toHaveTextContent('350 k-Toman');
      expect(inflowEl.className).toContain('tabular-nums');
      expect(inflowEl.className).not.toContain('font-mono');
    });
  });

  it('renders concise navigation tabs in strict order (Overview -> Debts -> Transactions -> Analytics -> Accounts -> Budgets)', async () => {
    renderApp();
    await waitFor(() => {
      const tabs = screen.getAllByRole('tab');
      expect(tabs).toHaveLength(6);
      expect(tabs[0]).toHaveTextContent('Overview');
      expect(tabs[1]).toHaveTextContent(/^Debts/);
      expect(tabs[2]).toHaveTextContent(/^Transactions/);
      expect(tabs[3]).toHaveTextContent('Analytics');
      expect(tabs[4]).toHaveTextContent(/^Accounts/);
      expect(tabs[5]).toHaveTextContent('Budgets');
    });
  });

  it('includes dynamic Jalali year 1405 and current year in year selector', async () => {
    renderApp();
    const curYear = getCurrentJalali().year;

    await waitFor(() => {
      expect(screen.getByTestId('jalali-year-select')).toBeInTheDocument();
    });

    const yearSelect = screen.getByTestId('jalali-year-select') as HTMLSelectElement;
    const optionValues = Array.from(yearSelect.options).map((o) => Number(o.value));
    expect(optionValues).toContain(1405);
    expect(optionValues).toContain(curYear);
  });

  it('toggles language seamlessly between English and Persian', async () => {
    renderApp();
    await waitFor(() => {
      expect(screen.getByText('فارسی')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('فارسی'));

    await waitFor(() => {
      expect(document.documentElement.dir).toBe('rtl');
      expect(screen.getByRole('tab', { name: 'پیشخوان' })).toBeInTheDocument();
      expect(screen.getByText('کل ثروت نقد (Net Worth)')).toBeInTheDocument();
      expect(screen.getByText('English')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('English'));

    await waitFor(() => {
      expect(document.documentElement.dir).toBe('ltr');
      expect(screen.getByRole('tab', { name: 'Overview' })).toBeInTheDocument();
    });
  });

  it('renders Net Debts & Receivables KPI card on Overview and moves Double-Entry Invariant pill to AccountsView', async () => {
    renderApp();
    await waitFor(() => {
      expect(screen.getByText('Net Debts & Receivables')).toBeInTheDocument();
      expect(screen.getByTestId('net-debts-value')).toHaveTextContent('+1,000 k-Toman');
      expect(screen.getByTestId('net-debts-breakdown')).toHaveTextContent('Owed to you: 1,000');
      expect(screen.getByTestId('net-debts-breakdown')).toHaveTextContent('You owe: 0');
      expect(screen.queryByText('Assets = Liabilities + Equity')).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: /^Accounts/i }));
    await waitFor(() => {
      const pill = screen.getByTestId('accounts-ledger-invariant-pill');
      expect(pill).toHaveTextContent('Double-Entry Invariant');
      expect(pill).toHaveTextContent('100% Balanced');
      expect(screen.getByRole('button', { name: /Verify Ledger/i })).toBeInTheDocument();
    });
  });

  it('opens QuickEntryModal on pressing N keyboard shortcut and closes on Escape', async () => {
    renderApp();

    fireEvent.keyDown(window, { key: 'n', code: 'KeyN' });

    await waitFor(() => {
      expect(screen.getByText('Sub-3s Fast Transaction Entry')).toBeInTheDocument();
    });

    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });

    await waitFor(() => {
      expect(screen.queryByText('Sub-3s Fast Transaction Entry')).not.toBeInTheDocument();
    });
  });

  it('opens AddCategoryModal and renders visual icon picker', async () => {
    renderApp();

    const addCatBtn = screen.getAllByTitle('Create Custom Category')[0];
    fireEvent.click(addCatBtn);

    await waitFor(() => {
      expect(screen.getByText('Create Custom Category')).toBeInTheDocument();
      expect(screen.getByText('Category Name (English):')).toBeInTheDocument();
      expect(screen.getByText('Select Visual Icon:')).toBeInTheDocument();
      expect(screen.getByText('Color Accent Token:')).toBeInTheDocument();
    });
  });

  it('opens EditTransactionModal from TransactionsView and calls api.updateTransaction', async () => {
    vi.mocked(api.getTransactions).mockResolvedValue([SAMPLE_TX, VOIDED_TX]);

    renderApp();

    const ledgerTab = screen.getByRole('tab', { name: /Transactions/i });
    fireEvent.click(ledgerTab);

    await waitFor(() => {
      expect(screen.getAllByText('Hyperstar Groceries').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Voided').length).toBeGreaterThan(0);
    });

    // Click Edit on the first editable transaction (Desktop table button)
    const editButtons = screen.getAllByTitle('Edit Transaction');
    expect(editButtons[0]).not.toBeDisabled();
    fireEvent.click(editButtons[0]);

    await waitFor(() => {
      expect(screen.getByText('Edit Posted Transaction')).toBeInTheDocument();
    });

    // Update description and submit
    const descInput = await screen.findByDisplayValue('Hyperstar Groceries');
    fireEvent.change(descInput, { target: { value: 'Hyperstar Updated' } });

    const saveBtn = screen.getByText('Save Changes');
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(api.updateTransaction).toHaveBeenCalledWith(
        'tx-1',
        expect.objectContaining({
          type: 'EXPENSE',
          amount_ktoman: 250,
          account_id: 'acc-1',
          description: 'Hyperstar Updated',
        })
      );
    });
  });

  it('allows setting a category budget cap in BudgetsView and calls api.upsertBudget', async () => {
    renderApp();

    const budgetsTab = screen.getByRole('tab', { name: /Budgets/i });
    fireEvent.click(budgetsTab);

    await waitFor(() => {
      expect(screen.getByText('Monthly Category Budget Caps')).toBeInTheDocument();
      expect(screen.getByText('Set Cap')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Set Cap'));

    const capInput = screen.getByLabelText(/Groceries & Market Cap/i);
    fireEvent.change(capInput, { target: { value: '5000' } });

    fireEvent.click(screen.getByText('Save Cap'));

    await waitFor(() => {
      expect(api.upsertBudget).toHaveBeenCalledWith(
        expect.objectContaining({
          category_id: 'cat-1',
          amount_ktoman: 5000,
        })
      );
    });
  });

  it('opens CategoryDrillDrawer when category drill is triggered from CategoryDonutChart', async () => {
    vi.mocked(api.getCategoryDonut).mockResolvedValue({
      total_irr: 2500000,
      total_ktoman: 250,
      total_formatted: '250 k-Toman',
      series: [
        {
          category_id: 'cat-1',
          name: 'Groceries & Market',
          value: 250,
          amount_irr: 2500000,
          color: '#84B7F9',
          percentage: 100,
        },
      ],
    });

    renderApp();

    const analyticsTab = screen.getByRole('tab', { name: /Analytics/i });
    fireEvent.click(analyticsTab);

    await waitFor(() => {
      expect(screen.getByTestId('donut-slice-cat-1')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('donut-slice-cat-1'));

    await waitFor(
      () => {
        expect(api.getCategoryDrill).toHaveBeenCalledWith(
          'cat-1',
          expect.any(Number),
          expect.any(Number),
          'month',
          expect.any(AbortSignal)
        );
        expect(screen.getByText(/Category Breakdown/i)).toBeInTheDocument();
      },
      { timeout: 3000 }
    );
  });

  it('navigates to Debts tab, displays debt with origin badge, and opens Top-Up modal', async () => {
    renderApp();

    const debtsTab = screen.getByRole('tab', { name: /^Debts/i });
    fireEvent.click(debtsTab);

    await waitFor(() => {
      expect(screen.getByText('Amirali')).toBeInTheDocument();
      expect(screen.getByText('Direct Outflow')).toBeInTheDocument();
    });

    const topupBtn = screen.getByTitle('Top-Up Loan / Debt Balance');
    fireEvent.click(topupBtn);

    await waitFor(() => {
      expect(screen.getByText('Top-Up Debt with Amirali')).toBeInTheDocument();
      expect(screen.getByText('Additional Amount (k-Toman):')).toBeInTheDocument();
    });
  });

  it('opens AddDebtModal with dual receivable origin toggles', async () => {
    renderApp();

    const debtsTab = screen.getByRole('tab', { name: /^Debts/i });
    fireEvent.click(debtsTab);

    await waitFor(() => {
      expect(screen.getByText('New Debt / Loan')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('New Debt / Loan'));

    await waitFor(() => {
      expect(screen.getByText('Create New Debt or Loan')).toBeInTheDocument();
      expect(screen.getByText('Direct Outflow / Reimbursable')).toBeInTheDocument();
      expect(screen.getByText('Service Rendered / Income Accrual')).toBeInTheDocument();
    });
  });

  it('supports QuickEntryModal quick chips, Today/Yesterday date pills, and collapsible SMS Paste toggle', async () => {
    renderApp();

    await waitFor(() => {
      expect(screen.getByText('FinFlow')).toBeInTheDocument();
    });

    fireEvent.keyDown(window, { key: 'n', code: 'KeyN' });

    await waitFor(() => {
      expect(screen.getByText('Sub-3s Fast Transaction Entry')).toBeInTheDocument();
    });

    // Quick-add chips accumulate and Clear resets
    fireEvent.click(screen.getByRole('button', { name: '+10' }));
    fireEvent.click(screen.getByRole('button', { name: '+50' }));

    const amountInput = screen.getByLabelText('Amount (k-Toman)') as HTMLInputElement;
    expect(amountInput.value).toBe('60');
    expect(screen.getByText(/60,000 Tomans/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(amountInput.value).toBe('');

    fireEvent.click(screen.getByRole('button', { name: '+100' }));

    // 1-tap Yesterday pill updates active state and effective Jalali date
    const yesterdayBtn = screen.getByRole('button', { name: 'Yesterday' });
    fireEvent.click(yesterdayBtn);
    expect(yesterdayBtn).toHaveAttribute('aria-pressed', 'true');

    // Collapsible SMS Paste toggle reveals textarea and Parse & Fill
    const smsToggleBtn = screen.getByRole('button', { name: /SMS Paste/i });
    expect(screen.queryByText('Parse & Fill')).not.toBeInTheDocument();
    fireEvent.click(smsToggleBtn);
    expect(screen.getByText('Parse & Fill')).toBeInTheDocument();
    fireEvent.click(smsToggleBtn);

    // Submit posts with yesterday's Tehran Jalali date
    fireEvent.click(screen.getByRole('button', { name: /Post to Double-Entry Ledger/i }));

    await waitFor(() => {
      expect(api.createQuickEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          amount_ktoman: 100,
          type: 'EXPENSE',
          account_id: 'acc-1',
          date: getTehranJalaliOffset(-1).formatted,
        }),
        expect.objectContaining({ idempotencyKey: expect.any(String) })
      );
    });
  });

  it('orders CategoryTile grid in QuickEntryModal by usage in recentTransactions', async () => {
    vi.mocked(api.getCategories).mockResolvedValue([
      {
        id: 'cat-1',
        name: 'Groceries & Market',
        slug: 'groceries',
        type: 'EXPENSE',
        icon: 'shopping-cart',
        color: '#84B7F9',
        is_system: true,
      },
      {
        id: 'cat-2',
        name: 'Transport & Snapp',
        slug: 'transport',
        type: 'EXPENSE',
        icon: 'car',
        color: '#7FC893',
        is_system: true,
      },
    ]);

    vi.mocked(api.getTransactions).mockResolvedValue([
      {
        ...SAMPLE_TX,
        id: 'tx-t1',
        category_id: 'cat-2',
        category_name: 'Transport & Snapp',
        category_icon: 'car',
        category_color: '#7FC893',
        description: 'Snapp Ride 1',
      },
      {
        ...SAMPLE_TX,
        id: 'tx-t2',
        category_id: 'cat-2',
        category_name: 'Transport & Snapp',
        category_icon: 'car',
        category_color: '#7FC893',
        description: 'Snapp Ride 2',
      },
    ]);

    renderApp();

    await waitFor(() => {
      expect(screen.getByText('Snapp Ride 1')).toBeInTheDocument();
      expect(screen.getAllByText('Transport & Snapp').length).toBeGreaterThan(0);
    });

    fireEvent.keyDown(window, { key: 'n', code: 'KeyN' });

    await waitFor(() => {
      expect(screen.getByText('Sub-3s Fast Transaction Entry')).toBeInTheDocument();
    });

    const dialog = screen.getByRole('dialog');
    const buttons = Array.from(dialog.querySelectorAll('button'));
    const transportIdx = buttons.findIndex((b) => b.textContent?.includes('Transport & Snapp'));
    const groceriesIdx = buttons.findIndex((b) => b.textContent?.includes('Groceries & Market'));

    expect(transportIdx).toBeGreaterThan(-1);
    expect(groceriesIdx).toBeGreaterThan(-1);
    expect(transportIdx).toBeLessThan(groceriesIdx);
  });

  it('switches PeriodRangeSelector to 30d, updates period_label across views, and calls multi-range APIs', async () => {
    renderApp();

    await waitFor(() => {
      expect(screen.getByTestId('range-btn-30d')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('range-btn-30d'));

    await waitFor(() => {
      expect(api.getAnalyticsOverview).toHaveBeenCalledWith(
        undefined,
        undefined,
        '30d',
        expect.any(AbortSignal)
      );
      expect(api.getTransactions).toHaveBeenCalledWith(
        {
          range: '30d',
          year: undefined,
          month: undefined,
          limit: 100,
        },
        expect.any(AbortSignal)
      );
      expect(screen.getByTestId('overview-inflow-period')).toHaveTextContent('Last 30 Days');
      expect(screen.getByTestId('overview-period-badge')).toHaveTextContent('Last 30 Days');
    });
    // Non-overview analytics query stays lazy until Analytics tab is opened
    expect(api.getJalaliHeatmap).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('tab', { name: /^Transactions/i }));
    await waitFor(() => {
      expect(screen.getByTestId('transactions-period-badge')).toHaveTextContent('Last 30 Days');
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Analytics' }));
    await waitFor(() => {
      expect(api.getJalaliHeatmap).toHaveBeenCalledWith(
        undefined,
        undefined,
        '30d',
        expect.any(AbortSignal)
      );
      expect(screen.getByTestId('analytics-period-badge')).toHaveTextContent('Last 30 Days');
      expect(screen.queryByLabelText('Analytics Month')).not.toBeInTheDocument();
    });
  });

  it('passes exact (jalali_year, jalali_month, jalali_day) to HeatmapDayInspector in 30d cross-month mode and drills month in 1y mode', async () => {
    vi.mocked(api.getJalaliHeatmap).mockImplementation(async (_y, _m, range) => {
      if (range === '30d') {
        return {
          jalali_year: 1405,
          jalali_month: 1,
          days_in_month: 30,
          range: '30d',
          period_label: '۳۰ روز گذشته',
          bucket_type: 'day',
          daily_data: [
            {
              day: 1,
              jalali_year: 1404,
              jalali_month: 12,
              jalali_day: 29,
              jalali_date: '1404/12/29',
              label: '12/29',
              bucket_type: 'day',
              amount_irr: 1000000,
              amount_ktoman: 100,
              count: 1,
            },
          ],
        };
      }
      if (range === '1y') {
        return {
          jalali_year: 1405,
          jalali_month: 1,
          days_in_month: 1,
          range: '1y',
          period_label: '۱ سال گذشته',
          bucket_type: 'month',
          daily_data: [
            {
              day: 1,
              jalali_year: 1405,
              jalali_month: 3,
              jalali_day: null,
              jalali_date: '1405/03',
              label: '1405/03',
              bucket_type: 'month',
              amount_irr: 5000000,
              amount_ktoman: 500,
              count: 3,
            },
          ],
        };
      }
      return {
        jalali_year: 1405,
        jalali_month: 1,
        days_in_month: 31,
        range: 'month',
        bucket_type: 'day',
        daily_data: [],
      };
    });

    renderApp();
    fireEvent.click(screen.getByRole('tab', { name: 'Analytics' }));
    fireEvent.click(screen.getByTestId('range-btn-30d'));

    await waitFor(() => {
      expect(screen.getByTestId('heatmap-day-grid')).toBeInTheDocument();
    });

    const crossMonthDayBtns = screen.getAllByText('12/29');
    fireEvent.click(crossMonthDayBtns[0]);

    await waitFor(() => {
      expect(api.getHeatmapDay).toHaveBeenCalledWith(29, 1404, 12, expect.any(AbortSignal));
    });

    // Close day inspector if open, then test 1y monthly rollup drill
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
    fireEvent.click(screen.getByTestId('range-btn-1y'));

    await waitFor(() => {
      expect(screen.getByTestId('heatmap-month-grid')).toBeInTheDocument();
    });

    fireEvent.click(within(screen.getByTestId('heatmap-month-grid')).getByText('Khordad 1405'));

    await waitFor(() => {
      expect(api.getAnalyticsOverview).toHaveBeenCalledWith(
        1405,
        3,
        'month',
        expect.any(AbortSignal)
      );
      expect(screen.getByTestId('analytics-period-badge')).toHaveTextContent('Khordad 1405');
    });
  });

  it('syncs ECharts textStyle.fontFamily with THEME_COLORS.fontFamily', async () => {
    vi.mocked(api.getCategoryDonut).mockResolvedValue({
      total_irr: 2500000,
      total_ktoman: 250,
      total_formatted: '250 k-Toman',
      series: [
        {
          category_id: 'cat-1',
          name: 'Groceries & Market',
          value: 250,
          amount_irr: 2500000,
          color: '#84B7F9',
          percentage: 100,
        },
      ],
    });

    renderApp();

    await waitFor(() => {
      const charts = screen.getAllByTestId('mock-echarts');
      expect(charts.length).toBeGreaterThan(0);
      expect(charts[0]).toHaveAttribute('data-font-family', THEME_COLORS.fontFamily);
    });
  });

  it('renders FinFlow brand mark, non-clipping wrapped desktop nav, and MobileBottomNav with More sheet', async () => {
    renderApp();

    await waitFor(() => {
      expect(screen.getByTestId('finflow-brand-mark')).toBeInTheDocument();
    });

    // Desktop nav uses flex-wrap instead of horizontal clipping
    const tablist = screen.getByRole('tablist', { name: 'Primary Navigation' });
    expect(tablist.className).toContain('flex-wrap');
    expect(tablist.className).not.toContain('overflow-x-auto');

    // MobileBottomNav 5 slots
    const mobileNav = screen.getByTestId('mobile-bottom-nav');
    expect(within(mobileNav).getByTestId('mobile-nav-overview')).toBeInTheDocument();
    expect(within(mobileNav).getByTestId('mobile-nav-debts')).toBeInTheDocument();
    expect(within(mobileNav).getByTestId('mobile-nav-quick-entry')).toBeInTheDocument();
    expect(within(mobileNav).getByTestId('mobile-nav-transactions')).toBeInTheDocument();
    expect(within(mobileNav).getByTestId('mobile-nav-more')).toBeInTheDocument();

    // More sheet opens with Analytics, Accounts, Budgets and closes on Escape or backdrop
    fireEvent.click(screen.getByTestId('mobile-nav-more'));
    const moreSheet = await screen.findByTestId('mobile-more-sheet');
    expect(within(moreSheet).getByText('Analytics')).toBeInTheDocument();
    expect(within(moreSheet).getByText('Accounts')).toBeInTheDocument();
    expect(within(moreSheet).getByText('Budgets')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByTestId('mobile-more-sheet')).not.toBeInTheDocument();
    });

    // Reopen and navigate to Budgets via More sheet
    fireEvent.click(screen.getByTestId('mobile-nav-more'));
    const reopenedSheet = await screen.findByTestId('mobile-more-sheet');
    fireEvent.click(within(reopenedSheet).getByText('Budgets'));

    await waitFor(() => {
      expect(screen.queryByTestId('mobile-more-sheet')).not.toBeInTheDocument();
      expect(screen.getByText('Monthly Category Budget Caps')).toBeInTheDocument();
    });
  });

  it('displays real total transaction count on badge and loads next page via Load more button', async () => {
    const page1: TransactionListResult = [
      { ...SAMPLE_TX, id: 'tx-1', description: 'First Tx' },
      { ...SAMPLE_TX, id: 'tx-2', description: 'Second Tx' },
    ];
    Object.defineProperty(page1, 'totalCount', { value: 3, enumerable: false, configurable: true });

    const page2: TransactionListResult = [
      { ...SAMPLE_TX, id: 'tx-3', description: 'Third Tx' },
    ];
    Object.defineProperty(page2, 'totalCount', { value: 3, enumerable: false, configurable: true });

    vi.mocked(api.getTransactions).mockImplementation(async (params) => {
      if (params?.offset === 2) {
        return page2;
      }
      return page1;
    });

    renderApp();

    await waitFor(() => {
      const txTab = screen.getByRole('tab', { name: /^Transactions/i });
      expect(txTab).toHaveTextContent('Transactions (3)');
    });

    fireEvent.click(screen.getByRole('tab', { name: /^Transactions/i }));

    await waitFor(() => {
      expect(screen.getByText('First Tx')).toBeInTheDocument();
      expect(screen.getByTestId('load-more-transactions-btn')).toHaveTextContent('Load more');
    });

    fireEvent.click(screen.getByTestId('load-more-transactions-btn'));

    await waitFor(() => {
      expect(api.getTransactions).toHaveBeenLastCalledWith(
        expect.objectContaining({
          offset: 2,
          limit: 100,
        }),
        expect.any(AbortSignal)
      );
      expect(screen.getByText('Third Tx')).toBeInTheDocument();
      expect(screen.queryByTestId('load-more-transactions-btn')).not.toBeInTheDocument();
    });
  });

  it('renders Period Progress Card without Burn Index and shows Daily Avg Spend', async () => {
    vi.mocked(api.getBudgetRunway).mockResolvedValue({
      jalali_year: 1405,
      jalali_month: 9,
      days_in_month: 30,
      day_of_month: 10,
      days_remaining: 20,
      total_budget_irr: 10000000,
      total_budget_ktoman: 1000,
      spent_irr: 3500000,
      spent_ktoman: 350,
      remaining_budget_irr: 6500000,
      remaining_budget_ktoman: 650,
      daily_runway_irr: 325000,
      daily_runway_ktoman: 32.5,
      burn_velocity_irr_per_day: 350000,
      burn_velocity_ktoman_per_day: 35,
      burn_velocity_index: 1.5,
      projected_spend_irr: 10500000,
      projected_spend_ktoman: 1050,
      days_to_exhaustion: null,
      status: 'ON_TRACK',
    });

    renderApp();

    await waitFor(() => {
      expect(screen.getByText('Period Progress')).toBeInTheDocument();
      expect(screen.queryByText(/Burn Index/i)).not.toBeInTheDocument();
      expect(
        screen.queryByText(/Dynamic variable-length solar months/i)
      ).not.toBeInTheDocument();
      expect(screen.getByText('Daily Avg Spend')).toBeInTheDocument();
      expect(screen.getByTestId('daily-avg-spend-value')).toHaveTextContent('35 k-Toman');
      expect(screen.getByRole('progressbar')).toBeInTheDocument();
    });
  });

  it('resolves CategoryIcon by keyword for legacy categories like Smoking and renders SMS-only badge in TransactionsView', async () => {
    expect(resolveCategoryIcon(null, 'Smoking')).toBe(Cigarette);
    expect(resolveCategoryIcon('folder', 'Smoking')).toBe(Cigarette);
    expect(resolveCategoryIcon(null, 'کافه و قهوه')).toBe(Coffee);
    expect(resolveCategoryIcon(null, 'غذا و رستوران')).toBe(Utensils);
    expect(resolveCategoryIcon(null, 'Unknown Miscellaneous')).toBe(Folder);

    vi.mocked(api.getTransactions).mockResolvedValue([
      {
        ...SAMPLE_TX,
        id: 'tx-sms',
        description: 'Marlboro Gold',
        source: 'SMS',
        category_id: 'cat-smoke',
        category_name: 'Smoking',
        category_icon: undefined,
      },
      {
        ...SAMPLE_TX,
        id: 'tx-manual',
        description: 'Manual Bakery',
        source: 'MANUAL',
      },
    ]);

    renderApp();

    fireEvent.click(screen.getByRole('tab', { name: /^Transactions/i }));

    await waitFor(() => {
      expect(screen.getByText('Marlboro Gold')).toBeInTheDocument();
      expect(screen.getByText('Manual Bakery')).toBeInTheDocument();
      expect(screen.getByTestId('tx-sms-badge-tx-sms')).toHaveTextContent('SMS');
      expect(screen.queryByTestId('tx-sms-badge-tx-manual')).not.toBeInTheDocument();
      expect(screen.queryByText(/Manual$/i)).not.toBeInTheDocument();
      expect(screen.getAllByText('Pasargad Bank').length).toBeGreaterThan(0);
    });
  });

  it('shows Retry banner, unknown ledger badge, and em-dash instead of fake 0 k-Toman when balance-sheet rejects (500)', async () => {
    vi.mocked(api.getBalanceSheet).mockRejectedValue(new Error('500 Internal Server Error'));

    renderApp();

    await waitFor(() => {
      expect(screen.getByTestId('partial-error-banner')).toBeInTheDocument();
      expect(screen.getByTestId('retry-fetch-btn')).toBeInTheDocument();
      const liquidEl = screen.getByTestId('liquid-net-worth-value');
      expect(liquidEl).toHaveTextContent('—');
      expect(liquidEl).not.toHaveTextContent('0 k-Toman');
    });

    fireEvent.click(screen.getByRole('tab', { name: /^Accounts/i }));

    await waitFor(() => {
      const pill = screen.getByTestId('accounts-ledger-invariant-pill');
      expect(pill).toHaveAttribute('data-status', 'unknown');
      expect(pill).toHaveTextContent('Unavailable');
      expect(pill).not.toHaveTextContent('100% Balanced');
    });
  });

  it('shows Retry banner and em-dash instead of fake 0 k-Toman when /analytics/overview rejects (500)', async () => {
    vi.mocked(api.getAnalyticsOverview).mockRejectedValue(new Error('500 Internal Server Error'));

    renderApp();

    await waitFor(() => {
      expect(screen.getByTestId('partial-error-banner')).toBeInTheDocument();
      expect(screen.getByTestId('monthly-inflow-value')).toHaveTextContent('—');
      expect(screen.getByTestId('monthly-outflow-value')).toHaveTextContent('—');
      expect(screen.getByTestId('period-net-savings-value')).toHaveTextContent('—');
      expect(screen.getByTestId('daily-avg-spend-value')).toHaveTextContent('—');
      expect(screen.getByTestId('monthly-inflow-value')).not.toHaveTextContent('0 k-Toman');
      expect(screen.getByTestId('monthly-outflow-value')).not.toHaveTextContent('0 k-Toman');
    });
  });

  it('preserves last known good data on transient refresh failure while showing Retry banner', async () => {
    renderApp();

    await waitFor(() => {
      expect(screen.getByTestId('monthly-inflow-value')).toHaveTextContent('1,200 k-Toman');
      expect(screen.queryByTestId('partial-error-banner')).not.toBeInTheDocument();
    });

    vi.mocked(api.getAnalyticsOverview).mockRejectedValue(new Error('503 Service Unavailable'));
    fireEvent.click(screen.getAllByTitle('Reload Live Data')[0]);

    await waitFor(() => {
      expect(screen.getByTestId('partial-error-banner')).toBeInTheDocument();
      expect(screen.getByTestId('monthly-inflow-value')).toHaveTextContent('1,200 k-Toman');
    });
  });

  it('uses in-app ConfirmModal and error toast instead of window.confirm/window.alert when deleting a transaction', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm');
    const alertSpy = vi.spyOn(window, 'alert');
    vi.mocked(api.getTransactions).mockResolvedValue([SAMPLE_TX]);
    vi.mocked(api.deleteTransaction).mockRejectedValueOnce(new Error('Delete rejected by server'));

    renderApp();

    fireEvent.click(screen.getByRole('tab', { name: /^Transactions/i }));

    await waitFor(() => {
      expect(screen.getAllByText('Hyperstar Groceries').length).toBeGreaterThan(0);
    });

    const deleteButtons = screen.getAllByTitle('Delete Entry & Revert Balance');
    fireEvent.click(deleteButtons[0]);

    await waitFor(() => {
      expect(screen.getByTestId('confirm-modal')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('confirm-modal-confirm-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('app-toast')).toHaveTextContent('Delete rejected by server');
    });

    expect(confirmSpy).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
    alertSpy.mockRestore();
  });

  it('shows and hides offline banner in response to browser offline/online events', async () => {
    renderApp();

    await waitFor(() => {
      expect(screen.queryByTestId('offline-banner')).not.toBeInTheDocument();
    });

    fireEvent(window, new Event('offline'));
    await waitFor(() => {
      expect(screen.getByTestId('offline-banner')).toBeInTheDocument();
    });

    fireEvent(window, new Event('online'));
    await waitFor(() => {
      expect(screen.queryByTestId('offline-banner')).not.toBeInTheDocument();
    });
  });

  it('ErrorBoundary catches render errors and displays fallback UI', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const ThrowingChild = () => {
      throw new Error('Boom render crash');
    };

    render(
      <ErrorBoundary>
        <ThrowingChild />
      </ErrorBoundary>
    );

    expect(screen.getByTestId('error-boundary-fallback')).toBeInTheDocument();
    expect(screen.getByText('Boom render crash')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reload page/i })).toBeInTheDocument();
    consoleSpy.mockRestore();
  });

  it('hides Create Account tab in AuthModal when registration is disabled or config fails', async () => {
    localStorage.clear();
    useAuthStore.setState({ user: null, isAuthenticated: false, isAuthChecking: false });
    vi.mocked(api.auth.me).mockRejectedValue(new ApiError('Unauthorized', 401));
    vi.mocked(api.auth.refresh).mockRejectedValue(new ApiError('Unauthorized', 401));
    vi.mocked(api.auth.config).mockResolvedValueOnce({ allow_public_registration: false });

    const { unmount } = renderApp();

    await waitFor(() => {
      expect(api.auth.config).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Welcome Back')).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: 'Create Account' })).not.toBeInTheDocument();
    unmount();

    vi.mocked(api.auth.config).mockRejectedValueOnce(new Error('network error'));
    const { unmount: unmountErr } = renderApp();
    await waitFor(() => {
      expect(api.auth.config).toHaveBeenCalledTimes(2);
      expect(screen.getByText('Welcome Back')).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: 'Create Account' })).not.toBeInTheDocument();
    unmountErr();

    vi.mocked(api.auth.config).mockResolvedValueOnce({ allow_public_registration: true });
    renderApp();
    expect(await screen.findByRole('button', { name: 'Create Account' })).toBeInTheDocument();

    // Restore default mocks for subsequent tests
    vi.mocked(api.auth.me).mockResolvedValue(MOCK_USER);
    vi.mocked(api.auth.refresh).mockResolvedValue({
      access_token: 'test-jwt-token',
      token_type: 'bearer',
      user: MOCK_USER,
    });
  });

  it('lazy-enables analytics and budgets queries only when their tabs are visited', async () => {
    renderApp();

    await waitFor(() => {
      expect(screen.getByTestId('monthly-inflow-value')).toHaveTextContent('1,200 k-Toman');
    });

    expect(api.getSankey).not.toHaveBeenCalled();
    expect(api.getJalaliHeatmap).not.toHaveBeenCalled();
    expect(api.getOutliers).not.toHaveBeenCalled();
    expect(api.getBudgets).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('tab', { name: 'Analytics' }));
    await waitFor(() => {
      expect(api.getSankey).toHaveBeenCalledTimes(1);
      expect(api.getJalaliHeatmap).toHaveBeenCalledTimes(1);
      expect(api.getOutliers).toHaveBeenCalledTimes(1);
    });
    expect(api.getBudgets).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('tab', { name: 'Budgets' }));
    await waitFor(() => {
      expect(api.getBudgets).toHaveBeenCalledTimes(1);
    });
  });

  it('uses debounced server-side search and category filter in TransactionsView', async () => {
    vi.mocked(api.getTransactions).mockImplementation(async (params) => {
      if (params?.search === 'REF-42') {
        return [{ ...SAMPLE_TX, id: 'tx-ref', description: 'Utility REF', reference_number: 'REF-42' }];
      }
      if (params?.category_id === 'cat-1') {
        return [{ ...SAMPLE_TX, id: 'tx-cat', description: 'Filtered Cat Tx' }];
      }
      return [SAMPLE_TX];
    });

    renderApp();
    fireEvent.click(screen.getByRole('tab', { name: /^Transactions/i }));

    const searchInput = await screen.findByPlaceholderText(/Search/i);
    fireEvent.change(searchInput, { target: { value: 'REF-42' } });

    await waitFor(
      () => {
        expect(api.getTransactions).toHaveBeenCalledWith(
          expect.objectContaining({ search: 'REF-42' }),
          expect.any(AbortSignal)
        );
        expect(screen.getByText('Utility REF')).toBeInTheDocument();
      },
      { timeout: 1500 }
    );

    fireEvent.change(searchInput, { target: { value: '' } });
    const categorySelect = screen.getByLabelText(/Category/i);
    fireEvent.change(categorySelect, { target: { value: 'cat-1' } });

    await waitFor(() => {
      expect(api.getTransactions).toHaveBeenCalledWith(
        expect.objectContaining({ category_id: 'cat-1' }),
        expect.any(AbortSignal)
      );
      expect(screen.getByText('Filtered Cat Tx')).toBeInTheDocument();
    });
  });

  it('reuses idempotency key on retry and rotates key after input change or success in QuickEntryModal', async () => {
    vi.mocked(api.createQuickEntry)
      .mockRejectedValueOnce(new Error('Transient network failure'))
      .mockResolvedValueOnce({} as any)
      .mockResolvedValueOnce({} as any);

    renderApp();
    await waitFor(() => {
      expect(screen.getByText('FinFlow')).toBeInTheDocument();
    });

    fireEvent.keyDown(window, { key: 'n', code: 'KeyN' });
    const amountInput = await screen.findByLabelText('Amount (k-Toman)');
    fireEvent.change(amountInput, { target: { value: '120' } });

    const submitBtn = screen.getByRole('button', { name: /Post to Double-Entry Ledger/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText('Transient network failure')).toBeInTheDocument();
    });
    const firstKey = vi.mocked(api.createQuickEntry).mock.calls[0][1]?.idempotencyKey;
    expect(firstKey).toBeTruthy();

    // Retry without changing inputs reuses exact same key
    fireEvent.click(submitBtn);
    await waitFor(() => {
      expect(api.createQuickEntry).toHaveBeenCalledTimes(2);
    });
    const retryKey = vi.mocked(api.createQuickEntry).mock.calls[1][1]?.idempotencyKey;
    expect(retryKey).toBe(firstKey);

    // After success, reopening & submitting generates a brand new key
    fireEvent.keyDown(window, { key: 'n', code: 'KeyN' });
    const amountInput2 = await screen.findByLabelText('Amount (k-Toman)');
    fireEvent.change(amountInput2, { target: { value: '120' } });
    fireEvent.click(screen.getByRole('button', { name: /Post to Double-Entry Ledger/i }));

    await waitFor(() => {
      expect(api.createQuickEntry).toHaveBeenCalledTimes(3);
    });
    const thirdKey = vi.mocked(api.createQuickEntry).mock.calls[2][1]?.idempotencyKey;
    expect(thirdKey).toBeTruthy();
    expect(thirdKey).not.toBe(firstKey);
  });

  it('clears TanStack Query cache on logout', async () => {
    const qc = createTestQueryClient();
    const clearSpy = vi.spyOn(qc, 'clear');

    renderApp(qc);
    await waitFor(() => {
      expect(screen.getByTestId('monthly-inflow-value')).toHaveTextContent('1,200 k-Toman');
    });

    const logoutBtn = screen.getAllByTitle(/Logout|Sign Out/i)[0];
    fireEvent.click(logoutBtn);

    await waitFor(() => {
      expect(clearSpy).toHaveBeenCalledTimes(1);
    });
  });

  it('supports AuthModal language toggle, show/hide password, Sign-Up validation, and legacy Sign-In passwords', async () => {
    localStorage.clear();
    useAuthStore.setState({ user: null, isAuthenticated: false, isAuthChecking: false });
    vi.mocked(api.auth.me).mockRejectedValue(new ApiError('Unauthorized', 401));
    vi.mocked(api.auth.refresh).mockRejectedValue(new ApiError('Unauthorized', 401));
    vi.mocked(api.auth.config).mockResolvedValue({ allow_public_registration: true });

    renderApp();

    expect(await screen.findByTestId('auth-trust-cues')).toBeInTheDocument();

    // Language toggle inside AuthModal switches direction to RTL and back to LTR
    const langToggle = await screen.findByTestId('auth-language-toggle');
    fireEvent.click(langToggle);
    await waitFor(() => {
      expect(document.documentElement.dir).toBe('rtl');
    });
    fireEvent.click(await screen.findByTestId('auth-language-toggle'));
    await waitFor(() => {
      expect(document.documentElement.dir).toBe('ltr');
    });

    // Sign-In must NOT enforce minLength for legacy passwords
    const signInPasswordInput = await screen.findByLabelText('Password');
    expect(signInPasswordInput).not.toHaveAttribute('minlength');

    // Show/hide password toggle works
    expect(signInPasswordInput).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByTestId('auth-toggle-password'));
    expect(signInPasswordInput).toHaveAttribute('type', 'text');
    fireEvent.click(screen.getByTestId('auth-toggle-password'));
    expect(signInPasswordInput).toHaveAttribute('type', 'password');

    // Legacy short password submits on Sign-In
    fireEvent.change(screen.getByLabelText('Email or Username'), { target: { value: 'legacy@finflow.ir' } });
    fireEvent.change(signInPasswordInput, { target: { value: '1234' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In to FinFlow' }));
    await waitFor(() => {
      expect(api.auth.login).toHaveBeenCalledWith({
        identifier: 'legacy@finflow.ir',
        password: '1234',
      });
    });

    // Reset back to unauthenticated for Sign-Up checks
    useAuthStore.setState({ user: null, isAuthenticated: false, isAuthChecking: false });
    const createAccountTab = await screen.findByRole('button', { name: 'Create Account' });
    fireEvent.click(createAccountTab);

    const signUpName = await screen.findByLabelText('Full Name');
    const signUpEmail = await screen.findByLabelText('Email Address');
    const signUpPass = await screen.findByLabelText('Password');
    const signUpConfirm = await screen.findByLabelText('Confirm Password');

    fireEvent.change(signUpName, { target: { value: 'New User' } });
    fireEvent.change(signUpPass, { target: { value: 'StrongPass123' } });
    fireEvent.change(signUpConfirm, { target: { value: 'StrongPass123' } });

    // Empty email blocked on Sign-Up before hitting api.auth.register
    fireEvent.change(signUpEmail, { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Account & Start' }));
    expect(await screen.findByTestId('auth-error-message')).toHaveTextContent(
      'Enter a valid email address'
    );
    expect(api.auth.register).not.toHaveBeenCalled();

    // Malformed email blocked on Sign-Up before hitting api.auth.register
    fireEvent.change(signUpEmail, { target: { value: 'not-an-email' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Account & Start' }));
    expect(await screen.findByTestId('auth-error-message')).toHaveTextContent(
      'Enter a valid email address'
    );
    expect(api.auth.register).not.toHaveBeenCalled();

    fireEvent.change(signUpEmail, { target: { value: 'new@finflow.ir' } });

    // < 8 characters blocked on Sign-Up
    fireEvent.change(signUpPass, { target: { value: 'short7!' } });
    fireEvent.change(signUpConfirm, { target: { value: 'short7!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Account & Start' }));
    expect(await screen.findByTestId('auth-error-message')).toHaveTextContent(
      'Password must be at least 8 characters'
    );
    expect(api.auth.register).not.toHaveBeenCalled();

    // > 72 UTF-8 bytes blocked on Sign-Up
    const longPassword = 'ا'.repeat(40); // 80 UTF-8 bytes
    fireEvent.change(signUpPass, { target: { value: longPassword } });
    fireEvent.change(signUpConfirm, { target: { value: longPassword } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Account & Start' }));
    expect(await screen.findByTestId('auth-error-message')).toHaveTextContent(
      'Password cannot exceed 72 UTF-8 bytes'
    );
    expect(api.auth.register).not.toHaveBeenCalled();

    // Mismatch blocked on Sign-Up
    fireEvent.change(signUpPass, { target: { value: 'StrongPass123' } });
    fireEvent.change(signUpConfirm, { target: { value: 'DifferentPass123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Account & Start' }));
    expect(await screen.findByTestId('auth-error-message')).toHaveTextContent(
      'Passwords do not match'
    );
    expect(api.auth.register).not.toHaveBeenCalled();

    // Restore default mocks
    vi.mocked(api.auth.me).mockResolvedValue(MOCK_USER);
    vi.mocked(api.auth.refresh).mockResolvedValue({
      access_token: 'test-jwt-token',
      token_type: 'bearer',
      user: MOCK_USER,
    });
  });

  it('shows zero-account onboarding card in OverviewView while keeping KPI testids and opens AddAccountModal', async () => {
    vi.mocked(api.getAccounts).mockResolvedValueOnce([]);

    renderApp();

    const onboardingCard = await screen.findByTestId('zero-accounts-onboarding');
    expect(onboardingCard).toBeInTheDocument();

    // Existing KPI testids remain preserved
    expect(await screen.findByTestId('liquid-net-worth-value')).toBeInTheDocument();
    expect(screen.getByTestId('monthly-inflow-value')).toBeInTheDocument();
    expect(screen.getByTestId('monthly-outflow-value')).toBeInTheDocument();
    expect(screen.getByTestId('net-debts-value')).toBeInTheDocument();

    // Onboarding CTA opens AddAccountModal
    fireEvent.click(screen.getByTestId('onboarding-add-account-btn'));
    expect(await screen.findByText('Register New Bank Card or Account')).toBeInTheDocument();
  });

  it('opens AccountSettingsModal from Navbar, updates full_name via PATCH /auth/me, and changes password via POST /auth/change-password', async () => {
    renderApp();

    const settingsBtn = await screen.findByTestId('navbar-account-settings-btn');
    fireEvent.click(settingsBtn);

    const modal = await screen.findByTestId('account-settings-modal');
    expect(modal).toBeInTheDocument();

    // Profile update
    const fullNameInput = await within(modal).findByLabelText('Full Name');
    fireEvent.change(fullNameInput, { target: { value: 'Amir Updated' } });
    fireEvent.click(within(modal).getByRole('button', { name: 'Save Profile' }));

    await waitFor(() => {
      expect(api.auth.updateProfile).toHaveBeenCalledWith({ full_name: 'Amir Updated' });
      expect(useAuthStore.getState().user?.full_name).toBe('Amir Updated');
      expect(JSON.parse(localStorage.getItem('finflow_user') || '{}').full_name).toBe(
        'Amir Updated'
      );
    });
    expect(await within(modal).findByTestId('account-profile-success')).toHaveTextContent(
      'Profile updated'
    );

    // Switch to Change Password tab
    fireEvent.click(within(modal).getByRole('tab', { name: 'Change Password' }));

    const currentPass = await within(modal).findByLabelText('Current Password');
    const newPass = await within(modal).findByLabelText('New Password');
    const confirmNewPass = await within(modal).findByLabelText('Confirm New Password');

    fireEvent.change(currentPass, { target: { value: 'oldpass' } });
    fireEvent.change(newPass, { target: { value: 'NewStrongPass99' } });
    fireEvent.change(confirmNewPass, { target: { value: 'Mismatch99' } });
    fireEvent.click(within(modal).getByRole('button', { name: 'Update Password' }));
    expect(await within(modal).findByTestId('account-password-error')).toHaveTextContent(
      'Passwords do not match'
    );
    expect(api.auth.changePassword).not.toHaveBeenCalled();

    // Submit valid password change
    fireEvent.change(confirmNewPass, { target: { value: 'NewStrongPass99' } });
    fireEvent.click(within(modal).getByRole('button', { name: 'Update Password' }));

    await waitFor(() => {
      expect(api.auth.changePassword).toHaveBeenCalledWith({
        current_password: 'oldpass',
        new_password: 'NewStrongPass99',
      });
      expect(useAuthStore.getState().isAuthenticated).toBe(true);
    });
    expect(await within(modal).findByTestId('account-password-success')).toHaveTextContent(
      'Other devices have been signed out'
    );
    expect(currentPass).toHaveValue('');
    expect(newPass).toHaveValue('');
    expect(confirmNewPass).toHaveValue('');
  });
});
