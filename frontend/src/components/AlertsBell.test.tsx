import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AlertsBell, formatAlertCopy } from './AlertsBell';
import { AlertItemDTO } from '../lib/api';

const sampleAlerts: AlertItemDTO[] = [
  {
    alert_key: 'budget:11111111-1111-1111-1111-111111111111:1405-10:exceeded',
    type: 'BUDGET_EXCEEDED',
    severity: 'CRITICAL',
    state: 'UNREAD',
    target_tab: 'budgets',
    entity_id: '11111111-1111-1111-1111-111111111111',
    title: 'تجاوز از بودجه خوراک',
    message: 'مصرف این ماه (۶,۰۰۰ ک.ت) به ۱۲۰٪ از بودجه (۵,۰۰۰ ک.ت) رسیده است.',
    amount_irr: 60000000,
    amount_ktoman: 6000,
    metadata: {
      category_id: '11111111-1111-1111-1111-111111111111',
      category_name: 'Food',
      budget_ktoman: 5000,
      spent_ktoman: 6000,
      percentage: 120,
    },
  },
  {
    alert_key: 'debt:22222222-2222-2222-2222-222222222222:2026-12-20:overdue',
    type: 'DEBT_OVERDUE',
    severity: 'CRITICAL',
    state: 'UNREAD',
    target_tab: 'debts',
    entity_id: '22222222-2222-2222-2222-222222222222',
    title: 'سررسید گذشته بدهی به علی',
    message: '۹ روز از سررسید گذشته؛ مبلغ باقی‌مانده ۲,۰۰۰ ک.ت.',
    amount_irr: 20000000,
    amount_ktoman: 2000,
    metadata: {
      debt_type: 'PAYABLE',
      contact_name: 'Ali',
      days_until_due: -9,
      remaining_amount_irr: 20000000,
    },
  },
  {
    alert_key: 'outlier:33333333-3333-3333-3333-333333333333',
    type: 'OUTLIER',
    severity: 'WARNING',
    state: 'READ',
    target_tab: 'analytics',
    entity_id: '33333333-3333-3333-3333-333333333333',
    title: 'هزینه غیرعادی: خرید لپ‌تاپ',
    message: 'مبلغ ۳۰,۰۰۰ ک.ت (۴ برابر میانه، ۳۵٪ هزینه ماه) در دسته فناوری.',
    amount_irr: 300000000,
    amount_ktoman: 30000,
    metadata: {
      category: 'فناوری',
      category_slug: 'tech-gear',
      anomaly_multiplier: 4,
      percentage_of_total: 35,
    },
  },
];

