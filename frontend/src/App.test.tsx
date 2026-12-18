import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import App from './App';
import { api } from './lib/api';
import { useAuthStore } from './store/useAuthStore';
import { getCurrentJalali, getTehranJalaliOffset } from './lib/jalali';

vi.mock('echarts-for-react', () => ({
  default: ({ option, onEvents }: { option?: any; onEvents?: Record<string, (p: any) => void> }) => {
    const firstSeries = option?.series?.[0];
    const items = Array.isArray(firstSeries?.data) ? firstSeries.data : [];
    return (
      <div data-testid="mock-echarts">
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

vi.mock('./lib/api', () => {
  class ApiError extends Error {
    status: number;
    detail?: unknown;
    constructor(message: string, status: number, detail?: unknown) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
      this.detail = detail;
    }
  }

  return {
    ApiError,
    api: {
      auth: {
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
  localStorage.setItem('finflow_token', 'test-jwt-token');
  localStorage.setItem('finflow_user', JSON.stringify(MOCK_USER));
  useAuthStore.setState({
    token: 'test-jwt-token',
    user: MOCK_USER,
    isAuthenticated: true,
    isAuthChecking: false,
  });
}

describe('FinFlow App Component (Bilingual, Auth-Gated & Modular)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(api.getTransactions).mockResolvedValue([]);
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
    useAuthStore.setState({
      token: null,
      user: null,
      isAuthenticated: false,
      isAuthChecking: false,
    });

    render(<App />);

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

  it('renders FinFlow title, English interface, and monthly KPIs from /analytics/overview', async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('FinFlow')).toBeInTheDocument();
      expect(screen.getByText('Executive Overview')).toBeInTheDocument();
      expect(screen.getAllByText('Liquid Net Worth').length).toBeGreaterThan(0);
      expect(document.documentElement.dir).toBe('ltr');
      // Uses /analytics/overview (1,200 / 350) instead of all-time balanceSheet (9,900 / 4,400)
      expect(screen.getByTestId('monthly-inflow-value')).toHaveTextContent('1,200 k-Toman');
      expect(screen.getByTestId('monthly-outflow-value')).toHaveTextContent('350 k-Toman');
    });
  });

  it('includes dynamic Jalali year 1405 and current year in year selector', async () => {
    render(<App />);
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
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('فارسی')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('فارسی'));

    await waitFor(() => {
      expect(document.documentElement.dir).toBe('rtl');
      expect(screen.getByText('پیش‌خوان و تراز کلی')).toBeInTheDocument();
      expect(screen.getByText('کل ثروت نقد (Net Worth)')).toBeInTheDocument();
      expect(screen.getByText('English')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('English'));

    await waitFor(() => {
      expect(document.documentElement.dir).toBe('ltr');
      expect(screen.getByText('Executive Overview')).toBeInTheDocument();
    });
  });

  it('renders double-entry ledger invariant indicator', async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('Double-Entry Invariant')).toBeInTheDocument();
      expect(screen.getByText('Assets = Liabilities + Equity')).toBeInTheDocument();
    });
  });

  it('opens QuickEntryModal on pressing N keyboard shortcut and closes on Escape', async () => {
    render(<App />);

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
    render(<App />);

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

    render(<App />);

    const ledgerTab = screen.getByText(/Double-Entry Journal/i);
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
    const descInput = screen.getByDisplayValue('Hyperstar Groceries');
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
    render(<App />);

    const budgetsTab = screen.getByText(/Runway & Budgets/i);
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

    render(<App />);

    const analyticsTab = screen.getByText(/Visual Intelligence/i);
    fireEvent.click(analyticsTab);

    await waitFor(() => {
      expect(screen.getByTestId('donut-slice-cat-1')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('donut-slice-cat-1'));

    await waitFor(() => {
      expect(api.getCategoryDrill).toHaveBeenCalledWith(
        'cat-1',
        expect.any(Number),
        expect.any(Number)
      );
      expect(screen.getByText('Category Breakdown')).toBeInTheDocument();
    });
  });

  it('navigates to Debts tab, displays debt with origin badge, and opens Top-Up modal', async () => {
    render(<App />);

    const debtsTab = screen.getByText(/Debts & Loans Ledger/i);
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
    render(<App />);

    const debtsTab = screen.getByText(/Debts & Loans Ledger/i);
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
    render(<App />);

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
        })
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

    render(<App />);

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
});
