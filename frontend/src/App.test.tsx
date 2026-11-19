import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import App from './App';

vi.mock('./lib/api', () => ({
  api: {
    getAccounts: vi.fn().mockResolvedValue([]),
    getCategories: vi.fn().mockResolvedValue([]),
    getTransactions: vi.fn().mockResolvedValue([]),
    getBalanceSheet: vi.fn().mockResolvedValue(null),
    getDebts: vi.fn().mockResolvedValue([]),
    getBudgetRunway: vi.fn().mockResolvedValue(null),
    getSankey: vi.fn().mockResolvedValue(null),
    getJalaliHeatmap: vi.fn().mockResolvedValue(null),
    getCumulativeBurn: vi.fn().mockResolvedValue(null),
    getOutliers: vi.fn().mockResolvedValue([]),
    getCategoryDonut: vi.fn().mockResolvedValue(null),
    createQuickEntry: vi.fn().mockResolvedValue({}),
    deleteTransaction: vi.fn().mockResolvedValue({ success: true }),
    parseSMS: vi.fn().mockResolvedValue({}),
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
    await act(async () => {
      render(<App />);
    });
    expect(screen.getByText('FinFlow')).toBeInTheDocument();
    expect(screen.getByText('فین‌فلو')).toBeInTheDocument();
  });

  it('renders double-entry ledger balance indicator', async () => {
    await act(async () => {
      render(<App />);
    });
    expect(screen.getByText('تراز لجر دوطرفه')).toBeInTheDocument();
    expect(screen.getByText('Assets = Liabilities + Equity')).toBeInTheDocument();
  });

  it('renders Jalali year indicator', async () => {
    await act(async () => {
      render(<App />);
    });
    expect(screen.getByText('تقویم جلالی و دوره مالی')).toBeInTheDocument();
    expect(screen.getByText('۱۴۰۳')).toBeInTheDocument();
  });
});