describe('AlertsBell', () => {
  it('renders unread badge count and caps display at 99+', () => {
    const { rerender } = render(
      <AlertsBell
        lang="en"
        alerts={sampleAlerts}
        unreadCount={2}
        pendingKeys={new Set()}
        onMarkRead={vi.fn()}
        onDismiss={vi.fn()}
        onMarkAllRead={vi.fn()}
        onNavigateTab={vi.fn()}
      />
    );

    expect(screen.getByTestId('alerts-unread-badge')).toHaveTextContent('2');

    rerender(
      <AlertsBell
        lang="en"
        alerts={sampleAlerts}
        unreadCount={120}
        pendingKeys={new Set()}
        onMarkRead={vi.fn()}
        onDismiss={vi.fn()}
        onMarkAllRead={vi.fn()}
        onNavigateTab={vi.fn()}
      />
    );

    expect(screen.getByTestId('alerts-unread-badge')).toHaveTextContent('99+');
  });

  it('opens popover, closes on Escape, and closes on outside click', () => {
    render(
      <div>
        <div data-testid="outside-area">Outside</div>
        <AlertsBell
          lang="en"
          alerts={sampleAlerts}
          unreadCount={2}
          pendingKeys={new Set()}
          onMarkRead={vi.fn()}
          onDismiss={vi.fn()}
          onMarkAllRead={vi.fn()}
          onNavigateTab={vi.fn()}
        />
      </div>
    );

    const bell = screen.getByTestId('alerts-bell-button');
    fireEvent.click(bell);
    expect(screen.getByTestId('alerts-popover')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('alerts-popover')).not.toBeInTheDocument();

    fireEvent.click(bell);
    expect(screen.getByTestId('alerts-popover')).toBeInTheDocument();

    fireEvent.mouseDown(screen.getByTestId('outside-area'));
    expect(screen.queryByTestId('alerts-popover')).not.toBeInTheDocument();
  });

  it('renders empty state when there are no alerts', () => {
    render(
      <AlertsBell
        lang="en"
        alerts={[]}
        unreadCount={0}
        pendingKeys={new Set()}
        onMarkRead={vi.fn()}
        onDismiss={vi.fn()}
        onMarkAllRead={vi.fn()}
        onNavigateTab={vi.fn()}
      />
    );

    expect(screen.queryByTestId('alerts-unread-badge')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('alerts-bell-button'));
    expect(screen.getByTestId('alerts-empty-state')).toBeInTheDocument();
    expect(screen.getByTestId('alerts-mark-all-read')).toBeDisabled();
  });

  it('renders English templates without leaking Persian text when lang is en', () => {
    render(
      <AlertsBell
        lang="en"
        alerts={sampleAlerts}
        unreadCount={2}
        pendingKeys={new Set()}
        onMarkRead={vi.fn()}
        onDismiss={vi.fn()}
        onMarkAllRead={vi.fn()}
        onNavigateTab={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTestId('alerts-bell-button'));
    const popoverText = screen.getByTestId('alerts-popover').textContent ?? '';
    expect(popoverText).toContain('Budget exceeded: Food');
    expect(popoverText).toContain('Overdue payable: Ali');
    expect(popoverText).toContain('Unusual expense in Tech Gear');
    expect(popoverText).not.toMatch(/[\u0600-\u06FF]/);
  });

  it('uses backend Persian title and message when lang is fa', () => {
    render(
      <AlertsBell
        lang="fa"
        alerts={sampleAlerts}
        unreadCount={2}
        pendingKeys={new Set()}
        onMarkRead={vi.fn()}
        onDismiss={vi.fn()}
        onMarkAllRead={vi.fn()}
        onNavigateTab={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTestId('alerts-bell-button'));
    expect(screen.getByText('تجاوز از بودجه خوراک')).toBeInTheDocument();
    expect(screen.getByText('سررسید گذشته بدهی به علی')).toBeInTheDocument();
    expect(screen.getByTestId('alerts-unread-badge')).toHaveTextContent('۲');
  });

  it('fires markRead, dismiss, markAllRead, and navigates to target_tab on item click', () => {
    const onMarkRead = vi.fn();
    const onDismiss = vi.fn();
    const onMarkAllRead = vi.fn();
    const onNavigateTab = vi.fn();

    render(
      <AlertsBell
        lang="en"
        alerts={sampleAlerts}
        unreadCount={2}
        pendingKeys={new Set([sampleAlerts[1].alert_key])}
        onMarkRead={onMarkRead}
        onDismiss={onDismiss}
        onMarkAllRead={onMarkAllRead}
        onNavigateTab={onNavigateTab}
      />
    );

    fireEvent.click(screen.getByTestId('alerts-bell-button'));

    fireEvent.click(screen.getByTestId(`alert-mark-read-${sampleAlerts[0].alert_key}`));
    expect(onMarkRead).toHaveBeenCalledWith(sampleAlerts[0].alert_key);

    fireEvent.click(screen.getByTestId(`alert-dismiss-${sampleAlerts[0].alert_key}`));
    expect(onDismiss).toHaveBeenCalledWith(sampleAlerts[0].alert_key);

    // Pending item actions are disabled to avoid double-submit races
    expect(screen.getByTestId(`alert-mark-read-${sampleAlerts[1].alert_key}`)).toBeDisabled();
    expect(screen.getByTestId(`alert-dismiss-${sampleAlerts[1].alert_key}`)).toBeDisabled();
    // Mark all read is also disabled while any per-item mutation is in flight
    expect(screen.getByTestId('alerts-mark-all-read')).toBeDisabled();

    fireEvent.click(screen.getByText('Budget exceeded: Food'));
    expect(onNavigateTab).toHaveBeenCalledWith('budgets');
    expect(screen.queryByTestId('alerts-popover')).not.toBeInTheDocument();
  });

  it('fires markAllRead when no per-item mutations are pending', () => {
    const onMarkAllRead = vi.fn();

    render(
      <AlertsBell
        lang="en"
        alerts={sampleAlerts}
        unreadCount={2}
        pendingKeys={new Set()}
        onMarkRead={vi.fn()}
        onDismiss={vi.fn()}
        onMarkAllRead={onMarkAllRead}
        onNavigateTab={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTestId('alerts-bell-button'));
    fireEvent.click(screen.getByTestId('alerts-mark-all-read'));
    expect(onMarkAllRead).toHaveBeenCalledTimes(1);
  });

  it('formats all 5 alert types cleanly via formatAlertCopy helper', () => {
    const warningAlert: AlertItemDTO = {
      ...sampleAlerts[0],
      type: 'BUDGET_WARNING',
      severity: 'WARNING',
      metadata: { category_name: 'Groceries', spent_ktoman: 4200, budget_ktoman: 5000, percentage: 84 },
    };
    const dueSoonToday: AlertItemDTO = {
      ...sampleAlerts[1],
      type: 'DEBT_DUE_SOON',
      severity: 'WARNING',
      metadata: { debt_type: 'RECEIVABLE', contact_name: 'Sara', days_until_due: 0, remaining_amount_irr: 15000000 },
      amount_ktoman: 1500,
    };

    expect(formatAlertCopy(warningAlert, 'en').title).toBe('Budget warning: Groceries');
    expect(formatAlertCopy(warningAlert, 'en').message).toContain('84%');
    expect(formatAlertCopy(dueSoonToday, 'en').title).toBe('Due soon receivable: Sara');
    expect(formatAlertCopy(dueSoonToday, 'en').message).toContain('Due today');
  });
});
