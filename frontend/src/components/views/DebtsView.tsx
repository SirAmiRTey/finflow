import React from 'react';
import { Plus } from 'lucide-react';
import { DebtDTO } from '../../lib/api';
import { Language, translations } from '../../lib/i18n';
import { DebtItem } from '../DebtItem';

export interface DebtsViewProps {
  lang: Language;
  debts: DebtDTO[];
  onOpenAddDebt: () => void;
  onOpenSettle: (debt: DebtDTO) => void;
  onOpenTopUp: (debt: DebtDTO) => void;
}

export const DebtsView: React.FC<DebtsViewProps> = ({
  lang,
  debts,
  onOpenAddDebt,
  onOpenSettle,
  onOpenTopUp,
}) => {
  const t = translations[lang];

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-sm sm:text-base text-foreground">{t.debtsSectionTitle}</h3>
          <p className="text-xs text-muted-foreground">{t.debtsSectionDesc}</p>
        </div>

        <button
          type="button"
          onClick={onOpenAddDebt}
          className="btn-primary text-xs py-2 px-3 sm:px-4 cursor-pointer flex items-center gap-1.5 shadow-glow"
        >
          <Plus className="w-4 h-4" />
          <span>{t.addDebtBtn}</span>
        </button>
      </div>

      {debts.length === 0 ? (
        <div className="p-8 sm:p-12 text-center text-muted-foreground text-xs rounded-2xl border border-dashed border-border/80">
          {t.noDebts}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
          {debts.map((d) => (
            <DebtItem
              key={d.id}
              debt={d}
              onOpenSettle={onOpenSettle}
              onOpenTopUp={onOpenTopUp}
              lang={lang}
            />
          ))}
        </div>
      )}
    </div>
  );
};
