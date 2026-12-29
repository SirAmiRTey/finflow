import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  Info,
  X,
} from 'lucide-react';
import { AlertItemDTO, AlertSeverity, AlertTargetTab } from '../lib/api';
import { formatDigits, formatKToman, rialsToKToman } from '../lib/currency';
import { Language, translations } from '../lib/i18n';

export interface AlertsBellProps {
  lang: Language;
  alerts: AlertItemDTO[];
  unreadCount: number;
  pendingKeys: ReadonlySet<string>;
  isMarkingAll?: boolean;
  onMarkRead: (alertKey: string) => void;
  onDismiss: (alertKey: string) => void;
  onMarkAllRead: () => void;
  onNavigateTab: (tab: AlertTargetTab) => void;
  compact?: boolean;
}

const PERSIAN_SCRIPT_RE = /[\u0600-\u06FF]/;

function interpolate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    key in vars ? String(vars[key]) : ''
  );
}

function toNumeric(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function formatSlugLabel(slug: string): string {
  return slug
    .replace(/[_-]+/g, ' ')
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function formatAlertCopy(
  alert: AlertItemDTO,
  lang: Language
): { title: string; message: string } {
  if (lang === 'fa') {
    return { title: alert.title, message: alert.message };
  }

  const t = translations.en;
  const meta = alert.metadata || {};

  switch (alert.type) {
    case 'BUDGET_EXCEEDED':
    case 'BUDGET_WARNING': {
      const category = String(meta.category_name || 'Category');
      const spentKToman =
        meta.spent_ktoman !== undefined
          ? toNumeric(meta.spent_ktoman)
          : toNumeric(alert.amount_ktoman);
      const budgetKToman =
        meta.budget_ktoman !== undefined
          ? toNumeric(meta.budget_ktoman)
          : rialsToKToman(toNumeric(meta.budget_irr));
      const pct = toNumeric(meta.percentage);
      const pctDisplay = Number.isInteger(pct) ? String(pct) : pct.toFixed(1);
      const titleTpl =
        alert.type === 'BUDGET_EXCEEDED'
          ? t.alertBudgetExceededTitle
          : t.alertBudgetWarningTitle;
      const msgTpl =
        alert.type === 'BUDGET_EXCEEDED'
          ? t.alertBudgetExceededMsg
          : t.alertBudgetWarningMsg;

      return {
        title: interpolate(titleTpl, { category }),
        message: interpolate(msgTpl, {
          spent: formatKToman(spentKToman, false, true, 'en'),
          budget: formatKToman(budgetKToman, false, true, 'en'),
          pct: pctDisplay,
        }),
      };
    }

    case 'DEBT_OVERDUE':
    case 'DEBT_DUE_SOON': {
      const isPayable = String(meta.debt_type || '').toUpperCase() === 'PAYABLE';
      const noun = isPayable ? t.alertDebtPayableNoun : t.alertDebtReceivableNoun;
      const contact = String(meta.contact_name || 'Contact');
      const daysUntilDue = toNumeric(meta.days_until_due);
      const amountKToman =
        alert.amount_ktoman !== null && alert.amount_ktoman !== undefined
          ? toNumeric(alert.amount_ktoman)
          : rialsToKToman(toNumeric(meta.remaining_amount_irr ?? alert.amount_irr));
      const amountText = formatKToman(amountKToman, false, true, 'en');

      if (alert.type === 'DEBT_OVERDUE') {
        return {
          title: interpolate(t.alertDebtOverdueTitle, { noun, contact }),
          message: interpolate(t.alertDebtOverdueMsg, {
            days: Math.abs(daysUntilDue),
            amount: amountText,
          }),
        };
      }

      const msg =
        daysUntilDue === 0
          ? interpolate(t.alertDebtDueSoonTodayMsg, { amount: amountText })
          : interpolate(t.alertDebtDueSoonMsg, { days: daysUntilDue, amount: amountText });

      return {
        title: interpolate(t.alertDebtDueSoonTitle, { noun, contact }),
        message: msg,
      };
    }

    case 'OUTLIER': {
      const rawCategory = String(meta.category || '').trim();
      const rawSlug = String(meta.category_slug || '').trim();
      const category =
        rawCategory && !PERSIAN_SCRIPT_RE.test(rawCategory)
          ? rawCategory
          : rawSlug
            ? formatSlugLabel(rawSlug)
            : t.alertOutlierFallbackCategory;
      const amountKToman =
        alert.amount_ktoman !== null && alert.amount_ktoman !== undefined
          ? toNumeric(alert.amount_ktoman)
          : rialsToKToman(toNumeric(alert.amount_irr));
      const multiplier = toNumeric(meta.anomaly_multiplier);
      const pct = toNumeric(meta.percentage_of_total);

      return {
        title: interpolate(t.alertOutlierTitle, { category }),
        message: interpolate(t.alertOutlierMsg, {
          amount: formatKToman(amountKToman, false, true, 'en'),
          multiplier,
          pct,
        }),
      };
    }

    default:
      return {
        title: PERSIAN_SCRIPT_RE.test(alert.title) ? t.alertsTitle : alert.title,
        message: PERSIAN_SCRIPT_RE.test(alert.message) ? '' : alert.message,
      };
  }
}

function getSeverityStyles(severity: AlertSeverity): {
  iconWrap: string;
  Icon: typeof AlertOctagon;
  dot: string;
} {
  switch (severity) {
    case 'CRITICAL':
      return {
        iconWrap: 'bg-expense-subtle border-expense-border text-expense-text',
        Icon: AlertOctagon,
        dot: 'bg-expense-solid',
      };
    case 'WARNING':
      return {
        iconWrap: 'bg-warning-subtle border-warning-border text-warning-text',
        Icon: AlertTriangle,
        dot: 'bg-warning-solid',
      };
    case 'INFO':
    default:
      return {
        iconWrap: 'bg-accent-subtle border-accent-border text-accent-text',
        Icon: Info,
        dot: 'bg-accent-solid',
      };
  }
}

export const AlertsBell: React.FC<AlertsBellProps> = ({
  lang,
  alerts,
  unreadCount,
  pendingKeys,
  isMarkingAll = false,
  onMarkRead,
  onDismiss,
  onMarkAllRead,
  onNavigateTab,
  compact = false,
}) => {
  const t = translations[lang];
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const badgeText =
    unreadCount > 99
      ? lang === 'fa'
        ? `${formatDigits(99, 'fa')}+`
        : '99+'
      : formatDigits(unreadCount, lang);

  const ariaLabel =
    unreadCount > 0
      ? `${t.alertsBellLabel} (${interpolate(t.alertsUnreadBadgeLabel, {
          count: formatDigits(unreadCount, lang),
        })})`
      : t.alertsBellLabel;

  const handleItemNavigate = (tab: AlertTargetTab) => {
    setIsOpen(false);
    onNavigateTab(tab);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={isOpen ? panelId : undefined}
        aria-label={ariaLabel}
        title={t.alertsTitle}
        data-testid="alerts-bell-button"
        className={`relative rounded-lg bg-elevated hover:bg-hover border border-default hover:border-strong text-muted hover:text-primary cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
          compact ? 'p-2' : 'p-2'
        } ${isOpen ? 'border-accent-border text-primary bg-hover' : ''}`}
      >
        <Bell className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        {unreadCount > 0 && (
          <span
            data-testid="alerts-unread-badge"
            className="absolute -top-1.5 -end-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-expense-solid text-white text-[10px] font-bold leading-none flex items-center justify-center border border-surface tabular-nums shadow-sm"
          >
            {badgeText}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          id={panelId}
          role="dialog"
          aria-label={t.alertsTitle}
          data-testid="alerts-popover"
          className="fixed inset-x-3 top-16 sm:inset-x-auto sm:top-full sm:absolute sm:end-0 sm:mt-2 sm:w-[380px] z-50 rounded-xl bg-surface border border-default shadow-xl overflow-hidden transition-colors"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-elevated border-b border-separator">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-sm font-bold text-primary truncate">{t.alertsTitle}</h2>
              {unreadCount > 0 && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-expense-subtle border border-expense-border text-expense-text font-semibold tabular-nums shrink-0">
                  {interpolate(t.alertsUnreadCount, { count: formatDigits(unreadCount, lang) })}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onMarkAllRead}
                disabled={unreadCount === 0 || isMarkingAll || pendingKeys.size > 0}
                data-testid="alerts-mark-all-read"
                className="px-2 py-1 rounded-lg text-[11px] font-semibold text-accent-text hover:bg-hover disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>{t.alertsMarkAllRead}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  triggerRef.current?.focus();
                }}
                aria-label={t.alertsClose}
                className="p-1 rounded-lg text-muted hover:text-primary hover:bg-hover cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Body */}
          {alerts.length === 0 ? (
            <div
              data-testid="alerts-empty-state"
              className="px-5 py-9 flex flex-col items-center justify-center text-center gap-2"
            >
              <div className="w-9 h-9 rounded-full bg-accent-subtle border border-accent-border text-accent-text flex items-center justify-center">
                <Bell className="w-4 h-4" />
              </div>
              <p className="text-sm font-semibold text-primary">{t.alertsEmptyTitle}</p>
              <p className="text-xs text-muted max-w-[260px] leading-relaxed">
                {t.alertsEmptyDesc}
              </p>
            </div>
          ) : (
            <ul
              data-testid="alerts-list"
              className="max-h-[min(68vh,420px)] overflow-y-auto divide-y divide-separator"
            >
              {alerts.map((alert) => {
                const { title, message } = formatAlertCopy(alert, lang);
                const { iconWrap, Icon, dot } = getSeverityStyles(alert.severity);
                const isUnread = alert.state === 'UNREAD';
                const isPending = pendingKeys.has(alert.alert_key) || isMarkingAll;

                return (
                  <li
                    key={alert.alert_key}
                    data-testid={`alert-item-${alert.alert_key}`}
                    className={`group flex items-start gap-2.5 px-3.5 py-3 transition-colors ${
                      isUnread
                        ? 'bg-elevated/45 hover:bg-hover/70'
                        : 'bg-surface opacity-75 hover:opacity-100 hover:bg-hover/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleItemNavigate(alert.target_tab)}
                      className="flex items-start gap-2.5 flex-1 min-w-0 text-start cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg"
                    >
                      <span
                        className={`mt-0.5 w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${iconWrap}`}
                        aria-hidden="true"
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </span>

                      <span className="flex-1 min-w-0 space-y-1">
                        <span className="flex items-center gap-1.5 min-w-0">
                          {isUnread && (
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${dot}`}
                              aria-hidden="true"
                            />
                          )}
                          <span
                            className={`text-xs truncate ${
                              isUnread ? 'font-bold text-primary' : 'font-medium text-secondary'
                            }`}
                          >
                            {title}
                          </span>
                        </span>
                        {message && (
                          <span className="block text-[11px] leading-relaxed text-muted break-words">
                            {message}
                          </span>
                        )}
                      </span>
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0 pt-0.5">
                      {isUnread && (
                        <button
                          type="button"
                          onClick={() => onMarkRead(alert.alert_key)}
                          disabled={isPending}
                          title={t.alertsMarkRead}
                          aria-label={`${t.alertsMarkRead}: ${title}`}
                          data-testid={`alert-mark-read-${alert.alert_key}`}
                          className="p-1.5 rounded-lg text-muted hover:text-accent-text hover:bg-accent-subtle disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDismiss(alert.alert_key)}
                        disabled={isPending}
                        title={t.alertsDismiss}
                        aria-label={`${t.alertsDismiss}: ${title}`}
                        data-testid={`alert-dismiss-${alert.alert_key}`}
                        className="p-1.5 rounded-lg text-muted hover:text-expense-text hover:bg-expense-subtle disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
