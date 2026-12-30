import React, { useState, useEffect } from 'react';
import {
  Wallet,
  HandCoins,
  Plus,
  ListFilter,
  MoreHorizontal,
  BarChart3,
  CreditCard,
  Flame,
  X,
} from 'lucide-react';
import { formatDigits } from '../../lib/currency';
import { Language, translations } from '../../lib/i18n';

export type MobileNavTab =
  | 'overview'
  | 'debts'
  | 'transactions'
  | 'analytics'
  | 'accounts'
  | 'budgets';

export interface MobileBottomNavProps {
  activeTab: MobileNavTab;
  onSelectTab: (tab: MobileNavTab) => void;
  onOpenQuickEntry: () => void;
  lang: Language;
  accountsCount?: number;
}

const MORE_TABS: ReadonlySet<MobileNavTab> = new Set(['analytics', 'accounts', 'budgets']);

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectTab,
  onOpenQuickEntry,
  lang,
  accountsCount,
}) => {
  const t = translations[lang];
  const [isMoreOpen, setIsMoreOpen] = useState<boolean>(false);

  const isMoreActive = MORE_TABS.has(activeTab);

  useEffect(() => {
    if (!isMoreOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMoreOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMoreOpen]);

  const handleSelectMainTab = (tab: MobileNavTab) => {
    setIsMoreOpen(false);
    onSelectTab(tab);
  };

  return (
    <>
      {/* More Bottom Sheet & Backdrop */}
      {isMoreOpen && (
        <>
          <div
            data-testid="mobile-more-backdrop"
            aria-hidden="true"
            onClick={() => setIsMoreOpen(false)}
            className="md:hidden fixed inset-0 z-40 bg-black/60 backdrop-blur-sm animate-fade-in"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.navMore}
            data-testid="mobile-more-sheet"
            dir={lang === 'fa' ? 'rtl' : 'ltr'}
            className="md:hidden fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-50 bg-surface border border-default rounded-2xl shadow-xl p-2 space-y-1 animate-slide-up"
          >
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-separator mb-1">
              <span className="text-xs font-semibold text-muted">{t.navMore}</span>
              <button
                type="button"
                onClick={() => setIsMoreOpen(false)}
                aria-label={t.drillClose}
                className="p-1.5 rounded-lg text-muted hover:text-primary hover:bg-hover transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleSelectMainTab('analytics')}
              aria-current={activeTab === 'analytics' ? 'page' : undefined}
              className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                activeTab === 'analytics'
                  ? 'bg-accent-subtle text-accent-text border border-accent-border'
                  : 'text-primary hover:bg-hover/70 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <BarChart3 className="w-4 h-4" />
                <span>{t.tabAnalytics}</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectMainTab('accounts')}
              aria-current={activeTab === 'accounts' ? 'page' : undefined}
              className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                activeTab === 'accounts'
                  ? 'bg-accent-subtle text-accent-text border border-accent-border'
                  : 'text-primary hover:bg-hover/70 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <CreditCard className="w-4 h-4" />
                <span>{t.tabAccounts}</span>
              </span>
              {accountsCount !== undefined && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-elevated border border-subtle text-muted tabular-nums">
                  {formatDigits(accountsCount, lang)}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSelectMainTab('budgets')}
              aria-current={activeTab === 'budgets' ? 'page' : undefined}
              className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                activeTab === 'budgets'
                  ? 'bg-accent-subtle text-accent-text border border-accent-border'
                  : 'text-primary hover:bg-hover/70 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Flame className="w-4 h-4" />
                <span>{t.tabBudgets}</span>
              </span>
            </button>
          </div>
        </>
      )}

      {/* Fixed Frosted-Dark Bottom Bar (< md) */}
      <nav
        aria-label="Mobile Navigation"
        data-testid="mobile-bottom-nav"
        dir={lang === 'fa' ? 'rtl' : 'ltr'}
        className="md:hidden fixed bottom-0 inset-x-0 z-40 pb-[env(safe-area-inset-bottom)] bg-surface/95 backdrop-blur-md border-t border-separator"
      >
        <div className="grid grid-cols-5 items-center h-16 px-1.5 max-w-lg mx-auto">
          {/* Slot 1: Overview */}
          <button
            type="button"
            data-testid="mobile-nav-overview"
            onClick={() => handleSelectMainTab('overview')}
            aria-current={activeTab === 'overview' ? 'page' : undefined}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[10px] font-semibold transition-colors cursor-pointer ${
              activeTab === 'overview'
                ? 'text-accent-text'
                : 'text-muted hover:text-primary'
            }`}
          >
            <Wallet className="w-4 h-4 shrink-0" />
            <span className="truncate max-w-full">{t.tabOverview}</span>
          </button>

          {/* Slot 2: Debts */}
          <button
            type="button"
            data-testid="mobile-nav-debts"
            onClick={() => handleSelectMainTab('debts')}
            aria-current={activeTab === 'debts' ? 'page' : undefined}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[10px] font-semibold transition-colors cursor-pointer ${
              activeTab === 'debts'
                ? 'text-accent-text'
                : 'text-muted hover:text-primary'
            }`}
          >
            <HandCoins className="w-4 h-4 shrink-0" />
            <span className="truncate max-w-full">{t.navDebtsShort}</span>
          </button>

          {/* Slot 3: Center Elevated + Quick Entry CTA */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              data-testid="mobile-nav-quick-entry"
              onClick={() => {
                setIsMoreOpen(false);
                onOpenQuickEntry();
              }}
              aria-label={`${t.quickEntryBtn} [N]`}
              title={t.pressNShortcut}
              className="-mt-4 w-12 h-12 min-h-[44px] min-w-[44px] rounded-full bg-accent-solid hover:bg-accent-solid-hover text-on-accent border-2 border-accent-border shadow-lg flex items-center justify-center transition-transform active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>

          {/* Slot 4: Transactions */}
          <button
            type="button"
            data-testid="mobile-nav-transactions"
            onClick={() => handleSelectMainTab('transactions')}
            aria-current={activeTab === 'transactions' ? 'page' : undefined}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[10px] font-semibold transition-colors cursor-pointer ${
              activeTab === 'transactions'
                ? 'text-accent-text'
                : 'text-muted hover:text-primary'
            }`}
          >
            <ListFilter className="w-4 h-4 shrink-0" />
            <span className="truncate max-w-full">{t.tabLedger}</span>
          </button>

          {/* Slot 5: More */}
          <button
            type="button"
            data-testid="mobile-nav-more"
            aria-expanded={isMoreOpen}
            aria-haspopup="dialog"
            onClick={() => setIsMoreOpen((prev) => !prev)}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[10px] font-semibold transition-colors cursor-pointer ${
              isMoreActive || isMoreOpen
                ? 'text-accent-text'
                : 'text-muted hover:text-primary'
            }`}
          >
            <MoreHorizontal className="w-4 h-4 shrink-0" />
            <span className="truncate max-w-full">{t.navMore}</span>
          </button>
        </div>
      </nav>
    </>
  );
};
