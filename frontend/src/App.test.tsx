import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import App from './App';

vi.mock('./lib/api', () => ({
  api: {
    getAccounts: vi.fn().mockResolvedValue([
      {
        id: 'acc-1',
        name: 'بانک پاسارگاد',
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
        name: 'خوراکی و سوپرمارکت',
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
    getDebts: vi.fn().mockResolvedValue([]),
    getBudgetRunway: vi.fn().mockResolvedValue(null),
    getSankey: vi.fn().mockResolvedValue({ nodes: [], links: [] }),
    getJalaliHeatmap: vi.fn().mockResolvedValue({ jalali_year: 1403, jalali_month: 8, days_in_month: 30, daily_data: [] }),
    getCumulativeBurn: vi.fn().mockResolvedValue(null),
    getOutliers: vi.fn().mockResolvedValue([]),
    getCategoryDonut: vi.fn().mockResolvedValue({ total_irr: 0, total_ktoman: 0, total_formatted: '۰ ک.ت', series: [] }),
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
    createDebt: vi.fn().mockResolvedValue({}),
    settleDebt: vi.fn().mockResolvedValue({}),
    createAccount: vi.fn().mockResolvedValue({}),
  },
}));

describe('FinFlow App Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders FinFlow title and main dashboard shell', async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('FinFlow')).toBeInTheDocument();
      expect(screen.getByText('فین‌فلو')).toBeInTheDocument();
    });
  });

  it('renders double-entry ledger balance indicator', async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('تراز لجر دوطرفه')).toBeInTheDocument();
      expect(screen.getByText('Assets = Liabilities + Equity')).toBeInTheDocument();
    });
  });

  it('renders Jalali year indicator', async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('تقویم جلالی و دوره مالی')).toBeInTheDocument();
      expect(screen.getByText('۱۴۰۳')).toBeInTheDocument();
    });
  });

  it('opens QuickEntryModal on pressing N keyboard shortcut and closes on Escape', async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('FinFlow')).toBeInTheDocument();
    });

    // Press 'n' to open modal
    fireEvent.keyDown(window, { key: 'n', code: 'KeyN' });
    await waitFor(() => {
      expect(screen.getByText('ثبت تراکنش سریع')).toBeInTheDocument();
    });

    // Press Escape to dismiss modal
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByText('ثبت تراکنش سریع')).not.toBeInTheDocument();
    });
  });
});
