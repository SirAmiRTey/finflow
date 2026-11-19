import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import App from './App';

vi.mock('./lib/api', () => ({
  api: {
    getAccounts: vi.fn().mockResolvedValue([
      {
        id: 'acc-1',
        name: 'Pasargad Bank',
        account_type: 'ASSET',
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
      income_total_irr: 0,
      income_total_ktoman: 0,
      expense_total_irr: 0,
      expense_total_ktoman: 0,
      net_income_irr: 0,
      net_income_ktoman: 0,
      liquid_net_worth_irr: 10000000,
      liquid_net_worth_ktoman: 1000.0,
      is_balanced: true,
      discrepancy_irr: 0,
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
    getBudgetRunway: vi.fn().mockResolvedValue(null),
    getSankey: vi.fn().mockResolvedValue({ nodes: [], links: [] }),
    getJalaliHeatmap: vi.fn().mockResolvedValue({ jalali_year: 1403, jalali_month: 8, days_in_month: 30, daily_data: [] }),
    getCumulativeBurn: vi.fn().mockResolvedValue(null),
    getOutliers: vi.fn().mockResolvedValue([]),
    getCategoryDonut: vi.fn().mockResolvedValue({ total_irr: 0, total_ktoman: 0, total_formatted: '0 k-Toman', series: [] }),
    createQuickEntry: vi.fn().mockResolvedValue({}),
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
    verifyLedger: vi.fn().mockResolvedValue({ is_valid: true, total_transactions_verified: 0, message: 'OK' }),
    createDebt: vi.fn().mockResolvedValue({ id: 'debt-1', contact_name: 'Amirali' }),
    topupDebt: vi.fn().mockResolvedValue({ id: 'debt-1', total_amount_ktoman: 1500 }),
    settleDebt: vi.fn().mockResolvedValue({}),
    createAccount: vi.fn().mockResolvedValue({}),
    createCategory: vi.fn().mockResolvedValue({ id: 'cat-2', name: 'Software', slug: 'software', type: 'EXPENSE' }),
  },
}));

describe('FinFlow App Component (Bilingual & Electric Indigo)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('renders FinFlow title and English interface by default', async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('FinFlow')).toBeInTheDocument();
      expect(screen.getByText('Executive Overview')).toBeInTheDocument();
      expect(screen.getByText('Liquid Net Worth')).toBeInTheDocument();
      expect(document.documentElement.dir).toBe('ltr');
    });
  });

  it('toggles language seamlessly between English and Persian', async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('فارسی')).toBeInTheDocument();
    });

    // Click language switcher to switch to Persian
    const switchBtn = screen.getByText('فارسی');
    fireEvent.click(switchBtn);

    await waitFor(() => {
      expect(document.documentElement.dir).toBe('rtl');
      expect(screen.getByText('پیش‌خوان و تراز کلی')).toBeInTheDocument();
      expect(screen.getByText('کل ثروت نقد (Net Worth)')).toBeInTheDocument();
      expect(screen.getByText('English')).toBeInTheDocument();
    });

    // Click to switch back to English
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

    // Press N key
    fireEvent.keyDown(window, { key: 'n', code: 'KeyN' });

    await waitFor(() => {
      expect(screen.getByText('Sub-3s Fast Transaction Entry')).toBeInTheDocument();
    });

    // Press Escape key
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });

    await waitFor(() => {
      expect(screen.queryByText('Sub-3s Fast Transaction Entry')).not.toBeInTheDocument();
    });
  });

  it('opens AddCategoryModal and renders visual icon picker', async () => {
    render(<App />);

    // Click Add Category button
    const addCatBtn = screen.getAllByTitle('Create Custom Category')[0];
    fireEvent.click(addCatBtn);

    await waitFor(() => {
      expect(screen.getByText('Create Custom Category')).toBeInTheDocument();
      expect(screen.getByText('Category Name (English):')).toBeInTheDocument();
      expect(screen.getByText('Select Visual Icon:')).toBeInTheDocument();
      expect(screen.getByText('Color Accent Token:')).toBeInTheDocument();
    });
  });

  it('navigates to Debts tab, displays debt with origin badge, and opens Top-Up modal', async () => {
    render(<App />);

    // Switch to Debts tab
    const debtsTab = screen.getByText(/Debts & Loans Ledger/i);
    fireEvent.click(debtsTab);

    await waitFor(() => {
      expect(screen.getByText('Amirali')).toBeInTheDocument();
      expect(screen.getByText('Direct Outflow')).toBeInTheDocument();
    });

    // Click Top-Up button
    const topupBtn = screen.getByTitle('Top-Up Loan / Debt Balance');
    fireEvent.click(topupBtn);

    await waitFor(() => {
      expect(screen.getByText('Top-Up Debt with Amirali')).toBeInTheDocument();
      expect(screen.getByText('Additional Amount (k-Toman):')).toBeInTheDocument();
    });
  });

  it('opens AddDebtModal with dual receivable origin toggles', async () => {
    render(<App />);

    // Switch to Debts tab
    const debtsTab = screen.getByText(/Debts & Loans Ledger/i);
    fireEvent.click(debtsTab);

    await waitFor(() => {
      expect(screen.getByText('New Debt / Loan')).toBeInTheDocument();
    });

    // Click Create Debt button
    const addDebtBtn = screen.getByText('New Debt / Loan');
    fireEvent.click(addDebtBtn);

    await waitFor(() => {
      expect(screen.getByText('Create New Debt or Loan')).toBeInTheDocument();
      expect(screen.getByText('Direct Outflow / Reimbursable')).toBeInTheDocument();
      expect(screen.getByText('Service Rendered / Income Accrual')).toBeInTheDocument();
    });
  });
});
