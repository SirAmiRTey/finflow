import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from './App';

describe('FinFlow App Component', () => {
  it('renders FinFlow title and main dashboard shell', () => {
    render(<App />);
    expect(screen.getByText('FinFlow')).toBeInTheDocument();
    expect(screen.getByText('فین‌فلو')).toBeInTheDocument();
  });

  it('renders double-entry ledger balance indicator', () => {
    render(<App />);
    expect(screen.getByText('تراز لجر دوطرفه')).toBeInTheDocument();
    expect(screen.getByText('Assets = Liabilities + Equity')).toBeInTheDocument();
  });

  it('renders Jalali year indicator', () => {
    render(<App />);
    expect(screen.getByText('تقویم جلالی و دوره مالی')).toBeInTheDocument();
    expect(screen.getByText('۱۴۰۳')).toBeInTheDocument();
  });
});
