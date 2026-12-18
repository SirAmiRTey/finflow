import React, { useMemo, useState } from 'react';
import { Flame, Tag, Plus, Target, Pencil, Check, X, Loader2 } from 'lucide-react';
import {
  api,
  BudgetDTO,
  BudgetRunwayDTO,
  CategoryDTO,
  CategoryDonutDTO,
} from '../../lib/api';
import { formatDigits, formatKToman } from '../../lib/currency';
import { formatJalaliMonthName } from '../../lib/jalali';
import { Language, translations } from '../../lib/i18n';
import { CategoryBadge } from '../CategoryBadge';

export interface BudgetsViewProps {
  lang: Language;
  selectedYear: number;
  selectedMonth: number;
  budgetRunway: BudgetRunwayDTO | null;
  budgets: BudgetDTO[];
  categories: CategoryDTO[];
  categoryDonut: CategoryDonutDTO | null;
  onOpenAddCategory: () => void;
  onBudgetSaved: () => void;
}

export const BudgetsView: React.FC<BudgetsViewProps> = ({
  lang,
  selectedYear,
  selectedMonth,
  budgetRunway,
  budgets,
  categories,
  categoryDonut,
  onOpenAddCategory,
  onBudgetSaved,
}) => {
  const t = translations[lang];
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [capInput, setCapInput] = useState<string>('');
  const [savingCatId, setSavingCatId] = useState<string | null>(null);
  const [capError, setCapError] = useState<string | null>(null);

  const expenseCategories = useMemo(
    () => categories.filter((c) => (c.type || '').toUpperCase() === 'EXPENSE'),
    [categories]
  );

  const budgetByCategory = useMemo(() => {
    const map = new Map<string, BudgetDTO>();
    for (const b of budgets) {
      map.set(b.category_id, b);
    }
    return map;
  }, [budgets]);

  const spentByCategory = useMemo(() => {
    const byId = new Map<string, number>();
    const byName = new Map<string, number>();
    for (const s of categoryDonut?.series || []) {
      if (s.category_id) {
        byId.set(s.category_id, s.value);
      }
      if (s.name) {
        byName.set(s.name, s.value);
      }
    }
    return { byId, byName };
  }, [categoryDonut]);

  const totalBudgetedKToman = useMemo(
    () => budgets.reduce((sum, b) => sum + (b.amount_ktoman || 0), 0),
    [budgets]
  );

  const startEditing = (cat: CategoryDTO) => {
    const existing = budgetByCategory.get(cat.id);
    setEditingCatId(cat.id);
    setCapInput(existing ? String(existing.amount_ktoman) : '');
    setCapError(null);
  };

  const cancelEditing = () => {
    setEditingCatId(null);
    setCapInput('');
    setCapError(null);
  };

  const handleSaveCap = async (catId: string) => {
    const parsed = Number(capInput);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setCapError(t.budgetCapPlaceholder);
      return;
    }

    setSavingCatId(catId);
    setCapError(null);
    try {
      await api.upsertBudget({
        category_id: catId,
        jalali_year: selectedYear,
        jalali_month: selectedMonth,
        amount_ktoman: parsed,
      });
      setEditingCatId(null);
      setCapInput('');
      onBudgetSaved();
    } catch (err: unknown) {
      setCapError(err instanceof Error ? err.message : 'Failed to save budget cap.');
    } finally {
      setSavingCatId(null);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in">
      {/* Runway Summary Card */}
      <div className="card p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="font-bold text-sm sm:text-base text-primary flex items-center gap-2">
            <Flame className="w-5 h-5 text-accent-text" />
            <span>{t.budgetHeaderTitle}</span>
          </h3>
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-accent-subtle text-accent-text font-semibold font-mono border border-accent-border">
            {formatJalaliMonthName(selectedYear, selectedMonth, lang)}
          </span>
        </div>
        <p className="text-xs text-muted leading-relaxed">{t.budgetHeaderDesc}</p>

        {budgetRunway && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 pt-2">
            <div className="bg-elevated/70 p-3 rounded-xl border border-subtle">
              <span className="text-[10px] text-muted block">
                {t.monthlyBudgetCeiling}
              </span>
              <span className="font-mono font-bold text-sm text-primary tabular-nums">
                {formatKToman(budgetRunway.total_budget_ktoman, false, true, lang)}
              </span>
            </div>

            <div className="bg-elevated/70 p-3 rounded-xl border border-subtle">
              <span className="text-[10px] text-muted block">{t.spentSoFar}</span>
              <span className="font-mono font-bold text-sm text-expense-text tabular-nums">
                {formatKToman(budgetRunway.spent_ktoman, false, true, lang)}
              </span>
            </div>

            <div className="bg-elevated/70 p-3 rounded-xl border border-subtle">
              <span className="text-[10px] text-muted block">
                {t.dailyRunwayAllowance}
              </span>
              <span className="font-mono font-bold text-sm text-income-text tabular-nums">
                {formatKToman(budgetRunway.daily_runway_ktoman, false, true, lang)}
              </span>
            </div>

            <div className="bg-elevated/70 p-3 rounded-xl border border-subtle">
              <span className="text-[10px] text-muted block">
                {t.budgetExhaustionEstimate}
              </span>
              <span className="font-mono font-bold text-sm text-primary tabular-nums">
                {budgetRunway.days_to_exhaustion
                  ? t.dayOfMonth.replace('{day}', formatDigits(budgetRunway.days_to_exhaustion, lang))
                  : t.safeNoDeficit}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Category Budget Cap Manager */}
      <div className="card p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-sm sm:text-base text-primary flex items-center gap-2">
              <Target className="w-5 h-5 text-accent-text" />
              <span>{t.budgetCapsTitle}</span>
            </h3>
            <p className="text-xs text-muted">{t.budgetCapsDesc}</p>
          </div>

          <div className="flex items-center gap-2 bg-elevated border border-default rounded-lg px-3 py-1.5 text-xs">
            <span className="text-muted">{t.budgetTotalBudgeted}:</span>
            <span className="font-mono font-bold text-accent-text tabular-nums">
              {formatKToman(totalBudgetedKToman, false, true, lang)}
            </span>
          </div>
        </div>

        {capError && (
          <div className="p-2.5 rounded-lg bg-expense-subtle border border-expense-border text-expense-text text-xs">
            {capError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {expenseCategories.map((cat) => {
            const existingBudget = budgetByCategory.get(cat.id);
            const capKToman = existingBudget?.amount_ktoman ?? 0;
            const spentKToman =
              spentByCategory.byId.get(cat.id) ?? spentByCategory.byName.get(cat.name) ?? 0;
            const pct = capKToman > 0 ? Math.min(100, Math.round((spentKToman / capKToman) * 100)) : 0;
            const isOver = capKToman > 0 && spentKToman > capKToman;
            const isEditing = editingCatId === cat.id;
            const isSaving = savingCatId === cat.id;

            const capSubtitle = `${t.budgetSpentLabel}: ${formatKToman(spentKToman, false, true, lang)} • ${t.budgetCapLabel}: ${
              capKToman > 0 ? formatKToman(capKToman, false, true, lang) : t.budgetNoCapSet
            }`;

            return (
              <div
                key={cat.id}
                className="p-3.5 rounded-xl bg-elevated/60 border border-subtle space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <CategoryBadge
                    name={cat.name}
                    icon={cat.icon}
                    color={cat.color}
                    subtitle={capSubtitle}
                    size="md"
                    lang={lang}
                    className="min-w-0 flex-1"
                  />

                  {!isEditing && (
                    <button
                      type="button"
                      onClick={() => startEditing(cat)}
                      className="px-2.5 py-1 rounded-lg bg-surface hover:bg-hover border border-default hover:border-strong text-[11px] font-semibold text-secondary hover:text-primary flex items-center gap-1 cursor-pointer transition-colors flex-shrink-0"
                    >
                      <Pencil className="w-3 h-3 text-accent-text" />
                      <span>{existingBudget ? t.budgetEditCap : t.budgetSetCap}</span>
                    </button>
                  )}
                </div>

                {capKToman > 0 && (
                  <div className="h-1.5 bg-sunken rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        isOver ? 'bg-expense-solid' : pct > 80 ? 'bg-warning-solid' : 'bg-accent-solid'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}

                {isEditing && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSaveCap(cat.id);
                    }}
                    className="flex items-center gap-2 pt-1"
                  >
                    <input
                      type="number"
                      min="1"
                      step="any"
                      value={capInput}
                      onChange={(e) => setCapInput(e.target.value)}
                      placeholder={t.budgetCapPlaceholder}
                      aria-label={`${cat.name} ${t.budgetCapLabel}`}
                      className="flex-1 bg-sunken border border-accent-border focus:border-accent-solid rounded-lg px-2.5 py-1.5 text-xs font-mono text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      autoFocus
                    />
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="btn-primary text-xs py-1.5 px-2.5 cursor-pointer flex items-center gap-1"
                    >
                      {isSaving ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      <span>{isSaving ? t.budgetSavingCap : t.budgetSaveCap}</span>
                    </button>
                    <button
                      type="button"
                      onClick={cancelEditing}
                      className="p-1.5 rounded-lg bg-surface border border-default text-muted hover:text-primary cursor-pointer"
                      aria-label={t.cancelBtn}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Category Directory & Visual Icons Section */}
      <div className="card p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-sm sm:text-base text-primary flex items-center gap-2">
              <Tag className="w-5 h-5 text-accent-text" />
              <span>{t.categoryDirectoryTitle}</span>
            </h3>
            <p className="text-xs text-muted">{t.categoryDirectoryDesc}</p>
          </div>

          <button
            type="button"
            onClick={onOpenAddCategory}
            className="btn-secondary text-xs py-1.5 px-3 cursor-pointer flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5 text-accent-text" />
            <span>{t.addCategoryBtn}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 pt-2">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="p-3 rounded-xl bg-elevated/60 border border-subtle hover:border-default transition-colors"
            >
              <CategoryBadge
                name={cat.name}
                icon={cat.icon}
                color={cat.color}
                subtitle={cat.type === 'INCOME' ? t.typeIncome : t.typeExpense}
                size="md"
                lang={lang}
                className="w-full"
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
