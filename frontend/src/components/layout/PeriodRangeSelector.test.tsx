import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PeriodRangeSelector } from './PeriodRangeSelector';

describe('PeriodRangeSelector', () => {
  it('renders 5 range options and steps Jalali month across year boundaries', () => {
    const onChangeRange = vi.fn();
    const onChangeYear = vi.fn();
    const onChangeMonth = vi.fn();

    render(
      <PeriodRangeSelector
        range="month"
        onChangeRange={onChangeRange}
        selectedYear={1405}
        selectedMonth={1}
        onChangeYear={onChangeYear}
        onChangeMonth={onChangeMonth}
        lang="en"
      />
    );

    expect(screen.getByText('7D')).toBeInTheDocument();
    expect(screen.getByText('30D')).toBeInTheDocument();
    expect(screen.getByText('Month')).toBeInTheDocument();
    expect(screen.getByText('1Y')).toBeInTheDocument();
    expect(screen.getByText('All')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Previous month'));
    expect(onChangeYear).toHaveBeenCalledWith(1404);
    expect(onChangeMonth).toHaveBeenCalledWith(12);

    fireEvent.click(screen.getByText('30D'));
    expect(onChangeRange).toHaveBeenCalledWith('30d');
  });

  it('steps forward across 1405/12 -> 1406/01 and renders Persian labels in RTL', () => {
    const onChangeRange = vi.fn();
    const onChangeYear = vi.fn();
    const onChangeMonth = vi.fn();

    render(
      <PeriodRangeSelector
        range="month"
        onChangeRange={onChangeRange}
        selectedYear={1405}
        selectedMonth={12}
        onChangeYear={onChangeYear}
        onChangeMonth={onChangeMonth}
        lang="fa"
      />
    );

    expect(screen.getByText('۷ روز')).toBeInTheDocument();
    expect(screen.getByText('ماهانه')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('ماه بعد'));
    expect(onChangeYear).toHaveBeenCalledWith(1406);
    expect(onChangeMonth).toHaveBeenCalledWith(1);
  });

  it('hides month/year stepper when range is not month', () => {
    render(
      <PeriodRangeSelector
        range="all"
        onChangeRange={vi.fn()}
        selectedYear={1405}
        selectedMonth={1}
        onChangeYear={vi.fn()}
        onChangeMonth={vi.fn()}
        lang="en"
      />
    );

    expect(screen.queryByTestId('jalali-year-select')).not.toBeInTheDocument();
  });
});
