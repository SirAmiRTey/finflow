import React from "react";
import {
  Scale,
  ArrowUpRight,
  ArrowDownRight,
  AlertTriangle,
  Clock,
  ChevronRight,
  Plus,
  CheckCircle2,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { DebtSummary } from "@/types";
import { formatKToman, formatJalaliRelativeDue } from "@/utils/jalali";

interface DebtSummaryCardProps {
  onNavigateToDebts: () => void;
  onOpenCreateModal: () => void;
}

export const DebtSummaryCard: React.FC<DebtSummaryCardProps> = ({
  onNavigateToDebts,
  onOpenCreateModal,
}) => {
  const { data: summary, isLoading } = useQuery<DebtSummary>({
    queryKey: ["debts", "summary"],
    queryFn: async () => {
      const res = await apiClient.get<DebtSummary>("/debts/summary");
      return res.data;
    },
  });

  if (isLoading) {
    return (
      <div className="p-5 rounded-2xl bg-dark-surface border border-dark-border animate-pulse space-y-4">
        <div className="h-6 w-48 bg-dark-hover rounded-lg" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="h-24 bg-dark-hover rounded-xl" />
          <div className="h-24 bg-dark-hover rounded-xl" />
          <div className="h-24 bg-dark-hover rounded-xl" />
        </div>
      </div>
    );
  }

  if (!summary) return null;

  const netBalanceNum = parseFloat(summary.net_balance);
  const isNetPositive = netBalanceNum > 0;
  const isNetZero = netBalanceNum === 0;

  const lentNum = parseFloat(summary.remaining_lent);
  const borrowedNum = parseFloat(summary.remaining_borrowed);
  const totalVolume = lentNum + borrowedNum;
  const lentPct = totalVolume > 0 ? (lentNum / totalVolume) * 100 : 50;
  const borrowedPct = totalVolume > 0 ? (borrowedNum / totalVolume) * 100 : 50;

  return (
    <div className="p-5 rounded-2xl bg-dark-surface border border-dark-border relative overflow-hidden transition-all hover:border-slate-700/80 shadow-lg shadow-black/20">
      {/* Background subtle glow */}
      <div className="absolute top-0 right-0 w-64 h-64 bg-brand/5 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-brand/20 to-cyan-500/10 border border-brand/30 flex items-center justify-center text-brand shadow-inner">
            <Scale className="w-5 h-5 text-brand" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-white tracking-tight">
                مطالبات و بدهی‌ها (Debts & Loans)
              </h3>
              {summary.overdue_count > 0 && (
                <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-outflow/15 border border-outflow/30 text-outflow text-[10px] font-bold animate-pulse">
                  <AlertTriangle className="w-3 h-3" />
                  <span>{summary.overdue_count} معوق</span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              مدیریت هوشمند طلب‌ها، دیون و تراز خالص بازپرداخت‌ها
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenCreateModal}
            className="px-3 py-1.5 rounded-xl bg-brand/10 hover:bg-brand/20 border border-brand/30 text-brand text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>ثبت جدید</span>
          </button>
          <button
            type="button"
            onClick={onNavigateToDebts}
            className="px-3.5 py-1.5 rounded-xl bg-dark-hover hover:bg-dark-border text-slate-200 hover:text-white text-xs font-medium flex items-center gap-1 transition-all cursor-pointer group"
          >
            <span>مدیریت کامل</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
          </button>
        </div>
      </div>

      {/* Primary 3 KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
        {/* Receivables (They owe me) */}
        <div className="p-3.5 rounded-xl bg-dark-bg/60 border border-dark-border/80 relative group hover:border-inflow/40 transition-all">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-300">
              طلب‌های من (Receivable)
            </span>
            <div className="p-1 rounded-md bg-inflow/10 text-inflow">
              <ArrowUpRight className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-xl font-mono font-bold text-inflow tabular-nums flex items-baseline gap-1">
            <span>+{formatKToman(summary.remaining_lent)}</span>
            <span className="text-[11px] font-sans font-normal text-slate-400">k-Toman</span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1.5 pt-1.5 border-t border-dark-border/60">
            <span>بدهکاران به من:</span>
            <span className="font-mono text-slate-300 font-semibold">{summary.active_lent_count} نفر</span>
          </div>
        </div>

        {/* Payables (I owe them) */}
        <div className="p-3.5 rounded-xl bg-dark-bg/60 border border-dark-border/80 relative group hover:border-outflow/40 transition-all">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-300">
              بدهی‌های من (Payable)
            </span>
            <div className="p-1 rounded-md bg-outflow/10 text-outflow">
              <ArrowDownRight className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-xl font-mono font-bold text-outflow tabular-nums flex items-baseline gap-1">
            <span>-{formatKToman(summary.remaining_borrowed)}</span>
            <span className="text-[11px] font-sans font-normal text-slate-400">k-Toman</span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1.5 pt-1.5 border-t border-dark-border/60">
            <span>بستانکاران از من:</span>
            <span className="font-mono text-slate-300 font-semibold">{summary.active_borrowed_count} نفر</span>
          </div>
        </div>

        {/* Net Debt Balance */}
        <div className="p-3.5 rounded-xl bg-dark-bg/60 border border-dark-border/80 relative group hover:border-brand/40 transition-all">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-300">
              تراز خالص مطالبات (Net Position)
            </span>
            <div className="p-1 rounded-md bg-brand/10 text-brand">
              <Scale className="w-3.5 h-3.5" />
            </div>
          </div>
          <div
            className={`text-xl font-mono font-bold tabular-nums flex items-baseline gap-1 ${
              isNetZero ? "text-slate-200" : isNetPositive ? "text-inflow" : "text-outflow"
            }`}
          >
            <span>{isNetPositive ? "+" : ""}{formatKToman(summary.net_balance)}</span>
            <span className="text-[11px] font-sans font-normal text-slate-400">k-Toman</span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1.5 pt-1.5 border-t border-dark-border/60">
            <span>وضعیت:</span>
            <span className={`font-semibold ${isNetPositive ? "text-inflow" : isNetZero ? "text-slate-300" : "text-outflow"}`}>
              {isNetZero ? "تراز متعادل" : isNetPositive ? "مازاد طلبکاری" : "مازاد بدهکاری"}
            </span>
          </div>
        </div>
      </div>

      {/* Split Balance Ratio Bar */}
      {totalVolume > 0 && (
        <div className="mb-4">
          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5 font-medium">
            <span className="flex items-center gap-1.5 text-inflow">
              <span className="w-2 h-2 rounded-full bg-inflow" />
              <span>طلب‌ها ({Math.round(lentPct)}%)</span>
            </span>
            <span className="flex items-center gap-1.5 text-outflow">
              <span>بدهی‌ها ({Math.round(borrowedPct)}%)</span>
              <span className="w-2 h-2 rounded-full bg-outflow" />
            </span>
          </div>
          <div className="h-2 w-full bg-slate-800/80 rounded-full overflow-hidden flex">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-inflow transition-all duration-500"
              style={{ width: `${lentPct}%` }}
              title={`Receivable: ${Math.round(lentPct)}%`}
            />
            <div
              className="h-full bg-gradient-to-r from-rose-500 to-outflow transition-all duration-500"
              style={{ width: `${borrowedPct}%` }}
              title={`Payable: ${Math.round(borrowedPct)}%`}
            />
          </div>
        </div>
      )}

      {/* Urgent or Top Pending Preview */}
      {summary.recent_urgent_debts && summary.recent_urgent_debts.length > 0 ? (
        <div className="pt-3 border-t border-dark-border/60">
          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-2">
            <span className="font-semibold text-slate-300 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-brand" />
              <span>موارد نیازمند پیگیری و سررسیدها</span>
            </span>
            <span className="text-[10px]">
              {summary.settled_count > 0 && `(تاکنون ${summary.settled_count} مورد تسویه شده)`}
            </span>
          </div>

          <div className="space-y-2">
            {summary.recent_urgent_debts.slice(0, 3).map((debt) => {
              const dueInfo = formatJalaliRelativeDue(debt.days_until_due, debt.status === "settled");
              const isLent = debt.type === "lent";

              return (
                <div
                  key={debt.id}
                  onClick={onNavigateToDebts}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-dark-bg/40 hover:bg-dark-bg/80 border border-dark-border/60 hover:border-slate-700 transition-all cursor-pointer group"
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs ${
                        isLent
                          ? "bg-inflow/10 text-inflow border border-inflow/20"
                          : "bg-outflow/10 text-outflow border border-outflow/20"
                      }`}
                    >
                      {debt.person_name.slice(0, 1)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white group-hover:text-brand transition-colors">
                          {debt.person_name}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {isLent ? "(طلبکاری)" : "(بدهکاری)"}
                        </span>
                      </div>
                      {debt.description && (
                        <p className="text-[10px] text-slate-400 truncate max-w-[200px] sm:max-w-xs">
                          {debt.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full border ${dueInfo.badgeClass}`}
                    >
                      {dueInfo.label}
                    </span>
                    <div className="text-right">
                      <div className="font-mono text-xs font-bold text-white">
                        {formatKToman(debt.remaining_amount)} k-T
                      </div>
                      {parseFloat(debt.remaining_amount) < parseFloat(debt.amount) && (
                        <div className="text-[9px] text-slate-400">
                          از {formatKToman(debt.amount)}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="pt-2 text-center text-xs text-slate-400 flex items-center justify-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-inflow" />
          <span>تمام مطالبات و بدهی‌ها در وضعیت متعادل و تسویه قرار دارند.</span>
        </div>
      )}
    </div>
  );
};
